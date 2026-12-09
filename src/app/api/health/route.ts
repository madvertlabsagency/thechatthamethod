import { createServiceClient } from "@/lib/supabase/server";

/** Liveness + dependency check. Exposes no secrets or configuration values. */
export async function GET() {
  const started = Date.now();
  const { error } = await createServiceClient().from("feature_flags").select("key", { head: true, count: "exact" });
  const ok = !error;
  return Response.json({ status: ok ? "ok" : "degraded", database: ok ? "ok" : "error", latency_ms: Date.now() - started }, { status: ok ? 200 : 503 });
}
