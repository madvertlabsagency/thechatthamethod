import { after } from "next/server";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { EDITORS, getSessionUser, hasRole } from "@/lib/auth/session";
import { sha256Hex, validateUpload } from "@/lib/knowledge/file-validation";
import { sourceMetaSchema } from "@/lib/knowledge/upload-meta";
import { enqueueJob, processJobs } from "@/lib/knowledge/ingestion";
import { audit } from "@/lib/audit";
import { log, newRequestId } from "@/lib/log";

export const maxDuration = 60;

/**
 * Knowledge upload: validates (size, extension, magic bytes), dedupes by SHA-256, stores in
 * a PRIVATE bucket, records the source + file, and queues an extraction job. Processing
 * continues asynchronously (after() now, cron for retries).
 */
export async function POST(request: Request) {
  const requestId = newRequestId();
  const user = await getSessionUser();
  if (!user) return Response.json({ error: "Not signed in" }, { status: 401 });
  if (!hasRole(user, EDITORS)) return Response.json({ error: "Forbidden" }, { status: 403 });
  const origin = request.headers.get("origin");
  if (origin && new URL(origin).host !== request.headers.get("host")) return Response.json({ error: "Cross-origin request blocked" }, { status: 403 });

  const svc = createServiceClient();
  const { data: limits } = await svc.from("system_settings").select("value").eq("key", "upload_limits").maybeSingle();
  const maxMb = Number((limits?.value as { max_file_mb?: number })?.max_file_mb ?? 25);
  const maxFiles = Number((limits?.value as { max_files_per_batch?: number })?.max_files_per_batch ?? 20);

  const form = await request.formData();
  const files = form.getAll("files").filter((f): f is File => f instanceof File && f.size > 0);
  const pasted = String(form.get("pasted_text") ?? "").trim();
  if (!files.length && !pasted) return Response.json({ error: "Koi file ya text nahi mila" }, { status: 400 });
  if (files.length > maxFiles) return Response.json({ error: `Ek waqt mein zyada se zyada ${maxFiles} files` }, { status: 400 });

  const baseMeta = sourceMetaSchema.safeParse(Object.fromEntries([...form.entries()].filter(([, v]) => typeof v === "string")));
  if (!baseMeta.success) return Response.json({ error: baseMeta.error.issues[0].message }, { status: 400 });

  const supabase = await createClient(); // inserts go through RLS as the editor
  const inputs: { name: string; type: string; bytes: Uint8Array }[] = [];
  for (const f of files) inputs.push({ name: f.name, type: f.type, bytes: new Uint8Array(await f.arrayBuffer()) });
  if (pasted) inputs.push({ name: `${baseMeta.data.title.slice(0, 60).replace(/[^\w\- ]/g, "")}.txt`, type: "text/plain", bytes: new TextEncoder().encode(pasted) });

  const results: { name: string; status: "queued" | "duplicate" | "rejected"; sourceId?: string; error?: string }[] = [];
  for (const input of inputs) {
    const v = validateUpload({ ...input, size: input.bytes.length }, maxMb * 1024 * 1024);
    if (!v.ok) {
      results.push({ name: input.name, status: "rejected", error: v.error });
      continue;
    }
    const hash = await sha256Hex(input.bytes);
    const { data: dup } = await supabase.from("source_files").select("source_id").eq("sha256", hash).maybeSingle();
    if (dup) {
      results.push({ name: input.name, status: "duplicate", sourceId: dup.source_id, error: "Yeh file pehle se upload ho chuki hai" });
      continue;
    }
    const title = inputs.length > 1 ? `${baseMeta.data.title} — ${input.name}` : baseMeta.data.title;
    const { data: source, error: sErr } = await supabase
      .from("knowledge_sources")
      .insert({ ...baseMeta.data, title, created_by: user.id })
      .select("id")
      .single();
    if (sErr || !source) {
      results.push({ name: input.name, status: "rejected", error: "Source record nahi bana" });
      continue;
    }
    const path = `${source.id}/${hash.slice(0, 16)}-${input.name.replace(/[^\w.\-]/g, "_").slice(-80)}`;
    const { error: upErr } = await supabase.storage.from("knowledge-sources").upload(path, input.bytes, { contentType: v.mime, upsert: false });
    if (upErr) {
      await svc.from("knowledge_sources").delete().eq("id", source.id);
      results.push({ name: input.name, status: "rejected", error: `Storage upload failed: ${upErr.message}` });
      continue;
    }
    const { data: file } = await supabase
      .from("source_files")
      .insert({ source_id: source.id, storage_path: path, file_name: input.name, mime_type: v.mime, size_bytes: input.bytes.length, sha256: hash })
      .select("id")
      .single();
    await enqueueJob(source.id, "extract", file?.id ?? null, user.id);
    await audit({ actorId: user.id, action: "knowledge.source_uploaded", targetType: "source", targetId: source.id, metadata: { file: input.name, bytes: input.bytes.length }, requestId });
    results.push({ name: input.name, status: "queued", sourceId: source.id });
  }

  if (results.some((r) => r.status === "queued")) {
    after(async () => {
      try {
        await processJobs({ maxJobs: 6, timeBudgetMs: 50_000, worker: `upload-${requestId.slice(0, 8)}` });
      } catch (e) {
        log("error", "ingestion.after_failed", { requestId, error: (e as Error).message });
      }
    });
  }
  return Response.json({ results });
}
