"use server";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { z } from "zod";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { EDITORS, KNOWLEDGE_STAFF, PLATFORM_STAFF, requireRole } from "@/lib/auth/session";
import { sourceMetaSchema } from "@/lib/knowledge/upload-meta";
import { enqueueJob, processJobs } from "@/lib/knowledge/ingestion";
import { chunkPages } from "@/lib/knowledge/chunker";
import { detectLanguage } from "@/lib/knowledge/language";
import { detectSensitive } from "@/lib/knowledge/sensitive";
import { codePrefix, nextCode } from "@/lib/knowledge/codes";
import { getChatProvider } from "@/lib/ai/provider";
import { audit } from "@/lib/audit";
import { KNOWLEDGE_STATUSES } from "@/lib/knowledge/workflow";

export type ActionState = { error?: string; ok?: string } | undefined;
const uuid = z.string().uuid();

function kick() {
  after(async () => {
    try { await processJobs({ maxJobs: 4, timeBudgetMs: 50_000, worker: "admin-action" }); } catch { /* cron retries */ }
  });
}

export async function updateSourceMeta(id: string, _: ActionState, form: FormData): Promise<ActionState> {
  const user = await requireRole(EDITORS);
  const parsed = sourceMetaSchema.safeParse(Object.fromEntries(form.entries()));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const supabase = await createClient();
  const { error } = await supabase.from("knowledge_sources").update(parsed.data).eq("id", uuid.parse(id));
  if (error) return { error: error.message };
  await audit({ actorId: user.id, action: "knowledge.source_updated", targetType: "source", targetId: id });
  revalidatePath(`/admin/knowledge/sources/${id}`);
  return { ok: "Saved" };
}

export async function transitionItem(itemType: "source" | "principle" | "case_study" | "framework" | "experience" | "example", id: string, to: string, note?: string): Promise<ActionState> {
  const user = await requireRole(KNOWLEDGE_STAFF);
  const target = z.enum(KNOWLEDGE_STATUSES).parse(to);
  z.enum(["source", "principle", "case_study", "framework", "experience", "example"]).parse(itemType);
  const supabase = await createClient();
  const { error } = await supabase.rpc("transition_knowledge", { p_item_type: itemType, p_item_id: uuid.parse(id), p_to: target, p_note: note?.slice(0, 2000) ?? null });
  if (error) return { error: error.message };
  if (target === "published" && (itemType === "source" || itemType === "principle")) {
    // Make newly published knowledge searchable (embeddings; keyword search works immediately).
    const sourceId = itemType === "source" ? id : (await supabase.from("principles").select("original_source_id").eq("id", id).single()).data?.original_source_id;
    if (sourceId) {
      await enqueueJob(sourceId, "embed", null, user.id);
      kick();
    }
  }
  revalidatePath("/admin", "layout");
  return { ok: `Moved to ${target.replace(/_/g, " ")}` };
}

export async function transitionFromForm(itemType: "source" | "principle", id: string, _: ActionState, form: FormData): Promise<ActionState> {
  return transitionItem(itemType, id, String(form.get("to")), String(form.get("note") ?? "") || undefined);
}

/** Manual transcription / correction of extracted text. Re-chunks and re-runs analysis. */
export async function saveManualText(sourceId: string, _: ActionState, form: FormData): Promise<ActionState> {
  const user = await requireRole(EDITORS);
  const text = z.string().trim().min(20, "Kam az kam 20 characters").max(500_000).parse(form.get("text"));
  const svc = createServiceClient();
  const { data: file } = await svc.from("source_files").select("id").eq("source_id", uuid.parse(sourceId)).order("created_at").limit(1).maybeSingle();
  if (!file) return { error: "No file for this source" };
  // Keep [page N] markers if the editor preserved them.
  const pages = text.split(/\[page (\d+)\]/).reduce<{ page: number | null; text: string }[]>((acc, part, i, arr) => {
    if (i === 0) { if (part.trim()) acc.push({ page: null, text: part }); return acc; }
    if (i % 2 === 1) acc.push({ page: Number(part), text: arr[i + 1] ?? "" });
    return acc;
  }, []);
  const chunks = chunkPages(pages);
  await svc.from("source_chunks").delete().eq("file_id", file.id);
  if (chunks.length) {
    await svc.from("source_chunks").insert(chunks.map((c) => ({
      source_id: sourceId, file_id: file.id, chunk_index: c.index, content: c.content, page_start: c.pageStart, page_end: c.pageEnd,
      token_estimate: c.tokenEstimate, language: detectLanguage(c.content),
    })));
  }
  const findings = detectSensitive(text);
  await svc.from("source_files").update({ extracted_text: text, extraction_status: "extracted", extraction_note: "Manually corrected by editor" }).eq("id", file.id);
  await svc.from("knowledge_sources").update({ language: detectLanguage(text), contains_sensitive: findings.length > 0, sensitive_findings: findings }).eq("id", sourceId);
  await audit({ actorId: user.id, action: "knowledge.text_corrected", targetType: "source", targetId: sourceId, metadata: { chunks: chunks.length } });
  if (getChatProvider()) { await enqueueJob(sourceId, "analyze", file.id, user.id); kick(); }
  revalidatePath(`/admin/knowledge/sources/${sourceId}`);
  return { ok: `Saved · ${chunks.length} chunks` };
}

export async function requeueAnalysis(sourceId: string) {
  const user = await requireRole(EDITORS);
  if (!getChatProvider()) return;
  await enqueueJob(uuid.parse(sourceId), "analyze", null, user.id);
  kick();
  revalidatePath(`/admin/knowledge/sources/${sourceId}`);
}

export async function retryJob(jobId: string) {
  const user = await requireRole(EDITORS);
  const svc = createServiceClient();
  const { data: job } = await svc.from("ingestion_jobs").select("attempts, status").eq("id", uuid.parse(jobId)).single();
  if (!job || !["failed", "dead", "cancelled", "queued"].includes(job.status)) return;
  await svc.from("ingestion_jobs").update({ status: "queued", next_run_at: new Date().toISOString(), max_attempts: job.attempts + 1, stage: "manual retry", last_error: null, finished_at: null }).eq("id", jobId);
  await audit({ actorId: user.id, action: "job.retried", targetType: "ingestion_job", targetId: jobId });
  kick();
  revalidatePath("/admin/knowledge/queue");
}

export async function cancelJob(jobId: string) {
  const user = await requireRole(EDITORS);
  await createServiceClient().from("ingestion_jobs").update({ status: "cancelled", finished_at: new Date().toISOString(), locked_at: null }).eq("id", uuid.parse(jobId)).in("status", ["queued"]);
  await audit({ actorId: user.id, action: "job.cancelled", targetType: "ingestion_job", targetId: jobId });
  revalidatePath("/admin/knowledge/queue");
}

export async function runQueueNow() {
  await requireRole(EDITORS);
  await processJobs({ maxJobs: 5, timeBudgetMs: 45_000, worker: "admin-manual" });
  revalidatePath("/admin/knowledge/queue");
}

/** Accept an AI-extracted item → creates an editable draft (never published automatically). */
export async function acceptExtractedItem(itemId: string): Promise<ActionState> {
  const user = await requireRole(EDITORS);
  const supabase = await createClient();
  const { data: item } = await supabase.from("extracted_items").select("*").eq("id", uuid.parse(itemId)).single();
  if (!item || item.status !== "pending") return { error: "Item not pending" };
  let createdId: string | null = null;
  if (item.item_type === "principle") {
    const p = item.payload as Record<string, unknown> & { title: string; category: string; kind: string };
    const prefix = codePrefix(p.category || "General");
    const { data: codes } = await supabase.from("principles").select("code").like("code", `${prefix}-%`);
    const { data: src } = await supabase.from("knowledge_sources").select("title, source_type").eq("id", item.source_id).single();
    const kinds = ["universal_principle", "conditional_rule", "personal_preference", "historical_observation", "platform_tactic", "time_sensitive", "experimental_hypothesis"];
    const { data: created, error } = await supabase.from("principles").insert({
      code: nextCode(prefix, (codes ?? []).map((c) => c.code)),
      title: String(p.title).slice(0, 200),
      category: p.category || "General",
      kind: kinds.includes(p.kind) ? p.kind : "conditional_rule",
      original_source_id: item.source_id,
      source_description: src ? `${src.title} (${src.source_type.replace(/_/g, " ")})` : null,
      source_reference: item.source_reference,
      source_quote: (p.source_excerpt as string) ?? null,
      quote_authorized: false,
      simplified_explanation: (p.core_understanding as string) ?? "",
      applies_when: (p.applies_when as string[]) ?? [],
      may_not_apply_when: (p.may_not_apply_when as string[]) ?? [],
      warning_signs: (p.warning_signs as string[]) ?? [],
      common_mistakes: (p.common_mistakes as string[]) ?? [],
      relevant_metrics: (p.relevant_metrics as string[]) ?? [],
      ai_diagnostic_extensions: (p.ai_diagnostic_questions as string[]) ?? [],
      status: "ai_extracted",
      visibility: "members",
      created_by: user.id,
      updated_by: user.id,
    }).select("id").single();
    if (error) return { error: error.message };
    createdId = created.id;
    await supabase.from("knowledge_citations").insert({ item_type: "principle", item_id: created.id, source_id: item.source_id, excerpt: (p.source_excerpt as string)?.slice(0, 1000) ?? null });
  } else if (item.item_type === "concept") {
    const c = item.payload as { name: string; definition: string };
    const { data: created } = await supabase.from("concepts").insert({ name: c.name, definition: c.definition, source_id: item.source_id, source_reference: item.source_reference, status: "ai_extracted", created_by: user.id }).select("id").single();
    createdId = created?.id ?? null;
  }
  await supabase.from("extracted_items").update({ status: "accepted", created_item_id: createdId, reviewed_by: user.id }).eq("id", itemId);
  await audit({ actorId: user.id, action: "knowledge.extracted_item_accepted", targetType: item.item_type, targetId: createdId ?? itemId });
  revalidatePath(`/admin/knowledge/sources/${item.source_id}`);
  return { ok: item.item_type === "principle" ? "Principle draft created" : "Accepted" };
}

export async function rejectExtractedItem(itemId: string) {
  const user = await requireRole(EDITORS);
  const supabase = await createClient();
  const { data } = await supabase.from("extracted_items").update({ status: "rejected", reviewed_by: user.id }).eq("id", uuid.parse(itemId)).select("source_id").single();
  if (data) revalidatePath(`/admin/knowledge/sources/${data.source_id}`);
}

export async function deleteSource(id: string) {
  const user = await requireRole(PLATFORM_STAFF);
  const svc = createServiceClient();
  const { data: files } = await svc.from("source_files").select("storage_path").eq("source_id", uuid.parse(id));
  if (files?.length) await svc.storage.from("knowledge-sources").remove(files.map((f) => f.storage_path));
  await svc.from("knowledge_sources").delete().eq("id", id);
  await audit({ actorId: user.id, action: "knowledge.source_deleted", targetType: "source", targetId: id });
  revalidatePath("/admin/knowledge/sources");
}

/** Deterministic flashcards from a source's extracted concepts, Q&A and mistakes (no AI call). Rejected items are skipped. */
export async function makeFlashcards(sourceId: string): Promise<ActionState> {
  const user = await requireRole(EDITORS);
  const supabase = await createClient();
  const { cardFromExtracted } = await import("@/lib/learning/cards");
  const { data: items } = await supabase.from("extracted_items").select("id, item_type, payload, source_reference, status").eq("source_id", uuid.parse(sourceId)).in("item_type", ["concept", "qa", "mistake"]).neq("status", "rejected");
  const { data: src } = await supabase.from("knowledge_sources").select("title").eq("id", sourceId).single();
  const rows = (items ?? []).flatMap((it) => {
    const c = cardFromExtracted(it.item_type, it.payload as Record<string, unknown>);
    return c ? [{ source_id: sourceId, extracted_item_id: it.id, topic: src?.title?.slice(0, 120) ?? null, front: c.front.slice(0, 600), back: c.back.slice(0, 4000), created_by: user.id }] : [];
  });
  if (!rows.length) return { error: "No concepts, Q&A or mistakes extracted from this source yet. Run the analysis first." };
  const { error, count } = await supabase.from("flashcards").upsert(rows, { onConflict: "extracted_item_id", ignoreDuplicates: true, count: "exact" });
  if (error) return { error: error.message };
  await audit({ actorId: user.id, action: "learning.flashcards_created", targetType: "source", targetId: sourceId, metadata: { count: count ?? rows.length } });
  revalidatePath(`/admin/knowledge/sources/${sourceId}`);
  return { ok: `${count ?? rows.length} flashcard(s) ready. Learners see them once this source is published.` };
}

export async function addFlashcard(sourceId: string, _: ActionState, form: FormData): Promise<ActionState> {
  const user = await requireRole(EDITORS);
  const p = z.object({ front: z.string().trim().min(3).max(600), back: z.string().trim().min(1).max(4000) }).safeParse({ front: form.get("front"), back: form.get("back") });
  if (!p.success) return { error: "Front needs at least 3 characters and back can't be empty." };
  const supabase = await createClient();
  const { error } = await supabase.from("flashcards").insert({ source_id: uuid.parse(sourceId), ...p.data, created_by: user.id });
  if (error) return { error: error.message };
  revalidatePath(`/admin/knowledge/sources/${sourceId}`);
  return { ok: "Flashcard added" };
}

export async function deleteFlashcard(form: FormData) {
  await requireRole(EDITORS);
  const supabase = await createClient();
  const id = uuid.parse(form.get("id"));
  const { data } = await supabase.from("flashcards").delete().eq("id", id).select("source_id").maybeSingle();
  if (data?.source_id) revalidatePath(`/admin/knowledge/sources/${data.source_id}`);
}
