import Link from "next/link";
import { PageHeader, SectionTitle, Stat, Surface, Notice } from "@/components/ui/primitives";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { requireUser } from "@/lib/auth/session";
import { aiConfigured, embeddingsConfigured } from "@/lib/env";
import { formatUsdMicro } from "@/lib/utils";

export const metadata = { title: "Admin Dashboard" };

export default async function AdminDashboard() {
  await requireUser();
  const supabase = await createClient();
  const svc = createServiceClient();
  const monthStart = new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), 1)).toISOString();
  const count = async (q: PromiseLike<{ count: number | null }>) => (await q).count ?? 0;
  const [sources, principlesPublished, awaiting, editorial, queued, failed, conflicts, users] = await Promise.all([
    count(supabase.from("knowledge_sources").select("id", { count: "exact", head: true })),
    count(supabase.from("principles").select("id", { count: "exact", head: true }).eq("status", "published")),
    count(supabase.from("principles").select("id", { count: "exact", head: true }).eq("status", "awaiting_mentor_approval")),
    count(supabase.from("principles").select("id", { count: "exact", head: true }).in("status", ["draft", "ai_extracted", "editorial_review", "requires_revision"])),
    count(supabase.from("ingestion_jobs").select("id", { count: "exact", head: true }).in("status", ["queued", "running"])),
    count(supabase.from("ingestion_jobs").select("id", { count: "exact", head: true }).in("status", ["dead", "failed"])),
    count(supabase.from("knowledge_conflicts").select("id", { count: "exact", head: true }).eq("status", "open")),
    count(svc.from("profiles").select("id", { count: "exact", head: true })),
  ]);
  const { data: usage } = await svc.from("usage_records").select("cost_micro_usd").gte("created_at", monthStart);
  const { data: budget } = await svc.from("budget_limits").select("limit_micro_usd").eq("scope", "global_monthly").is("scope_id", null).maybeSingle();
  const spent = (usage ?? []).reduce((n, u) => n + Number(u.cost_micro_usd), 0);
  const limit = Number(budget?.limit_micro_usd ?? 0);
  return (
    <div className="mx-auto max-w-6xl px-4 py-8 md:px-8">
      <PageHeader eyebrow="Overview" title="Admin Dashboard" />
      {(!aiConfigured() || !embeddingsConfigured()) && (
        <Notice tone="warning" title="Degraded mode" className="mb-6">
          {!aiConfigured() && "AI provider not configured: chat is retrieval-only and AI extraction is skipped. "}
          {!embeddingsConfigured() && "Embedding provider not configured: retrieval uses keyword/trigram search only (no semantic search)."}
        </Notice>
      )}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Surface className="p-5"><Stat label="Knowledge sources" value={sources} /></Surface>
        <Surface className="p-5"><Stat label="Published principles" value={principlesPublished} /></Surface>
        <Link href="/admin/review"><Surface className="p-5 hover:border-line-strong"><Stat label="Awaiting mentor approval" value={awaiting} hint={`${editorial} in editorial pipeline`} /></Surface></Link>
        <Link href="/admin/review#conflicts"><Surface className="p-5 hover:border-line-strong"><Stat label="Open conflicts & reports" value={conflicts} /></Surface></Link>
        <Link href="/admin/knowledge/queue"><Surface className="p-5 hover:border-line-strong"><Stat label="Jobs in queue" value={queued} hint={failed ? `${failed} failed / dead` : "No failures"} /></Surface></Link>
        <Link href="/admin/usage"><Surface className="p-5 hover:border-line-strong"><Stat label="AI spend this month" value={formatUsdMicro(spent)} hint={limit ? `of ${formatUsdMicro(limit)} limit` : "No limit set"} /></Surface></Link>
        <Surface className="p-5"><Stat label="Users" value={users} /></Surface>
        <Link href="/admin/health"><Surface className="p-5 hover:border-line-strong"><Stat label="System health" value="View" hint="Providers, scheduler, storage" /></Surface></Link>
      </div>
      <Surface className="mt-6 p-5">
        <SectionTitle>Privacy boundary</SectionTitle>
        <p className="text-sm text-fg-2">Admin roles have no database access to users&apos; private businesses or conversations. Consented, time-limited support access is planned for Phase 5.</p>
      </Surface>
    </div>
  );
}
