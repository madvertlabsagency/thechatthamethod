/**
 * Builds one daily series per business from orders and daily metric rows.
 * Pure functions: no database access, so the rules are unit-testable.
 *
 * Source priority per day: orders (shopify > csv > manual) win over daily metric rows
 * (csv > manual), so the same sales are never counted twice. Every day keeps its source label.
 */
export type MetricRow = {
  day: string;
  source: "manual" | "csv";
  currency: string;
  revenue_minor: number | null;
  orders: number | null;
  units: number | null;
  ad_spend_minor: number | null;
  refunds_minor: number | null;
  refund_count: number | null;
  cogs_minor: number | null;
  shipping_cost_minor: number | null;
  sessions: number | null;
  new_customers: number | null;
};

export type OrderRow = {
  ordered_at: string;
  source: "csv" | "manual" | "shopify";
  currency: string;
  total_minor: number;
  refunded_minor: number;
  cancelled_at: string | null;
  fulfillment_status: string | null;
};

export type Day = {
  day: string;
  source: string;
  revenue: number | null;  // minor units
  orders: number | null;
  adSpend: number | null;
  refunds: number | null;
  refundCount: number | null;
  cogs: number | null;
  shipping: number | null;
  sessions: number | null;
};

export class CurrencyMismatchError extends Error {}

/** Calendar day (YYYY-MM-DD) of an instant in a time zone. */
export function dayInZone(instant: string | Date, timeZone: string) {
  const d = typeof instant === "string" ? new Date(instant) : instant;
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
}

export function addDays(day: string, n: number) {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

const ORDER_PRIORITY = { shopify: 3, csv: 2, manual: 1 } as const;
const METRIC_PRIORITY = { csv: 2, manual: 1 } as const;

export function buildSeries(opts: { currency: string; timeZone: string; metrics: MetricRow[]; orders: OrderRow[] }): Day[] {
  const { currency, timeZone } = opts;
  for (const r of [...opts.metrics, ...opts.orders]) {
    if (r.currency !== currency) throw new CurrencyMismatchError(`Data in ${r.currency} cannot be mixed with the business currency ${currency}`);
  }
  const byDay = new Map<string, Day>();

  // Orders: pick the best source per day, then aggregate that source only.
  const best = new Map<string, number>();
  for (const o of opts.orders) {
    const d = dayInZone(o.ordered_at, timeZone);
    best.set(d, Math.max(best.get(d) ?? 0, ORDER_PRIORITY[o.source]));
  }
  for (const o of opts.orders) {
    const d = dayInZone(o.ordered_at, timeZone);
    if (ORDER_PRIORITY[o.source] !== best.get(d)) continue;
    const cur = byDay.get(d) ?? { day: d, source: `orders:${o.source}`, revenue: 0, orders: 0, adSpend: null, refunds: 0, refundCount: 0, cogs: null, shipping: null, sessions: null };
    if (!o.cancelled_at) {
      cur.revenue = (cur.revenue ?? 0) + o.total_minor;
      cur.orders = (cur.orders ?? 0) + 1;
    }
    if (o.refunded_minor > 0) {
      cur.refunds = (cur.refunds ?? 0) + o.refunded_minor;
      cur.refundCount = (cur.refundCount ?? 0) + 1;
    }
    byDay.set(d, cur);
  }

  // Metric rows: the best metric source per day. Sales fields only fill days without orders;
  // ad spend, costs and sessions are always taken from metric rows (orders do not carry them).
  const bestMetric = new Map<string, MetricRow>();
  for (const m of opts.metrics) {
    const prev = bestMetric.get(m.day);
    if (!prev || METRIC_PRIORITY[m.source] > METRIC_PRIORITY[prev.source]) bestMetric.set(m.day, m);
  }
  for (const [d, m] of bestMetric) {
    const cur = byDay.get(d);
    if (cur) {
      cur.adSpend = m.ad_spend_minor;
      cur.cogs = m.cogs_minor;
      cur.shipping = m.shipping_cost_minor;
      cur.sessions = m.sessions;
      cur.source += `+metrics:${m.source}`;
    } else {
      byDay.set(d, {
        day: d, source: `metrics:${m.source}`, revenue: m.revenue_minor, orders: m.orders, adSpend: m.ad_spend_minor,
        refunds: m.refunds_minor, refundCount: m.refund_count, cogs: m.cogs_minor, shipping: m.shipping_cost_minor, sessions: m.sessions,
      });
    }
  }
  return [...byDay.values()].sort((a, b) => a.day.localeCompare(b.day));
}

export type Totals = {
  days: number;
  daysWithData: number;
  revenue: number | null;
  orders: number | null;
  adSpend: number | null;
  refunds: number | null;
  refundCount: number | null;
  cogs: number | null;
  shipping: number | null;
  sessions: number | null;
  aov: number | null;          // minor units
  roas: number | null;
  refundRatePct: number | null;
  conversionPct: number | null;
  grossProfit: number | null;  // revenue - refunds - cogs - shipping - ad spend (only if all known)
};

function sum(days: Day[], k: keyof Day) {
  const vals = days.map((d) => d[k]).filter((v): v is number => typeof v === "number");
  return vals.length ? vals.reduce((a, b) => a + b, 0) : null;
}

/** Totals for the inclusive window [from, to]. */
export function totals(series: Day[], from: string, to: string): Totals {
  const days = series.filter((d) => d.day >= from && d.day <= to);
  const span = Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000) + 1;
  const revenue = sum(days, "revenue");
  const orders = sum(days, "orders");
  const adSpend = sum(days, "adSpend");
  const refunds = sum(days, "refunds");
  const refundCount = sum(days, "refundCount");
  const cogs = sum(days, "cogs");
  const shipping = sum(days, "shipping");
  const sessions = sum(days, "sessions");
  const profitKnown = revenue !== null && cogs !== null && adSpend !== null;
  return {
    days: span,
    daysWithData: days.length,
    revenue, orders, adSpend, refunds, refundCount, cogs, shipping, sessions,
    aov: revenue !== null && orders ? Math.round(revenue / orders) : null,
    roas: revenue !== null && adSpend ? round(revenue / adSpend) : null,
    refundRatePct: refundCount !== null && orders ? round((refundCount / orders) * 100) : null,
    conversionPct: orders !== null && sessions ? round((orders / sessions) * 100) : null,
    grossProfit: profitKnown ? revenue! - (refunds ?? 0) - cogs! - (shipping ?? 0) - adSpend! : null,
  };
}

/** Percentage change, or null when the base is missing or zero. */
export function pctChange(current: number | null, previous: number | null) {
  if (current === null || previous === null || previous === 0) return null;
  return round(((current - previous) / previous) * 100);
}

export function round(n: number, d = 2) {
  return Math.round(n * 10 ** d) / 10 ** d;
}
