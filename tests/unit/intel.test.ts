import { describe, expect, it } from "vitest";
import { buildSeries, totals, addDays, CurrencyMismatchError, type MetricRow, type OrderRow } from "@/lib/intel/series";
import { evaluateRules } from "@/lib/intel/rules";
import { generateOpportunities, rankScore } from "@/lib/intel/opportunities";
import { buildBriefing } from "@/lib/intel/briefing";
import { mapMetricsCsv, mapOrdersCsv, parseCsv } from "@/lib/intel/csv";

const metric = (day: string, o: Partial<MetricRow> = {}): MetricRow => ({
  day, source: "manual", currency: "USD", revenue_minor: 100_00, orders: 10, units: 10, ad_spend_minor: 30_00, refunds_minor: 0, refund_count: 0,
  cogs_minor: 30_00, shipping_cost_minor: 10_00, sessions: 500, new_customers: null, ...o,
});
const days = (end: string, n: number, f: (d: string, i: number) => Partial<MetricRow>) =>
  Array.from({ length: n }, (_, i) => { const d = addDays(end, -i); return metric(d, f(d, i)); });

const base = { currency: "USD", products: [], unfulfilledOldCount: 0, experimentsOverdue: [], monthlyAdBudgetMinor: null, config: {} };

describe("series", () => {
  it("orders win over metric rows for sales but keep ad spend from metrics", () => {
    const orders: OrderRow[] = [
      { ordered_at: "2026-12-01T10:00:00Z", source: "csv", currency: "USD", total_minor: 50_00, refunded_minor: 0, cancelled_at: null, fulfillment_status: "fulfilled" },
      { ordered_at: "2026-12-01T11:00:00Z", source: "csv", currency: "USD", total_minor: 70_00, refunded_minor: 20_00, cancelled_at: null, fulfillment_status: "fulfilled" },
      { ordered_at: "2026-12-01T12:00:00Z", source: "csv", currency: "USD", total_minor: 99_00, refunded_minor: 0, cancelled_at: "2026-12-01T13:00:00Z", fulfillment_status: null },
    ];
    const s = buildSeries({ currency: "USD", timeZone: "Asia/Karachi", metrics: [metric("2026-12-01")], orders });
    expect(s).toHaveLength(1);
    expect(s[0]).toMatchObject({ revenue: 120_00, orders: 2, refunds: 20_00, refundCount: 1, adSpend: 30_00 });
    expect(s[0].source).toBe("orders:csv+metrics:manual");
  });
  it("assigns orders to the business-local day", () => {
    const o: OrderRow = { ordered_at: "2026-12-01T20:30:00Z", source: "csv", currency: "USD", total_minor: 1, refunded_minor: 0, cancelled_at: null, fulfillment_status: null };
    expect(buildSeries({ currency: "USD", timeZone: "Asia/Karachi", metrics: [], orders: [o] })[0].day).toBe("2026-12-02");
  });
  it("refuses to mix currencies", () => {
    expect(() => buildSeries({ currency: "PKR", timeZone: "UTC", metrics: [metric("2026-12-01")], orders: [] })).toThrow(CurrencyMismatchError);
  });
  it("computes AOV, ROAS and profit only from known values", () => {
    const t = totals([{ day: "2026-12-01", source: "x", revenue: 1000, orders: 4, adSpend: 250, refunds: 0, refundCount: 0, cogs: null, shipping: null, sessions: null }], "2026-12-01", "2026-12-01");
    expect(t).toMatchObject({ aov: 250, roas: 4, grossProfit: null, conversionPct: null });
  });
});

describe("monitoring rules", () => {
  const today = "2026-12-20";
  it("flags a week-over-week order drop with evidence and needs enough data", () => {
    const series = buildSeries({ currency: "USD", timeZone: "UTC", orders: [], metrics: days("2026-12-19", 14, (_, i) => ({ orders: i < 7 ? 5 : 10, revenue_minor: i < 7 ? 50_00 : 100_00 })) });
    const out = evaluateRules({ ...base, today, series });
    const a = out.find((c) => c.ruleKey === "orders_drop")!;
    expect(a.title).toBe("Orders down 50% week over week");
    expect(a.evidence[0]).toMatchObject({ value: "35", period: "2026-12-13 to 2026-12-19" });
    const thin = buildSeries({ currency: "USD", timeZone: "UTC", orders: [], metrics: days("2026-12-19", 14, (_, i) => ({ orders: i < 7 ? 1 : 2 })) });
    expect(evaluateRules({ ...base, today, series: thin }).some((c) => c.ruleKey === "orders_drop")).toBe(false);
  });
  it("revenue up but profit down", () => {
    const series = buildSeries({ currency: "USD", timeZone: "UTC", orders: [], metrics: days("2026-12-19", 14, (_, i) => (i < 7 ? { revenue_minor: 120_00, ad_spend_minor: 80_00 } : {})) });
    expect(evaluateRules({ ...base, today, series }).map((c) => c.ruleKey)).toContain("revenue_up_profit_down");
  });
  it("respects disabled rules and custom thresholds", () => {
    const series = buildSeries({ currency: "USD", timeZone: "UTC", orders: [], metrics: days("2026-12-19", 14, (_, i) => ({ orders: i < 7 ? 8 : 10 })) });
    expect(evaluateRules({ ...base, today, series }).some((c) => c.ruleKey === "orders_drop")).toBe(false);
    expect(evaluateRules({ ...base, today, series, config: { orders_drop: { enabled: true, params: { dropPct: 10 } } } }).some((c) => c.ruleKey === "orders_drop")).toBe(true);
    expect(evaluateRules({ ...base, today, series, config: { stale_data: { enabled: false, params: {} } } }).some((c) => c.ruleKey === "stale_data")).toBe(false);
  });
  it("reports stale or missing data honestly", () => {
    expect(evaluateRules({ ...base, today, series: [] })[0]).toMatchObject({ ruleKey: "stale_data", title: "No business data yet" });
  });
  it("stock alerts: fast seller takes precedence over plain low stock", () => {
    const out = evaluateRules({ ...base, today, series: [], products: [
      { id: "a", name: "Tea", inventory: 20, threshold: 5, unitsLast7: 21, unitsPrev7: 10 },
      { id: "b", name: "Mug", inventory: 3, threshold: 5, unitsLast7: 0, unitsPrev7: 0 },
    ] });
    expect(out.find((c) => c.ruleKey === "fast_seller_low_stock")?.urgency).toBe("critical");
    expect(out.find((c) => c.ruleKey === "low_inventory")?.title).toBe("Mug is low on stock");
  });
});

describe("opportunities", () => {
  const profile = { currency: "USD", average_order_value_minor: 40_00, avg_product_cost_minor: 20_00, avg_shipping_cost_minor: 6_00, payment_processing_pct: 3, return_rate_pct: 5, monthly_revenue_target_minor: null, marketing_channels: ["Meta Ads"] };
  it("are triggered by explicit data and never promise percentages", () => {
    const out = generateOpportunities({ today: "2026-12-20", profile, series: [], repeatShare: null, deadStock: [] });
    expect(out.map((o) => o.ruleKey).sort()).toEqual(["opp_email", "opp_margin"]);
    for (const o of out) expect(o.potentialImpact ?? "").not.toMatch(/will (generate|increase)/i);
  });
  it("ranks urgent, well-evidenced, low-effort first", () => {
    expect(rankScore({ urgency: "high", evidenceQuality: "strong", effort: "low" })).toBeGreaterThan(rankScore({ urgency: "medium", evidenceQuality: "limited", effort: "medium" }));
  });
});

describe("briefing", () => {
  it("compares yesterday with the same weekday last week and lists three actions", () => {
    const series = buildSeries({ currency: "USD", timeZone: "UTC", orders: [], metrics: [metric("2026-12-19", { revenue_minor: 150_00, orders: 10 }), metric("2026-12-12", { revenue_minor: 100_00, orders: 5 })] });
    const b = buildBriefing({ today: "2026-12-20", currency: "USD", series, tasks: [{ id: "t", title: "Call supplier", due_date: "2026-12-18" }],
      insights: [{ id: "i", kind: "alert", title: "Low stock", urgency: "high", recommended_action: "Reorder tea", principle: { code: "X-1", title: "P" } }] });
    expect(b.comparison.revenuePct).toBe(50);
    expect(b.headline).toMatch(/average order value decreased/);
    expect(b.actions).toEqual(["Reorder tea", "Finish overdue task: Call supplier"]);
    expect(b.principles).toEqual([{ code: "X-1", title: "P" }]);
  });
  it("says so when there is no data", () => {
    expect(buildBriefing({ today: "2026-12-20", currency: "USD", series: [], insights: [], tasks: [] }).headline).toMatch(/No data recorded/);
  });
});

describe("csv", () => {
  it("parses quotes, commas and CRLF", () => {
    expect(parseCsv('a,b\r\n"x, y","say ""hi"""\r\n')).toEqual([["a", "b"], ["x, y", 'say "hi"']]);
  });
  it("maps metrics with flexible headers and reports bad rows", () => {
    const { records, errors } = mapMetricsCsv("Date,Sales,Orders,Amount Spent\n2026-12-01,\"1,200.50\",12,300\n13/12/2026,10,1,1\n2026-12-02,abc,1,1\n03/04/2026,1,1,1", "USD");
    expect(records).toHaveLength(2);
    expect(records[0]).toMatchObject({ day: "2026-12-01", revenue_minor: 120050, orders: 12, ad_spend_minor: 30000 });
    expect(records[1]).toMatchObject({ day: "2026-12-13" });
    expect(errors.map((e) => e.row)).toEqual([4, 5]);
  });
  it("maps a Shopify-style order export without personal data", () => {
    const csv = "Name,Email,Created at,Currency,Subtotal,Shipping,Taxes,Total,Discount Amount,Refunded Amount,Fulfillment Status,Lineitem name,Lineitem quantity,Lineitem price,Lineitem sku,Billing Name\n" +
      "#1001,a@b.com,2026-12-01 10:00:00 +0500,USD,50.00,5.00,0,55.00,0,0,fulfilled,Tea,2,25.00,TEA-1,Ali\n#1001,,,,,,,,,,,Mug,1,0,MUG-1,\n#1002,c@d.com,2026-12-02 09:00:00 +0500,PKR,1,0,0,1,0,0,unfulfilled,Tea,1,1,TEA-1,Sara";
    const { orders, errors } = mapOrdersCsv(csv, "USD");
    expect(orders).toHaveLength(1);
    expect(orders[0]).toMatchObject({ external_id: "#1001", ordered_at: "2026-12-01T05:00:00.000Z", total_minor: 5500, fulfillment_status: "fulfilled" });
    expect(orders[0].lines).toHaveLength(2);
    expect(JSON.stringify(orders)).not.toMatch(/a@b\.com|Ali/);
    expect(errors[0].message).toMatch(/PKR/);
  });
});

import { TOOLS, getTool } from "@/lib/business/tools";
describe("calculator tools", () => {
  const run = (k: string, v: Record<string, number> = {}) => {
    const t = getTool(k)!;
    const d = Object.fromEntries(t.fields.map((f) => [f.key, f.default ?? 0]));
    return t.run({ ...d, ...v });
  };
  it("every tool runs on its defaults and shows a formula", () => {
    for (const t of TOOLS) expect(run(t.key).formula.length).toBeGreaterThan(10);
  });
  it("pricing for a target margin", () => {
    const out = run("pricing", { productCost: 10, shippingCost: 5, otherVariableCost: 0, paymentFeePct: 0, returnRatePct: 0, targetMarginPct: 50 });
    expect(out.outputs[0].value).toBe(30);
  });
  it("inventory reorder point", () => {
    const out = run("inventory", { dailyUnits: 10, leadTimeDays: 20, safetyDays: 5, coverDays: 30, onHand: 200 });
    expect(out.outputs.map((o) => o.value)).toEqual([250, 300, 20, "Yes"]);
  });
  it("target CAC never goes negative", () => {
    expect(run("target-cac", { targetProfit: 1000 }).outputs[1].value).toBe(0);
  });
});

import { templateStrategy, toEditor, parseEditor, filterPrinciples, strategyMarkdown } from "@/lib/intel/strategy";
describe("strategy editor", () => {
  it("round-trips through the editor format", () => {
    const base = templateStrategy("scaling", "ctx", "2027-01-15");
    const c = { ...base, objectives: ["Reach 500 orders"], stages: [{ name: "Test", duration: "2 weeks", tasks: ["Launch 3 creatives"] }], kpis: [{ metric: "ROAS", target: "≥ 2.5" }], testing_plan: [{ hypothesis: "UGC beats studio", metric: "CTR", duration: "7 days" }] };
    expect(parseEditor(toEditor(c), base)).toEqual(c);
  });
  it("drops principle codes that were not supplied", () => {
    const c = { ...templateStrategy("cro", "", ""), principles: [{ code: "META-SCALE-001", how_it_applies: "x" }, { code: "MADE-UP-9", how_it_applies: "y" }] };
    expect(filterPrinciples(c, new Set(["META-SCALE-001"])).principles.map((p) => p.code)).toEqual(["META-SCALE-001"]);
  });
  it("exports markdown with all sections", () => {
    const md = strategyMarkdown({ title: "Plan", strategy_type: "cro", generation: "template", content: templateStrategy("cro", "", "") }, "Shop");
    for (const h of ["Objectives", "Assumptions", "Implementation stages", "KPIs", "Risks", "Testing plan", "Review date"]) expect(md).toContain(`## ${h}`);
  });
});
