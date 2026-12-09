/**
 * Deterministic monitoring rules. No AI: SQL-loaded data goes in, explainable alerts come out.
 * Each rule states its comparison window, minimum data needed, and the evidence it used.
 */
import { formatMoney } from "@/lib/business/money";
import { addDays, pctChange, round, totals, type Day, type Totals } from "./series";

export type Evidence = { label: string; value: string; period?: string; source?: string };
export type Candidate = {
  kind: "alert" | "opportunity";
  ruleKey: string;
  category?: string;
  title: string;
  whatHappened: string;
  occurredOn: string;
  evidence: Evidence[];
  why: string;
  investigation?: string;
  action?: string;
  urgency: "low" | "medium" | "high" | "critical";
  effort?: "low" | "medium" | "high";
  potentialImpact?: string;
  evidenceQuality?: "strong" | "moderate" | "limited";
  suggestedExperiment?: string;
  successMetrics?: string[];
  fingerprint: string;
  principleQuery?: string; // keywords used to look up a relevant published principle
};

export type ProductState = {
  id: string;
  name: string;
  inventory: number | null;
  threshold: number | null;
  unitsLast7: number;
  unitsPrev7: number;
};

export type RuleKey = keyof typeof RULES;
export const RULES = {
  orders_drop: { label: "Orders decline vs previous 7 days", params: { dropPct: 25, minOrders: 20 } },
  aov_drop: { label: "Average order value decline", params: { dropPct: 15, minOrders: 20 } },
  refund_rise: { label: "Refund rate increase", params: { risePoints: 3, minRatePct: 5, minOrders: 30 } },
  margin_drop: { label: "Gross margin deterioration", params: { dropPoints: 5 } },
  revenue_up_profit_down: { label: "Revenue up but profit down", params: { minChangePct: 5 } },
  ad_spend_limit: { label: "Ad spend above monthly limit", params: { limitMinor: 0 } },
  low_inventory: { label: "Inventory below threshold", params: { defaultThreshold: 10 } },
  fast_seller_low_stock: { label: "Fast-selling product with low stock", params: { risePct: 50, minCoverDays: 14 } },
  unfulfilled_backlog: { label: "Unfulfilled orders backlog", params: { olderThanDays: 3, minOrders: 3 } },
  experiment_unresolved: { label: "Experiment past its end date", params: {} },
  stale_data: { label: "Business data is stale", params: { maxAgeDays: 3 } },
} as const;

type Params<K extends RuleKey> = { [P in keyof (typeof RULES)[K]["params"]]: number };
export type RuleConfig = { [K in RuleKey]?: { enabled: boolean; params: Partial<Params<K>> } };

function cfg<K extends RuleKey>(c: RuleConfig, k: K): Params<K> | null {
  const r = c[k];
  if (r && !r.enabled) return null;
  return { ...(RULES[k].params as Params<K>), ...((r?.params ?? {}) as Partial<Params<K>>) };
}

export type RuleInput = {
  today: string;                 // business-local date; "yesterday" is the last complete day
  currency: string;
  series: Day[];
  products: ProductState[];
  unfulfilledOldCount: number;   // orders unfulfilled older than the configured days
  experimentsOverdue: { id: string; title: string; end_date: string }[];
  monthlyAdBudgetMinor: number | null;
  config: RuleConfig;
};

const period = (from: string, to: string) => `${from} to ${to}`;

export function evaluateRules(input: RuleInput): Candidate[] {
  const { series, currency, config } = input;
  const out: Candidate[] = [];
  const end = addDays(input.today, -1);
  const w1 = { from: addDays(end, -6), to: end };
  const w0 = { from: addDays(end, -13), to: addDays(end, -7) };
  const cur7 = totals(series, w1.from, w1.to);
  const prev7 = totals(series, w0.from, w0.to);
  const m = (v: number | null) => formatMoney(v, currency);
  const weekKey = w1.to;

  // Stale data: monitoring is only as fresh as its inputs.
  const sd = cfg(config, "stale_data");
  const last = series.at(-1)?.day ?? null;
  if (sd) {
    const age = last ? Math.round((Date.parse(input.today) - Date.parse(last)) / 86_400_000) : null;
    if (age === null || age > sd.maxAgeDays) {
      out.push({
        kind: "alert", ruleKey: "stale_data", title: last ? "Business data is out of date" : "No business data yet",
        whatHappened: last ? `The latest recorded day is ${last} (${age} days ago).` : "No daily metrics or orders have been recorded for this business.",
        occurredOn: input.today, evidence: [{ label: "Latest data", value: last ?? "none" }],
        why: "Monitoring rules and briefings can only compare periods that have data. Alerts below may be missing or outdated.",
        action: "Add yesterday's numbers in Analytics or import a CSV.", urgency: last ? "medium" : "low",
        fingerprint: `stale_data:${last ?? "none"}`,
      });
    }
  }

  const od = cfg(config, "orders_drop");
  if (od && cur7.orders !== null && prev7.orders !== null && prev7.orders >= od.minOrders) {
    const ch = pctChange(cur7.orders, prev7.orders);
    if (ch !== null && ch <= -od.dropPct) {
      out.push({
        kind: "alert", ruleKey: "orders_drop", title: `Orders down ${Math.abs(ch)}% week over week`,
        whatHappened: `${cur7.orders} orders in the last 7 days vs ${prev7.orders} in the 7 days before.`, occurredOn: end,
        evidence: [
          { label: "Orders", value: String(cur7.orders), period: period(w1.from, w1.to) },
          { label: "Orders (previous)", value: String(prev7.orders), period: period(w0.from, w0.to) },
          ...(cur7.adSpend !== null && prev7.adSpend !== null ? [{ label: "Ad spend change", value: `${pctChange(cur7.adSpend, prev7.adSpend) ?? "n/a"}%` }] : []),
        ],
        why: "A sustained drop in orders usually points to traffic, conversion or stock problems; finding which one early limits lost sales.",
        investigation: "Compare traffic (sessions), conversion rate and ad delivery for the two weeks; check for stock-outs, site errors or a paused campaign.",
        action: "Find the step of the funnel that changed before changing budgets.", urgency: ch <= -50 ? "high" : "medium",
        fingerprint: `orders_drop:${weekKey}`, principleQuery: "orders decline conversion traffic",
      });
    }
  }

  const ad = cfg(config, "aov_drop");
  if (ad && cur7.aov !== null && prev7.aov !== null && (cur7.orders ?? 0) >= ad.minOrders && (prev7.orders ?? 0) >= ad.minOrders) {
    const ch = pctChange(cur7.aov, prev7.aov);
    if (ch !== null && ch <= -ad.dropPct) {
      out.push({
        kind: "alert", ruleKey: "aov_drop", title: `Average order value down ${Math.abs(ch)}%`,
        whatHappened: `AOV was ${m(cur7.aov)} in the last 7 days vs ${m(prev7.aov)} before.`, occurredOn: end,
        evidence: [
          { label: "AOV", value: m(cur7.aov), period: period(w1.from, w1.to) },
          { label: "AOV (previous)", value: m(prev7.aov), period: period(w0.from, w0.to) },
        ],
        why: "Lower AOV with unchanged acquisition costs squeezes the margin left per order.",
        investigation: "Check whether sales shifted to cheaper products, whether discounts increased, or whether bundles/upsells stopped showing.",
        action: "Recalculate break-even ROAS at the new AOV before increasing ad spend.", urgency: "medium",
        fingerprint: `aov_drop:${weekKey}`, principleQuery: "average order value bundle upsell",
      });
    }
  }

  const rr = cfg(config, "refund_rise");
  if (rr) {
    const c14 = totals(series, addDays(end, -13), end);
    const p14 = totals(series, addDays(end, -27), addDays(end, -14));
    if (c14.refundRatePct !== null && p14.refundRatePct !== null && (c14.orders ?? 0) >= rr.minOrders
      && c14.refundRatePct >= rr.minRatePct && c14.refundRatePct - p14.refundRatePct >= rr.risePoints) {
      out.push({
        kind: "alert", ruleKey: "refund_rise", title: `Refund rate rose to ${c14.refundRatePct}%`,
        whatHappened: `Refund rate was ${c14.refundRatePct}% over the last 14 days vs ${p14.refundRatePct}% in the 14 days before.`, occurredOn: end,
        evidence: [
          { label: "Refund rate", value: `${c14.refundRatePct}%`, period: period(addDays(end, -13), end) },
          { label: "Refund rate (previous)", value: `${p14.refundRatePct}%`, period: period(addDays(end, -27), addDays(end, -14)) },
          { label: "Refunded amount", value: m(c14.refunds) },
        ],
        why: "Refunds remove revenue after the acquisition cost is already spent, and often signal a product, expectation or delivery problem.",
        investigation: "Group refunds by product and reason; read recent reviews and support messages; check delivery times.",
        action: "Fix the most common refund reason before scaling the affected product.", urgency: c14.refundRatePct >= 10 ? "high" : "medium",
        fingerprint: `refund_rise:${weekKey}`, principleQuery: "refunds returns product quality",
      });
    }
  }

  const md = cfg(config, "margin_drop");
  if (md) {
    const c14 = totals(series, addDays(end, -13), end);
    const p14 = totals(series, addDays(end, -27), addDays(end, -14));
    const gm = (t: Totals) => (t.grossProfit !== null && t.revenue ? round((t.grossProfit / t.revenue) * 100) : null);
    const a = gm(c14), b = gm(p14);
    if (a !== null && b !== null && b - a >= md.dropPoints) {
      out.push({
        kind: "alert", ruleKey: "margin_drop", title: `Margin after ad spend fell ${round(b - a)} points`,
        whatHappened: `Profit after product, shipping, refunds and ad spend was ${a}% of revenue in the last 14 days vs ${b}% before.`, occurredOn: end,
        evidence: [
          { label: "Margin after ads", value: `${a}%`, period: period(addDays(end, -13), end) },
          { label: "Margin after ads (previous)", value: `${b}%`, period: period(addDays(end, -27), addDays(end, -14)) },
        ],
        why: "Growing sales at a shrinking margin can turn profitable growth into losses.",
        investigation: "Check which cost grew fastest: ad spend, product cost, shipping or refunds.",
        action: "Hold budget increases until the cost driver is understood.", urgency: a < 0 ? "high" : "medium",
        fingerprint: `margin_drop:${weekKey}`, principleQuery: "contribution margin profitability",
      });
    }
  }

  const rp = cfg(config, "revenue_up_profit_down");
  if (rp && cur7.grossProfit !== null && prev7.grossProfit !== null && prev7.grossProfit > 0) {
    const rev = pctChange(cur7.revenue, prev7.revenue);
    const prof = pctChange(cur7.grossProfit, prev7.grossProfit);
    if (rev !== null && prof !== null && rev >= rp.minChangePct && prof <= -rp.minChangePct) {
      out.push({
        kind: "alert", ruleKey: "revenue_up_profit_down", title: "Revenue up, profit down",
        whatHappened: `Revenue rose ${rev}% but profit after ads fell ${Math.abs(prof)}% (last 7 days vs previous 7).`, occurredOn: end,
        evidence: [
          { label: "Revenue", value: `${m(cur7.revenue)} vs ${m(prev7.revenue)}` },
          { label: "Profit after ads", value: `${m(cur7.grossProfit)} vs ${m(prev7.grossProfit)}` },
          { label: "Ad spend", value: `${m(cur7.adSpend)} vs ${m(prev7.adSpend)}` },
        ],
        why: "Extra revenue that costs more than it earns makes the business busier but poorer.",
        investigation: "Check whether the increase came from low-margin products, heavier discounts or less efficient ad spend.",
        action: "Before increasing advertising spend, find where the extra revenue came from.", urgency: "high",
        fingerprint: `revenue_up_profit_down:${weekKey}`, principleQuery: "scaling profit ad spend",
      });
    }
  }

  const as = cfg(config, "ad_spend_limit");
  const limit = as ? (as.limitMinor || input.monthlyAdBudgetMinor || 0) : 0;
  if (as && limit > 0) {
    const monthStart = `${end.slice(0, 7)}-01`;
    const mtd = totals(series, monthStart, end);
    if (mtd.adSpend !== null && mtd.adSpend > limit) {
      out.push({
        kind: "alert", ruleKey: "ad_spend_limit", title: "Ad spend is above your monthly limit",
        whatHappened: `Month-to-date ad spend is ${m(mtd.adSpend)} against a limit of ${m(limit)}.`, occurredOn: end,
        evidence: [{ label: "Ad spend month to date", value: m(mtd.adSpend), period: period(monthStart, end) }, { label: "Limit", value: m(limit) }],
        why: "Spending past the planned budget increases cash risk, especially before revenue is collected.",
        action: "Decide whether to raise the budget deliberately or reduce spend.", urgency: "high",
        fingerprint: `ad_spend_limit:${end.slice(0, 7)}`,
      });
    }
  }

  const li = cfg(config, "low_inventory");
  const fs = cfg(config, "fast_seller_low_stock");
  for (const p of input.products) {
    if (p.inventory === null) continue;
    const th = p.threshold ?? li?.defaultThreshold ?? 10;
    const avgDaily = p.unitsLast7 / 7;
    const cover = avgDaily > 0 ? round(p.inventory / avgDaily, 1) : null;
    if (fs && p.unitsPrev7 > 0 && cover !== null && cover < fs.minCoverDays && (pctChange(p.unitsLast7, p.unitsPrev7) ?? 0) >= fs.risePct) {
      out.push({
        kind: "alert", ruleKey: "fast_seller_low_stock", title: `${p.name} is selling faster with ${cover} days of stock left`,
        whatHappened: `${p.unitsLast7} units sold in the last 7 days vs ${p.unitsPrev7} before; ${p.inventory} in stock.`, occurredOn: end,
        evidence: [{ label: "Units (7 days)", value: String(p.unitsLast7) }, { label: "Units (previous 7)", value: String(p.unitsPrev7) }, { label: "In stock", value: String(p.inventory) }, { label: "Days of cover", value: String(cover) }],
        why: "Running out of a product that is gaining momentum wastes the ad spend that created the demand.",
        action: "Confirm supplier lead time and reorder now, or slow spend on this product until stock arrives.", urgency: cover < 7 ? "critical" : "high",
        fingerprint: `fast_seller_low_stock:${p.id}:${weekKey}`, principleQuery: "inventory stock scaling",
      });
    } else if (li && p.inventory <= th) {
      out.push({
        kind: "alert", ruleKey: "low_inventory", title: `${p.name} is low on stock`,
        whatHappened: `${p.inventory} units left (threshold ${th}).`, occurredOn: input.today,
        evidence: [{ label: "In stock", value: String(p.inventory) }, { label: "Threshold", value: String(th) }, ...(cover !== null ? [{ label: "Days of cover at last 7-day pace", value: String(cover) }] : [])],
        why: "Stock-outs stop sales and can hurt ad delivery and reviews.",
        action: "Check lead time and reorder, or update the threshold if this is expected.", urgency: p.inventory === 0 ? "high" : "medium",
        fingerprint: `low_inventory:${p.id}:${p.inventory <= 0 ? "out" : "low"}`,
      });
    }
  }

  const ub = cfg(config, "unfulfilled_backlog");
  if (ub && input.unfulfilledOldCount >= ub.minOrders) {
    out.push({
      kind: "alert", ruleKey: "unfulfilled_backlog", title: `${input.unfulfilledOldCount} orders unfulfilled for over ${ub.olderThanDays} days`,
      whatHappened: `${input.unfulfilledOldCount} orders placed more than ${ub.olderThanDays} days ago are still unfulfilled.`, occurredOn: input.today,
      evidence: [{ label: "Old unfulfilled orders", value: String(input.unfulfilledOldCount) }],
      why: "Slow fulfilment raises cancellations, refunds and support load.", action: "Check the fulfilment queue and supplier status.",
      urgency: input.unfulfilledOldCount >= 10 ? "high" : "medium", fingerprint: `unfulfilled_backlog:${input.today}`, principleQuery: "fulfillment delivery",
    });
  }

  if (cfg(config, "experiment_unresolved")) {
    for (const e of input.experimentsOverdue) {
      out.push({
        kind: "alert", ruleKey: "experiment_unresolved", title: `Experiment "${e.title}" needs a result`,
        whatHappened: `It was planned to end on ${e.end_date} and has no recorded outcome.`, occurredOn: e.end_date,
        evidence: [{ label: "Planned end", value: e.end_date }],
        why: "An experiment without a recorded result teaches nothing and its decision stays open.",
        action: "Record the result (win, loss or inconclusive) and what you learned.", urgency: "low",
        fingerprint: `experiment_unresolved:${e.id}`,
      });
    }
  }
  return out;
}
