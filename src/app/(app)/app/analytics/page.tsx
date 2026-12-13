import { Notice, SectionTitle, Stat, Surface } from "@/components/ui/primitives";
import { IntelShell, Delta } from "@/components/intel/shell";
import { BarChart } from "@/components/intel/bar-chart";
import { CsvImportForm, MetricsForm } from "@/components/intel/forms";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/lib/auth/session";
import { selectBusiness, userTimeZone } from "@/lib/intel/selection";
import { loadSeries } from "@/lib/intel/engine";
import { addDays, pctChange, totals, CurrencyMismatchError } from "@/lib/intel/series";
import { formatMoney } from "@/lib/business/money";
import { deleteMetric } from "../intel-actions";

export const metadata = { title: "Performance Analytics" };

export default async function AnalyticsPage({ searchParams }: { searchParams: Promise<{ business?: string }> }) {
  const sp = await searchParams;
  const user = await requireUser("/app/analytics");
  const supabase = await createClient();
  const { businesses, current } = await selectBusiness(supabase, sp.business);
  if (!current) return <IntelShell title="Performance Analytics" businesses={businesses} current={null} />;
  const tz = await userTimeZone(supabase, user.id);
  let error: string | null = null;
  let data: Awaited<ReturnType<typeof loadSeries>> | null = null;
  try { data = await loadSeries(supabase, current.id, tz, 90); } catch (e) { error = e instanceof CurrencyMismatchError ? e.message : "Could not load data"; }
  const today = data?.today ?? new Date().toISOString().slice(0, 10);
  const to = addDays(today, -1), from = addDays(to, -29), pTo = addDays(from, -1), pFrom = addDays(pTo, -29);
  const cur = data ? totals(data.series, from, to) : null;
  const prev = data ? totals(data.series, pFrom, pTo) : null;
  const ccy = current.currency;
  const window = (data?.series ?? []).filter((d) => d.day >= from && d.day <= to);
  const byDay = new Map(window.map((d) => [d.day, d]));
  const days = Array.from({ length: 30 }, (_, i) => addDays(from, i));
  const sources = [...new Set(window.map((d) => d.source))].join(", ") || "none";
  const { data: rows } = await supabase.from("business_metrics_daily").select("id, day, source, revenue_minor, orders, ad_spend_minor").eq("business_id", current.id).order("day", { ascending: false }).limit(14);
  const period = `${from} to ${to}`;

  return (
    <IntelShell title="Performance Analytics" description="Your numbers from manual entries, CSV imports and orders. Missing days stay empty; nothing is estimated." businesses={businesses} current={current}>
      {error && <Notice tone="critical" className="mb-5" title="Data problem">{error}</Notice>}
      {cur && (
        <>
          <p className="mb-3 text-xs text-fg-3">Last 30 days: {period} ({tz}). {cur.daysWithData} of 30 days have data. Sources: {sources}. Currency: {ccy}.</p>
          <div className="mb-6 grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
            <Stat label="Revenue" value={formatMoney(cur.revenue, ccy)} hint={undefined} />
            <Stat label="Orders" value={cur.orders ?? "—"} />
            <Stat label="AOV" value={formatMoney(cur.aov, ccy)} />
            <Stat label="Ad spend" value={formatMoney(cur.adSpend, ccy)} />
            <Stat label="ROAS" value={cur.roas != null ? `${cur.roas.toFixed(2)}x` : "—"} />
            <Stat label="Profit after ads" value={cur.grossProfit != null ? formatMoney(cur.grossProfit, ccy) : "—"} hint={cur.grossProfit == null ? "Needs COGS, shipping, refunds and ad spend" : undefined} />
          </div>
          <div className="mb-6 grid gap-2 text-xs sm:grid-cols-3">
            <p>Revenue: <Delta pct={pctChange(cur.revenue, prev?.revenue ?? null)} /></p>
            <p>Orders: <Delta pct={pctChange(cur.orders, prev?.orders ?? null)} /></p>
            <p>AOV: <Delta pct={pctChange(cur.aov, prev?.aov ?? null)} /></p>
          </div>
          <div className="mb-8 grid gap-4 lg:grid-cols-2">
            <BarChart title={`Daily revenue (${ccy})`} period={period} source={sources} points={days.map((d) => { const v = byDay.get(d)?.revenue ?? null; return { day: d, value: v, label: formatMoney(v, ccy) }; })} />
            <BarChart title="Daily orders" period={period} source={sources} points={days.map((d) => { const v = byDay.get(d)?.orders ?? null; return { day: d, value: v, label: v == null ? "no data" : String(v) }; })} />
          </div>
        </>
      )}
      <div className="grid gap-5 lg:grid-cols-[2fr_1fr]">
        <Surface className="p-5"><SectionTitle>Add a day</SectionTitle><MetricsForm businessId={current.id} currency={ccy} today={today} /></Surface>
        <div className="space-y-5">
          <Surface className="p-5"><SectionTitle>Import CSV</SectionTitle><CsvImportForm businessId={current.id} kind="metrics" /></Surface>
          <Surface className="p-5">
            <SectionTitle>Recent entries</SectionTitle>
            <ul className="space-y-1 text-sm">
              {(rows ?? []).map((r) => (
                <li key={r.id} className="flex items-center justify-between gap-2">
                  <span className="tabular-nums">{r.day} <span className="text-xs text-fg-3">{r.source}</span></span>
                  <span className="tabular-nums text-fg-2">{formatMoney(r.revenue_minor, ccy)} · {r.orders ?? "—"}</span>
                  <form action={deleteMetric.bind(null, r.id)}><button className="text-xs text-fg-3 hover:text-critical" aria-label={`Delete ${r.day}`}>Delete</button></form>
                </li>
              ))}
              {!rows?.length && <li className="text-fg-3">No entries yet.</li>}
            </ul>
          </Surface>
        </div>
      </div>
    </IntelShell>
  );
}
