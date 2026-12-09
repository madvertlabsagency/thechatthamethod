/** Daily briefing content, built from calculated numbers only. */
import { formatMoney } from "@/lib/business/money";
import { addDays, pctChange, totals, type Day } from "./series";

export type BriefingInsight = { id: string; kind: "alert" | "opportunity"; title: string; urgency: string; recommended_action: string | null; principle?: { code: string; title: string } | null };
export type BriefingTask = { id: string; title: string; due_date: string | null };

export type BriefingContent = {
  date: string;              // the day reported on ("yesterday")
  currency: string;
  headline: string;
  hasData: boolean;
  yesterday: { revenue: string; orders: string; aov: string; adSpend: string; roas: string; source: string | null };
  comparison: { label: string; revenuePct: number | null; ordersPct: number | null; aovPct: number | null };
  risks: { id: string; title: string; urgency: string }[];
  opportunities: { id: string; title: string }[];
  tasks: { id: string; title: string; due_date: string | null; overdue: boolean }[];
  principles: { code: string; title: string }[];
  actions: string[];
};

const U: Record<string, number> = { critical: 4, high: 3, medium: 2, low: 1 };

export function buildBriefing(opts: { today: string; currency: string; series: Day[]; insights: BriefingInsight[]; tasks: BriefingTask[] }): BriefingContent {
  const { today, currency, series } = opts;
  const y = addDays(today, -1);
  const lastWeek = addDays(y, -7);
  const cur = totals(series, y, y);
  const prev = totals(series, lastWeek, lastWeek);
  const m = (v: number | null) => formatMoney(v, currency);
  const hasData = cur.daysWithData > 0;
  const comparison = {
    label: `vs ${lastWeek} (same weekday last week)`,
    revenuePct: pctChange(cur.revenue, prev.revenue),
    ordersPct: pctChange(cur.orders, prev.orders),
    aovPct: pctChange(cur.aov, prev.aov),
  };

  let headline: string;
  if (!hasData) headline = `No data recorded for ${y}. Add yesterday's numbers to get a full briefing.`;
  else if (comparison.revenuePct === null) headline = `Revenue yesterday was ${m(cur.revenue)} from ${cur.orders ?? 0} orders. There is no data for the same day last week to compare.`;
  else {
    const rev = comparison.revenuePct >= 0 ? "increased" : "decreased";
    const aov = comparison.aovPct;
    if (comparison.revenuePct > 0 && aov !== null && aov < -5) headline = `Your revenue ${rev} yesterday, but average order value decreased. Before increasing advertising spend, check whether the increase came from low-margin products.`;
    else if (comparison.revenuePct < -20) headline = `Revenue ${rev} ${Math.abs(comparison.revenuePct)}% compared with the same day last week. Check traffic, conversion and stock before changing budgets.`;
    else headline = `Revenue ${rev} ${Math.abs(comparison.revenuePct)}% compared with the same day last week.`;
  }

  const alerts = opts.insights.filter((i) => i.kind === "alert").sort((a, b) => (U[b.urgency] ?? 0) - (U[a.urgency] ?? 0));
  const opps = opts.insights.filter((i) => i.kind === "opportunity");
  const tasks = opts.tasks.map((t) => ({ ...t, overdue: Boolean(t.due_date && t.due_date < today) }));
  const principles = [...new Map(opts.insights.filter((i) => i.principle).map((i) => [i.principle!.code, i.principle!])).values()].slice(0, 3);

  const actions: string[] = [];
  for (const a of alerts) if (a.recommended_action && actions.length < 3) actions.push(a.recommended_action);
  for (const t of tasks.filter((t) => t.overdue)) if (actions.length < 3) actions.push(`Finish overdue task: ${t.title}`);
  for (const o of opps) if (o.recommended_action && actions.length < 3) actions.push(o.recommended_action);
  if (!hasData && actions.length < 3) actions.unshift("Record yesterday's revenue, orders and ad spend in Analytics.");

  return {
    date: y, currency, headline, hasData,
    yesterday: {
      revenue: m(cur.revenue), orders: cur.orders === null ? "—" : String(cur.orders), aov: m(cur.aov), adSpend: m(cur.adSpend),
      roas: cur.roas === null ? "—" : String(cur.roas), source: series.find((d) => d.day === y)?.source ?? null,
    },
    comparison,
    risks: alerts.slice(0, 5).map((a) => ({ id: a.id, title: a.title, urgency: a.urgency })),
    opportunities: opps.slice(0, 3).map((o) => ({ id: o.id, title: o.title })),
    tasks: tasks.slice(0, 5), principles, actions: actions.slice(0, 3),
  };
}
