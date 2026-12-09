/**
 * Opportunity Center generators. Deterministic: each opportunity is triggered by explicit data
 * and shows that data as evidence. Impact is described qualitatively unless it follows directly
 * from the business's own numbers with stated assumptions. Nothing here promises a result.
 */
import { breakEvenRoas } from "@/lib/business/calculators";
import { formatMoney, fromMinor } from "@/lib/business/money";
import type { Candidate } from "./rules";
import { addDays, pctChange, round, totals, type Day } from "./series";

export type Profile = {
  currency: string;
  average_order_value_minor: number | null;
  avg_product_cost_minor: number | null;
  avg_shipping_cost_minor: number | null;
  payment_processing_pct: number | null;
  return_rate_pct: number | null;
  monthly_revenue_target_minor: number | null;
  marketing_channels: string[];
};

export type OppInput = {
  today: string;
  profile: Profile;
  series: Day[];
  repeatShare: { repeat: number; known: number } | null; // orders where the source stated repeat status
  deadStock: { id: string; name: string; inventory: number }[];
};

export function generateOpportunities(input: OppInput): Candidate[] {
  const { profile: p, series } = input;
  const cur = p.currency;
  const m = (v: number | null) => formatMoney(v, cur);
  const end = addDays(input.today, -1);
  const out: Candidate[] = [];
  const t30 = totals(series, addDays(end, -29), end);
  const month = end.slice(0, 7);

  // Profitability: thin contribution margin from the user's own unit economics.
  if (p.average_order_value_minor && p.avg_product_cost_minor !== null) {
    const r = breakEvenRoas({
      price: fromMinor(p.average_order_value_minor, cur)!,
      productCost: fromMinor(p.avg_product_cost_minor, cur)!,
      shippingCost: fromMinor(p.avg_shipping_cost_minor, cur) ?? 0,
      paymentFeePct: Number(p.payment_processing_pct ?? 0),
      returnRatePct: Number(p.return_rate_pct ?? 0),
    });
    if (r.contributionMarginPct < 30) {
      out.push({
        kind: "opportunity", ruleKey: "opp_margin", category: "Profitability", title: "Improve contribution margin before scaling",
        whatHappened: `Your profile implies a contribution margin of ${r.contributionMarginPct}% per order${r.breakEvenRoas ? ` and a break-even ROAS of ${r.breakEvenRoas}` : ""}.`,
        occurredOn: input.today,
        evidence: [
          { label: "Contribution margin per order", value: `${r.contributionMarginPerOrder} ${cur} (${r.contributionMarginPct}%)`, source: "Business profile" },
          { label: "Break-even ROAS", value: r.breakEvenRoas ? String(r.breakEvenRoas) : "not profitable at any ROAS", source: "Calculated" },
        ],
        why: "A thin margin leaves little room for acquisition costs, so each scaling step carries more risk.",
        action: "Review price, product cost, shipping and bundles; recompute break-even ROAS after each change.",
        urgency: r.contributionMarginPct < 15 ? "high" : "medium", effort: "medium",
        potentialImpact: "Every point of margin gained lowers the ROAS you need to break even.",
        evidenceQuality: "moderate", suggestedExperiment: "Test a price increase or a bundle on one product for 2 weeks and compare conversion and margin per visitor.",
        successMetrics: ["Contribution margin %", "Break-even ROAS", "Conversion rate"],
        fingerprint: `opp_margin:${month}`, principleQuery: "contribution margin pricing",
      });
    }
  }

  // Email: no email channel listed.
  if (!p.marketing_channels.some((c) => /email|klaviyo|newsletter/i.test(c))) {
    out.push({
      kind: "opportunity", ruleKey: "opp_email", category: "Email marketing", title: "Set up core email flows",
      whatHappened: "Email is not listed among your active marketing channels.", occurredOn: input.today,
      evidence: [{ label: "Active channels", value: p.marketing_channels.join(", ") || "none listed", source: "Business profile" }],
      why: "Automated flows (welcome, abandoned cart, post-purchase) reach people who already showed interest, at low cost per message.",
      action: "Start with an abandoned-cart flow and a welcome flow.", urgency: "low", effort: "medium",
      potentialImpact: "Qualitative: recovers some visitors who would otherwise leave without buying.", evidenceQuality: "limited",
      suggestedExperiment: "Launch an abandoned-cart flow and measure recovered orders over 30 days.",
      successMetrics: ["Recovered orders", "Flow revenue", "Unsubscribe rate"], fingerprint: `opp_email:${month}`, principleQuery: "email marketing retention flows",
    });
  }

  // Conversion: low conversion with enough traffic.
  if (t30.conversionPct !== null && (t30.sessions ?? 0) >= 1000 && t30.conversionPct < 1.5) {
    out.push({
      kind: "opportunity", ruleKey: "opp_cro", category: "Conversion rate optimization", title: "Work on store conversion rate",
      whatHappened: `Conversion was ${t30.conversionPct}% across ${t30.sessions} sessions in the last 30 days.`, occurredOn: end,
      evidence: [{ label: "Conversion rate", value: `${t30.conversionPct}%`, period: `${addDays(end, -29)} to ${end}` }, { label: "Sessions", value: String(t30.sessions) }],
      why: "With traffic already paid for, a better product page or checkout raises sales without more ad spend.",
      action: "Run the CRO audit checklist on your best-selling product page.", urgency: "medium", effort: "medium",
      potentialImpact: t30.orders ? `If conversion rose from ${t30.conversionPct}% to ${round(t30.conversionPct + 0.5)}% at the same traffic, orders would be about ${Math.round(((t30.conversionPct + 0.5) / 100) * (t30.sessions ?? 0))} instead of ${t30.orders} (assumes unchanged traffic and AOV).` : undefined,
      evidenceQuality: "moderate", suggestedExperiment: "A/B test one product-page change (offer, images or reviews) for 2 weeks.",
      successMetrics: ["Conversion rate", "Add-to-cart rate"], fingerprint: `opp_cro:${month}`, principleQuery: "conversion rate product page",
    });
  }

  // Creative/acquisition: ROAS trend falling with steady spend.
  const r1 = totals(series, addDays(end, -6), end), r0 = totals(series, addDays(end, -20), addDays(end, -7));
  if (r1.roas !== null && r0.roas !== null && (r1.adSpend ?? 0) > 0) {
    const ch = pctChange(r1.roas, r0.roas);
    if (ch !== null && ch <= -20) {
      out.push({
        kind: "opportunity", ruleKey: "opp_creative", category: "Creative strategy", title: "Refresh ad creatives",
        whatHappened: `ROAS fell from ${r0.roas} to ${r1.roas} while ads kept running.`, occurredOn: end,
        evidence: [{ label: "ROAS last 7 days", value: String(r1.roas) }, { label: "ROAS prior 14 days", value: String(r0.roas) }, { label: "Ad spend last 7 days", value: m(r1.adSpend) }],
        why: "Falling returns at steady spend often mean audiences have seen the same ads too many times.",
        action: "Prepare 3 new creative angles and test them against the current best ad.", urgency: "medium", effort: "medium",
        potentialImpact: "Qualitative: may restore efficiency if fatigue is the cause.", evidenceQuality: "moderate",
        suggestedExperiment: "Creative test: 3 new concepts at equal budget for 5–7 days.", successMetrics: ["ROAS", "CTR", "Frequency"],
        fingerprint: `opp_creative:${end}`, principleQuery: "creative testing fatigue",
      });
    }
  }

  // Revenue target pace.
  if (p.monthly_revenue_target_minor) {
    const monthStart = `${month}-01`;
    const mtd = totals(series, monthStart, end);
    const dayOfMonth = Number(end.slice(8, 10));
    const daysInMonth = new Date(Date.UTC(Number(end.slice(0, 4)), Number(end.slice(5, 7)), 0)).getUTCDate();
    if (mtd.revenue !== null && mtd.daysWithData >= Math.min(7, dayOfMonth)) {
      const pace = Math.round((mtd.revenue / dayOfMonth) * daysInMonth);
      if (pace < p.monthly_revenue_target_minor * 0.9) {
        out.push({
          kind: "opportunity", ruleKey: "opp_target", category: "Customer acquisition", title: "Revenue is behind this month's target",
          whatHappened: `At the current pace the month ends near ${m(pace)} against a target of ${m(p.monthly_revenue_target_minor)}.`, occurredOn: end,
          evidence: [{ label: "Revenue month to date", value: m(mtd.revenue), period: `${monthStart} to ${end}` }, { label: "Projected (linear pace)", value: m(pace) }, { label: "Target", value: m(p.monthly_revenue_target_minor) }],
          why: "Knowing the gap early leaves time to act with promotions, email or controlled spend increases.",
          action: "Pick one lever (email campaign, bundle offer or tested budget increase) and check break-even ROAS first.",
          urgency: "medium", effort: "medium", potentialImpact: `Gap to target: ${m(p.monthly_revenue_target_minor - pace)} (linear projection, assumes current daily pace).`,
          evidenceQuality: mtd.daysWithData >= 14 ? "strong" : "moderate", successMetrics: ["Revenue vs target", "Profit after ads"],
          fingerprint: `opp_target:${month}`, principleQuery: "scaling revenue growth",
        });
      }
    }
  }

  // Retention: low repeat share where the source states it.
  if (input.repeatShare && input.repeatShare.known >= 50) {
    const share = round((input.repeatShare.repeat / input.repeatShare.known) * 100);
    if (share < 20) {
      out.push({
        kind: "opportunity", ruleKey: "opp_retention", category: "Retention", title: "Grow repeat purchases",
        whatHappened: `${share}% of orders with known customer status came from returning customers.`, occurredOn: end,
        evidence: [{ label: "Repeat-customer orders", value: `${input.repeatShare.repeat} of ${input.repeatShare.known}` }],
        why: "Selling again to existing customers avoids paying acquisition cost twice.",
        action: "Add a post-purchase flow and a replenishment or cross-sell offer.", urgency: "low", effort: "medium",
        potentialImpact: "Qualitative: raises lifetime value per acquired customer.", evidenceQuality: "moderate",
        successMetrics: ["Repeat purchase rate", "Customer lifetime value"], fingerprint: `opp_retention:${month}`, principleQuery: "retention repeat customers",
      });
    }
  }

  for (const d of input.deadStock) {
    out.push({
      kind: "opportunity", ruleKey: "opp_dead_stock", category: "Inventory management", title: `Clear slow stock: ${d.name}`,
      whatHappened: `${d.inventory} units in stock and no sales recorded in the last 30 days.`, occurredOn: end,
      evidence: [{ label: "In stock", value: String(d.inventory) }, { label: "Units sold (30 days)", value: "0" }],
      why: "Unsold stock ties up cash that could fund products that are selling.",
      action: "Bundle it with a best-seller, discount it, or stop reordering.", urgency: "low", effort: "low",
      potentialImpact: "Qualitative: frees cash.", evidenceQuality: "strong", successMetrics: ["Units sold", "Cash recovered"],
      fingerprint: `opp_dead_stock:${d.id}:${month}`, principleQuery: "inventory bundle",
    });
  }
  return out;
}

const U = { critical: 4, high: 3, medium: 2, low: 1 } as const;
const Q = { strong: 3, moderate: 2, limited: 1 } as const;
const E = { low: 0, medium: 1, high: 2 } as const;

/** Ranking: urgency and evidence quality up, effort down. Transparent and stable. */
export function rankScore(c: Pick<Candidate, "urgency" | "evidenceQuality" | "effort">) {
  return U[c.urgency] * 3 + Q[c.evidenceQuality ?? "limited"] * 2 - E[c.effort ?? "medium"];
}
