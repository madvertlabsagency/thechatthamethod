import { Notice, PageHeader, SectionTitle, Stat, Surface } from "@/components/ui/primitives";
import { createClient } from "@/lib/supabase/server";
import { hasRole, requireRole, PLATFORM_STAFF } from "@/lib/auth/session";
import { formatUsdMicro } from "@/lib/utils";
import { BudgetForm } from "../platform/forms";

export const metadata = { title: "AI Usage & Cost Controls" };

const SCOPE_LABEL: Record<string, string> = { global_monthly: "Platform monthly cap", org_daily: "Per workspace, daily", user_daily: "Per user, daily" };

type Agg = { calls: number; input: number; output: number; cached: number; cost: number };

function UsageTable({ title, data }: { title: string; data: [string, Agg][] }) {
  return (
    <Surface className="overflow-x-auto p-5">
      <SectionTitle>{title}</SectionTitle>
      {data.length ? (
        <table className="w-full text-sm">
          <thead className="text-left text-xs text-fg-3"><tr><th className="py-1 pr-3 font-medium">Name</th><th className="py-1 pr-3 text-right font-medium">Calls</th><th className="py-1 pr-3 text-right font-medium">Input tok</th><th className="py-1 pr-3 text-right font-medium">Output tok</th><th className="py-1 pr-3 text-right font-medium">Cached</th><th className="py-1 text-right font-medium">Cost</th></tr></thead>
          <tbody>{data.map(([k, g]) => (
            <tr key={k} className="border-t border-line"><td className="py-2 pr-3 font-mono text-xs">{k}</td><td className="py-2 pr-3 text-right tabular-nums">{g.calls}</td><td className="py-2 pr-3 text-right tabular-nums">{g.input.toLocaleString()}</td><td className="py-2 pr-3 text-right tabular-nums">{g.output.toLocaleString()}</td><td className="py-2 pr-3 text-right tabular-nums">{g.cached.toLocaleString()}</td><td className="py-2 text-right tabular-nums">{formatUsdMicro(g.cost)}</td></tr>
          ))}</tbody>
        </table>
      ) : <p className="text-sm text-fg-3">No AI usage recorded this month.</p>}
    </Surface>
  );
}

export default async function UsagePage() {
  const me = await requireRole(PLATFORM_STAFF);
  const supabase = await createClient();
  const now = new Date();
  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString();
  const dayStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())).toISOString();
  const [{ data: records }, { data: limits }] = await Promise.all([
    supabase.from("usage_records").select("feature, model, input_tokens, output_tokens, cache_read_tokens, cost_micro_usd, created_at").gte("created_at", monthStart).limit(20000),
    supabase.from("budget_limits").select("*").is("scope_id", null),
  ]);
  const rows = records ?? [];
  const month = rows.reduce((n, r) => n + Number(r.cost_micro_usd), 0);
  const today = rows.filter((r) => r.created_at >= dayStart).reduce((n, r) => n + Number(r.cost_micro_usd), 0);
  const group = (key: (r: (typeof rows)[number]) => string) => {
    const m = new Map<string, Agg>();
    for (const r of rows) {
      const k = key(r); const g = m.get(k) ?? { calls: 0, input: 0, output: 0, cached: 0, cost: 0 };
      g.calls++; g.input += r.input_tokens; g.output += r.output_tokens; g.cached += r.cache_read_tokens; g.cost += Number(r.cost_micro_usd); m.set(k, g);
    }
    return [...m.entries()].sort((a, b) => b[1].cost - a[1].cost);
  };
  const global = Number(limits?.find((l) => l.scope === "global_monthly")?.limit_micro_usd ?? 0);
  const pct = global ? Math.min(100, Math.round((month / global) * 100)) : 0;
  const isOwner = hasRole(me, ["platform_owner"]);
  return (
    <div className="mx-auto max-w-6xl px-4 py-8 md:px-8">
      <PageHeader eyebrow="Platform" title="AI Usage & Cost Controls" description="Every paid AI call reserves budget before it runs and records actual tokens and cost after. When a limit is reached, chat falls back to retrieval-only answers." />
      {pct >= 80 && <Notice tone={pct >= 100 ? "critical" : "warning"} className="mb-5" title={`${pct}% of the monthly cap used`}>Consider raising the cap or reducing usage.</Notice>}
      <div className="mb-5 grid gap-4 sm:grid-cols-3">
        <Surface className="p-5"><Stat label="Spend this month (UTC)" value={formatUsdMicro(month)} hint={global ? `of ${formatUsdMicro(global)} cap` : "no cap set"} /></Surface>
        <Surface className="p-5"><Stat label="Spend today (UTC)" value={formatUsdMicro(today)} /></Surface>
        <Surface className="p-5"><Stat label="AI calls this month" value={rows.length} /></Surface>
      </div>
      {global > 0 && <div className="mb-5 h-2 overflow-hidden rounded-full bg-surface-2" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Monthly budget used"><div className={`h-full ${pct >= 100 ? "bg-critical" : pct >= 80 ? "bg-warning" : "bg-indigo"}`} style={{ width: `${pct}%` }} /></div>}
      <div className="grid gap-5 lg:grid-cols-2">
        <UsageTable title="By feature" data={group((r) => r.feature)} />
        <UsageTable title="By model" data={group((r) => r.model ?? "unknown")} />
      </div>
      <Surface className="mt-5 p-5">
        <SectionTitle>Budget limits</SectionTitle>
        <ul className="space-y-3 text-sm">
          {(limits ?? []).map((l) => (
            <li key={l.scope} className="flex flex-wrap items-center justify-between gap-3">
              <span>{SCOPE_LABEL[l.scope] ?? l.scope}</span>
              {isOwner ? <BudgetForm scope={l.scope} valueUsd={Number(l.limit_micro_usd) / 1_000_000} /> : <span className="tabular-nums">{formatUsdMicro(Number(l.limit_micro_usd))}</span>}
            </li>
          ))}
        </ul>
        {!isOwner && <p className="mt-3 text-xs text-fg-3">Only the platform owner can change limits.</p>}
      </Surface>
    </div>
  );
}
