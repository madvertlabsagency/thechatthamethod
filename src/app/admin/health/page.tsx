import { Badge, PageHeader, SectionTitle, Surface } from "@/components/ui/primitives";
import { createClient } from "@/lib/supabase/server";
import { requireRole, KNOWLEDGE_STAFF } from "@/lib/auth/session";
import { aiConfigured, embeddingsConfigured, env } from "@/lib/env";
import { formatDateTime } from "@/lib/utils";

export const metadata = { title: "System Health" };

async function timeDbPing(supabase: Awaited<ReturnType<typeof createClient>>) {
  const t0 = performance.now();
  const { error } = await supabase.from("feature_flags").select("key", { head: true, count: "exact" });
  return { error, ms: Math.round(performance.now() - t0) };
}

export default async function HealthPage() {
  await requireRole(KNOWLEDGE_STAFF);
  const supabase = await createClient();
  const e = env();
  const { error: dbErr, ms: dbMs } = await timeDbPing(supabase);
  const [{ data: cronRuns }, { count: queued }, { count: dead }, { data: recentFailed }] = await Promise.all([
    supabase.from("system_jobs").select("id, name, status, started_at, finished_at, detail").order("started_at", { ascending: false }).limit(10),
    supabase.from("ingestion_jobs").select("id", { count: "exact", head: true }).in("status", ["queued", "running"]),
    supabase.from("ingestion_jobs").select("id", { count: "exact", head: true }).eq("status", "dead"),
    supabase.from("ingestion_jobs").select("id, kind, last_error, attempts, updated_at").in("status", ["dead", "failed"]).order("updated_at", { ascending: false }).limit(10),
  ]);
  const checks: { name: string; state: "ok" | "degraded" | "off" | "error"; detail: string }[] = [
    { name: "Database (Supabase)", state: dbErr ? "error" : "ok", detail: dbErr ? "Query failed" : `${dbMs} ms` },
    { name: "AI provider", state: aiConfigured() ? "ok" : "off", detail: aiConfigured() ? `${e.AI_PROVIDER} · ${e.AI_CHAT_MODEL}` : "Not configured: chat runs retrieval-only" },
    { name: "Embeddings", state: embeddingsConfigured() ? "ok" : "off", detail: embeddingsConfigured() ? `${e.AI_EMBEDDING_PROVIDER} · ${e.AI_EMBEDDING_MODEL}` : "Not configured: keyword search only" },
    { name: "Scheduled worker (cron)", state: !e.CRON_SECRET ? "off" : cronRuns?.[0]?.status === "failed" ? "degraded" : "ok", detail: !e.CRON_SECRET ? "CRON_SECRET not set" : cronRuns?.[0] ? `Last run ${formatDateTime(cronRuns[0].started_at)}` : "No runs recorded yet" },
    { name: "Ingestion queue", state: (dead ?? 0) > 0 ? "degraded" : "ok", detail: `${queued ?? 0} pending · ${dead ?? 0} dead-lettered` },
    { name: "Voice", state: e.ENABLE_VOICE ? "ok" : "off", detail: e.ENABLE_VOICE ? "Enabled" : "Browser dictation only; server voice not enabled" },
    { name: "Shopify", state: "off", detail: "Planned for Phase 4" },
    { name: "Error tracking", state: "off", detail: "No external tracker connected; structured, redacted server logs only" },
  ];
  const tone = { ok: "success", degraded: "warning", off: "neutral", error: "critical" } as const;
  return (
    <div className="mx-auto max-w-5xl px-4 py-8 md:px-8">
      <PageHeader eyebrow="Overview" title="System Health" description="Live checks run when this page loads. Nothing here is simulated." />
      <Surface className="p-5">
        <ul className="divide-y divide-line text-sm">
          {checks.map((c) => (
            <li key={c.name} className="flex items-center justify-between gap-3 py-3"><div><p className="font-medium">{c.name}</p><p className="text-xs text-fg-2">{c.detail}</p></div><Badge tone={tone[c.state]}>{c.state}</Badge></li>
          ))}
        </ul>
      </Surface>
      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        <Surface className="p-5">
          <SectionTitle>Recent worker runs</SectionTitle>
          <ul className="space-y-2 text-sm">
            {(cronRuns ?? []).map((r) => (
              <li key={r.id} className="flex justify-between gap-2"><span className="text-xs text-fg-2">{formatDateTime(r.started_at)} · {r.name}</span><Badge tone={r.status === "succeeded" ? "success" : r.status === "failed" ? "critical" : "neutral"}>{r.status}</Badge></li>
            ))}
            {!cronRuns?.length && <li className="text-fg-3">No worker runs yet.</li>}
          </ul>
        </Surface>
        <Surface className="p-5">
          <SectionTitle>Recent job failures</SectionTitle>
          <ul className="space-y-2 text-sm">
            {(recentFailed ?? []).map((j) => (
              <li key={j.id}><span className="font-mono text-xs">{j.kind}</span> <span className="text-xs text-fg-3">attempt {j.attempts} · {formatDateTime(j.updated_at)}</span><p className="truncate text-xs text-critical">{j.last_error}</p></li>
            ))}
            {!recentFailed?.length && <li className="text-fg-3">No failures.</li>}
          </ul>
        </Surface>
      </div>
    </div>
  );
}
