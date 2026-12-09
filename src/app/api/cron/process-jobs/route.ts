import { timingSafeEqual } from "node:crypto";
import { processJobs } from "@/lib/knowledge/ingestion";
import { createServiceClient } from "@/lib/supabase/server";
import { env } from "@/lib/env";

export const maxDuration = 60;

function authorized(request: Request) {
  const secret = env().CRON_SECRET;
  if (!secret) return false;
  const got = Buffer.from(request.headers.get("authorization") ?? "");
  const want = Buffer.from(`Bearer ${secret}`);
  return got.length === want.length && timingSafeEqual(got, want);
}

/** Scheduled worker (e.g. Vercel Cron). Processes queued/retrying ingestion jobs. */
export async function GET(request: Request) {
  if (!authorized(request)) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const svc = createServiceClient();
  const { data: run } = await svc.from("system_jobs").insert({ name: "process-jobs", status: "running" }).select("id").single();
  try {
    const results = await processJobs({ maxJobs: 10, timeBudgetMs: 50_000, worker: "cron" });
    await svc.from("system_jobs").update({ status: "succeeded", finished_at: new Date().toISOString(), detail: { processed: results.length, results } }).eq("id", run!.id);
    return Response.json({ processed: results.length, results });
  } catch (e) {
    await svc.from("system_jobs").update({ status: "failed", finished_at: new Date().toISOString(), detail: { error: (e as Error).message } }).eq("id", run!.id);
    return Response.json({ error: "Job processing failed" }, { status: 500 });
  }
}
