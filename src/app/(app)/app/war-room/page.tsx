import { SectionTitle, Stat, Surface } from "@/components/ui/primitives";
import { IntelShell } from "@/components/intel/shell";
import { RunChecksButton } from "@/components/intel/forms";
import { InsightCard, INSIGHT_SELECT, type InsightRow } from "@/components/intel/insight-card";
import { RuleForm } from "@/components/intel/rule-form";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/lib/auth/session";
import { selectBusiness } from "@/lib/intel/selection";
import { RULES } from "@/lib/intel/rules";

export const metadata = { title: "Business War Room" };
const U: Record<string, number> = { critical: 0, high: 1, medium: 2, low: 3 };

export default async function WarRoom({ searchParams }: { searchParams: Promise<{ business?: string; show?: string }> }) {
  const sp = await searchParams;
  await requireUser("/app/war-room");
  const supabase = await createClient();
  const { businesses, current } = await selectBusiness(supabase, sp.business);
  if (!current) return <IntelShell title="Business War Room" businesses={businesses} current={null} />;
  const [{ data: rows }, { data: rules }, { data: latestMetric }, { data: latestOrder }] = await Promise.all([
    supabase.from("insights").select(INSIGHT_SELECT).eq("business_id", current.id).eq("kind", "alert").order("created_at", { ascending: false }).limit(200),
    supabase.from("monitoring_rules").select("rule_key, enabled, params, cooldown_hours").eq("business_id", current.id),
    supabase.from("business_metrics_daily").select("day").eq("business_id", current.id).order("day", { ascending: false }).limit(1),
    supabase.from("orders").select("ordered_at").eq("business_id", current.id).order("ordered_at", { ascending: false }).limit(1),
  ]);
  const now = new Date().toISOString();
  const all = (rows ?? []) as unknown as (InsightRow & { snoozed_until: string | null })[];
  const active = all.filter((i) => i.status === "open" || (i.status === "snoozed" && (i.snoozed_until ?? "") <= now)).sort((a, b) => U[a.urgency] - U[b.urgency]);
  const closed = all.filter((i) => !active.includes(i)).slice(0, 20);
  const cfg = new Map((rules ?? []).map((r) => [r.rule_key, r]));

  return (
    <IntelShell title="Business War Room" description="Alerts from fixed rules over your own data. Each alert shows the numbers it is based on; nothing is guessed." businesses={businesses} current={current}>
      <div className="mb-6 grid gap-3 sm:grid-cols-4">
        <Stat label="Open alerts" value={active.length} />
        <Stat label="Critical / high" value={active.filter((a) => U[a.urgency] <= 1).length} />
        <Stat label="Latest metrics day" value={latestMetric?.[0]?.day ?? "none"} />
        <Stat label="Latest order" value={latestOrder?.[0]?.ordered_at?.slice(0, 10) ?? "none"} />
      </div>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-fg-3">Checks run when you save data, when you press the button, and once a day on the server schedule. They don&apos;t watch your store continuously.</p>
        <RunChecksButton businessId={current.id} />
      </div>
      <section className="mb-8 space-y-3" aria-label="Open alerts">
        {active.map((i) => <InsightCard key={i.id} i={i} businessId={current.id} />)}
        {!active.length && <Surface className="p-5 text-sm text-fg-2">No open alerts. That only means none of the enabled rules fired on the data you have.</Surface>}
      </section>
      {!!closed.length && (
        <details className="mb-8">
          <summary className="cursor-pointer text-sm text-fg-2">Dismissed, snoozed and resolved ({closed.length})</summary>
          <div className="mt-3 space-y-3">{closed.map((i) => <InsightCard key={i.id} i={i} businessId={current.id} />)}</div>
        </details>
      )}
      <Surface className="p-5">
        <SectionTitle>Monitoring rules</SectionTitle>
        <p className="mb-2 text-xs text-fg-3">Empty fields use the default shown in grey. Money limits are in {current.currency}.</p>
        {Object.entries(RULES).map(([k, r]) => {
          const c = cfg.get(k);
          return <RuleForm key={k} businessId={current.id} ruleKey={k} label={r.label} defaults={r.params as Record<string, number>} current={(c?.params as Record<string, number>) ?? {}} enabled={c ? c.enabled : true} cooldown={c?.cooldown_hours ?? 24} />;
        })}
      </Surface>
    </IntelShell>
  );
}
