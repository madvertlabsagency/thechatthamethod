import { timingSafeEqual } from "node:crypto";
import { processJobs } from "@/lib/knowledge/ingestion";
import { runAllBusinesses } from "@/lib/intel/engine";
import { sendBriefingEmails } from "@/lib/intel/briefing-email";
import { syncAllIntegrations } from "@/lib/integrations/sync-all";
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

/** Scheduled worker (Vercel Cron, once a day on Hobby). Processes ingestion jobs, then runs monitoring and briefings. */
export async function GET(request: Request) {
  if (!authorized(request)) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const svc = createServiceClient();
  const { data: run } = await svc.from("system_jobs").insert({ name: "process-jobs", status: "running" }).select("id").single();
  try {
    const results = await processJobs({ maxJobs: 10, timeBudgetMs: 15_000, worker: "cron" });
    const integrations = await syncAllIntegrations(15_000);
    const monitoring = await runAllBusinesses(15_000);
    const emails = await sendBriefingEmails();
    await svc.from("system_jobs").update({ status: "succeeded", finished_at: new Date().toISOString(), detail: { processed: results.length, results, integrations, monitoring, emails } }).eq("id", run!.id);
    return Response.json({ processed: results.length, integrations, monitoring, emails });
  } catch (e) {
    await svc.from("system_jobs").update({ status: "failed", finished_at: new Date().toISOString(), detail: { error: (e as Error).message } }).eq("id", run!.id);
    return Response.json({ error: "Job processing failed" }, { status: 500 });
  }
}
