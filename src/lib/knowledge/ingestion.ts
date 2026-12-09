import "server-only";
import { createServiceClient } from "@/lib/supabase/server";
import { getChatProvider, getEmbeddingProvider } from "@/lib/ai/provider";
import { BudgetExceededError, costMicroUsd, finalizeUsage, getPricing, releaseUsage, reserveUsage } from "@/lib/ai/budget";
import { env } from "@/lib/env";
import { log } from "@/lib/log";
import { chunkPages, estimateTokens } from "./chunker";
import { extractText } from "./extract-text";
import { detectLanguage } from "./language";
import { detectSensitive } from "./sensitive";
import { EXTRACTION_SCHEMA, EXTRACTION_SYSTEM, titleSimilarity, type ExtractionOutput } from "./analysis";
import type { FileKind } from "./file-validation";

type Job = {
  id: string; source_id: string; file_id: string | null; kind: "extract" | "analyze" | "embed";
  attempts: number; max_attempts: number; created_by: string | null;
};

const MAX_ANALYZE_TOKENS = 24000; // cost ceiling per source analysis pass

async function setJob(id: string, patch: Record<string, unknown>) {
  await createServiceClient().from("ingestion_jobs").update(patch).eq("id", id);
}

export async function enqueueJob(sourceId: string, kind: Job["kind"], fileId: string | null, createdBy: string | null) {
  const { data } = await createServiceClient()
    .from("ingestion_jobs")
    .insert({ source_id: sourceId, file_id: fileId, kind, created_by: createdBy, stage: "queued" })
    .select("id")
    .single();
  return data?.id as string | undefined;
}

function kindFromMime(mime: string): FileKind {
  if (mime === "application/pdf") return "pdf";
  if (mime.includes("wordprocessingml")) return "docx";
  return "text";
}

async function runExtract(job: Job) {
  const svc = createServiceClient();
  const { data: file } = await svc.from("source_files").select("*").eq("id", job.file_id!).single();
  if (!file) throw new Error("Source file missing");
  await setJob(job.id, { stage: "downloading", progress: 10 });
  const { data: blob, error } = await svc.storage.from("knowledge-sources").download(file.storage_path);
  if (error || !blob) throw new Error(`Download failed: ${error?.message}`);
  const bytes = new Uint8Array(await blob.arrayBuffer());

  await setJob(job.id, { stage: "extracting text", progress: 30 });
  const result = await extractText(kindFromMime(file.mime_type), bytes);
  const fullText = result.pages.map((p) => (p.page ? `[page ${p.page}]\n${p.text}` : p.text)).join("\n\n");

  await setJob(job.id, { stage: "detecting language and sensitive data", progress: 50 });
  const language = detectLanguage(fullText);
  const findings = detectSensitive(fullText);

  await setJob(job.id, { stage: "chunking", progress: 65 });
  const chunks = chunkPages(result.pages);
  await svc.from("source_chunks").delete().eq("file_id", file.id);
  for (let i = 0; i < chunks.length; i += 200) {
    const batch = chunks.slice(i, i + 200).map((c) => ({
      source_id: job.source_id, file_id: file.id, chunk_index: c.index, content: c.content,
      page_start: c.pageStart, page_end: c.pageEnd, token_estimate: c.tokenEstimate, language: detectLanguage(c.content),
    }));
    const { error: insErr } = await svc.from("source_chunks").insert(batch);
    if (insErr) throw new Error(`Chunk insert failed: ${insErr.message}`);
  }

  await svc.from("source_files").update({
    extracted_text: fullText, page_count: result.pageCount, extraction_status: result.status, extraction_note: result.note ?? null,
  }).eq("id", file.id);
  await svc.from("knowledge_sources").update({
    language, contains_sensitive: findings.length > 0, sensitive_findings: findings,
  }).eq("id", job.source_id);

  let next = "AI analysis skipped: AI provider not configured. Review the text and create principles manually.";
  if (result.status === "needs_manual") next = "Needs manual transcription before analysis.";
  else if (getChatProvider()) {
    await enqueueJob(job.source_id, "analyze", file.id, job.created_by);
    next = "AI analysis queued.";
  }
  return { chunks: chunks.length, pages: result.pageCount, language, sensitive: findings.length, status: result.status, next };
}

async function runAnalyze(job: Job) {
  const svc = createServiceClient();
  const provider = getChatProvider();
  if (!provider) return { skipped: "AI provider not configured" };
  const { data: chunks } = await svc.from("source_chunks").select("content, page_start").eq("source_id", job.source_id).order("chunk_index");
  if (!chunks?.length) return { skipped: "No text to analyse" };

  // Respect the cost ceiling but never silently drop material: report what was not analysed.
  let text = "";
  let analysedChunks = 0;
  for (const c of chunks) {
    const piece = (c.page_start ? `[page ${c.page_start}] ` : "") + c.content + "\n\n";
    if (estimateTokens(text + piece) > MAX_ANALYZE_TOKENS) break;
    text += piece;
    analysedChunks++;
  }
  const model = env().AI_EXTRACTION_MODEL;
  const pricing = await getPricing();
  const estimate = costMicroUsd(pricing[model], { inputTokens: estimateTokens(text) + 1500, outputTokens: 6000 });
  await setJob(job.id, { stage: "reserving AI budget", progress: 15 });
  let reservation: string;
  try {
    reservation = await reserveUsage({ userId: job.created_by, orgId: null, feature: "knowledge_extraction", estimateMicroUsd: estimate });
  } catch (e) {
    if (e instanceof BudgetExceededError) throw new Error(`AI budget limit reached (${e.scope}); retry after the limit resets.`);
    throw e;
  }
  await setJob(job.id, { stage: "AI extraction", progress: 40 });
  let out: ExtractionOutput;
  try {
    const res = await provider.completeJson<ExtractionOutput>({
      model, system: EXTRACTION_SYSTEM, schema: EXTRACTION_SCHEMA as unknown as Record<string, unknown>, maxTokens: 8000,
      prompt: `<source_text>\n${text}\n</source_text>`,
    });
    out = res.data;
    await finalizeUsage(reservation, { provider: provider.name, model: res.model, usage: res.usage });
  } catch (e) {
    await releaseUsage(reservation);
    throw e;
  }

  await setJob(job.id, { stage: "duplicate detection", progress: 80 });
  const { data: existing } = await svc.from("principles").select("id, title");
  const rows: Record<string, unknown>[] = [];
  const push = (item_type: string, payload: unknown, ref?: string, dup?: string | null) =>
    rows.push({ source_id: job.source_id, job_id: job.id, item_type, payload, source_reference: ref ?? null, duplicate_of_principle_id: dup ?? null });
  for (const p of out.principles) {
    const dup = (existing ?? []).map((e) => ({ id: e.id, s: titleSimilarity(e.title, p.title) })).sort((a, b) => b.s - a.s)[0];
    push("principle", p, p.source_reference, dup && dup.s >= 0.6 ? dup.id : null);
  }
  out.concepts.forEach((c) => push("concept", c, c.source_reference));
  out.frameworks.forEach((f) => push("framework", f, f.source_reference));
  out.examples.forEach((x) => push("example", x, x.source_reference));
  out.mistakes.forEach((m) => push("mistake", m, m.source_reference));
  out.case_studies.forEach((c) => push("case_study", c, c.source_reference));
  out.qa.forEach((q) => push("qa", q, q.source_reference));
  out.contradictions.forEach((c) => push("contradiction", c));
  if (rows.length) await svc.from("extracted_items").insert(rows);

  const { data: src } = await svc.from("knowledge_sources").select("status").eq("id", job.source_id).single();
  if (src?.status === "draft") {
    await svc.from("knowledge_sources").update({ status: "ai_extracted" }).eq("id", job.source_id);
    await svc.from("knowledge_reviews").insert({ item_type: "source", item_id: job.source_id, action: "ai_extraction", from_status: "draft", to_status: "ai_extracted", note: `${rows.length} items extracted by ${model}` });
  }
  return {
    extracted: rows.length,
    analysedChunks,
    totalChunks: chunks.length,
    notAnalysed: chunks.length - analysedChunks,
    note: chunks.length > analysedChunks ? `${chunks.length - analysedChunks} chunks exceeded the per-pass limit and were not analysed; queue another analysis after review.` : undefined,
  };
}

async function runEmbed(job: Job) {
  const svc = createServiceClient();
  const provider = getEmbeddingProvider();
  if (!provider) return { skipped: "Embedding provider not configured; keyword search remains active." };
  const pricing = await getPricing();
  let embedded = 0;
  const embedBatch = async (table: "source_chunks" | "principle_versions", rows: { id: string; text: string }[]) => {
    for (let i = 0; i < rows.length; i += 64) {
      const batch = rows.slice(i, i + 64);
      const est = costMicroUsd(pricing[provider.model], { inputTokens: batch.reduce((n, r) => n + estimateTokens(r.text), 0) });
      const reservation = await reserveUsage({ userId: job.created_by, orgId: null, feature: "embedding", estimateMicroUsd: est });
      try {
        const { vectors, tokens } = await provider.embed(batch.map((r) => r.text), "document");
        await Promise.all(batch.map((r, k) => svc.from(table).update({ embedding: JSON.stringify(vectors[k]), embedding_model: provider.model }).eq("id", r.id)));
        await finalizeUsage(reservation, { provider: provider.name, model: provider.model, usage: { inputTokens: tokens, outputTokens: 0, cacheReadTokens: 0 } });
        embedded += batch.length;
      } catch (e) {
        await releaseUsage(reservation);
        throw e;
      }
      await setJob(job.id, { stage: `embedding ${embedded}`, progress: Math.min(95, 10 + Math.round((embedded / Math.max(1, rows.length)) * 85)) });
    }
  };
  const { data: chunks } = await svc.from("source_chunks").select("id, content").eq("source_id", job.source_id).is("embedding", null);
  await embedBatch("source_chunks", (chunks ?? []).map((c) => ({ id: c.id, text: c.content })));
  const { data: versions } = await svc.from("principle_versions").select("id, search_text").is("embedding", null).is("superseded_at", null);
  await embedBatch("principle_versions", (versions ?? []).map((v) => ({ id: v.id, text: v.search_text })));
  return { embedded, model: provider.model };
}

/** Process queued jobs until the time budget runs out. Safe to run concurrently. */
export async function processJobs(opts: { maxJobs?: number; timeBudgetMs?: number; worker?: string } = {}) {
  const svc = createServiceClient();
  const started = Date.now();
  const results: { id: string; kind: string; status: string; error?: string }[] = [];
  for (let n = 0; n < (opts.maxJobs ?? 5) && Date.now() - started < (opts.timeBudgetMs ?? 45_000); n++) {
    const { data: job, error } = await svc.rpc("claim_ingestion_job", { worker: opts.worker ?? "web" });
    if (error) throw new Error(error.message);
    if (!job || !job.id) break;
    const j = job as Job;
    try {
      await setJob(j.id, { stage: "started", progress: 5, last_error: null });
      const result = j.kind === "extract" ? await runExtract(j) : j.kind === "analyze" ? await runAnalyze(j) : await runEmbed(j);
      await setJob(j.id, { status: "succeeded", stage: "done", progress: 100, result, finished_at: new Date().toISOString(), locked_at: null });
      results.push({ id: j.id, kind: j.kind, status: "succeeded" });
    } catch (e) {
      const message = (e as Error).message.slice(0, 1000);
      const dead = j.attempts >= j.max_attempts;
      const backoffS = 30 * 2 ** Math.max(0, j.attempts - 1);
      await setJob(j.id, {
        status: dead ? "dead" : "queued",
        stage: dead ? "failed permanently" : `retrying in ${backoffS}s`,
        last_error: message,
        next_run_at: new Date(Date.now() + backoffS * 1000).toISOString(),
        locked_at: null,
        finished_at: dead ? new Date().toISOString() : null,
      });
      log("error", "ingestion.job_failed", { jobId: j.id, kind: j.kind, attempts: j.attempts, dead, error: message });
      results.push({ id: j.id, kind: j.kind, status: dead ? "dead" : "retry", error: message });
    }
  }
  return results;
}
