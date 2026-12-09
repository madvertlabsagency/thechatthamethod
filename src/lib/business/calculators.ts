/**
 * Deterministic financial formulas. The AI mentor calls these as tools instead of
 * doing arithmetic itself. All money values are in the SAME currency (caller's job
 * to ensure; tools validate the currency code).
 */
export type UnitEconomicsInput = {
  price: number;               // selling price per order (after discounts)
  productCost: number;         // COGS per order
  shippingCost?: number;       // fulfilment + shipping per order
  paymentFeePct?: number;      // % of price
  paymentFeeFixed?: number;    // fixed fee per order
  otherVariableCost?: number;  // packaging etc.
  returnRatePct?: number;      // % of orders returned/refunded (revenue lost, costs mostly sunk)
  taxPct?: number;             // sales tax/VAT included in price that you remit
};

export function contributionMargin(i: UnitEconomicsInput) {
  if (!(i.price > 0)) throw new Error("price must be greater than 0");
  const tax = i.price * ((i.taxPct ?? 0) / (100 + (i.taxPct ?? 0)));
  const netRevenue = (i.price - tax) * (1 - (i.returnRatePct ?? 0) / 100);
  const fees = i.price * ((i.paymentFeePct ?? 0) / 100) + (i.paymentFeeFixed ?? 0);
  const variableCosts = i.productCost + (i.shippingCost ?? 0) + fees + (i.otherVariableCost ?? 0);
  const margin = netRevenue - variableCosts;
  return {
    netRevenuePerOrder: round(netRevenue),
    variableCostsPerOrder: round(variableCosts),
    contributionMarginPerOrder: round(margin),
    contributionMarginPct: round((margin / (i.price - tax)) * 100),
    formula: "CM = (price − tax) × (1 − return rate) − (product + shipping + payment fees + other variable costs)",
  };
}

export function breakEvenRoas(i: UnitEconomicsInput) {
  const cm = contributionMargin(i);
  if (cm.contributionMarginPerOrder <= 0) {
    return { ...cm, breakEvenRoas: null, maxCpa: 0, note: "Contribution margin is zero or negative: no ROAS level is profitable at these costs." };
  }
  return {
    ...cm,
    breakEvenRoas: round(i.price / cm.contributionMarginPerOrder),
    maxCpa: cm.contributionMarginPerOrder,
    formula: `${cm.formula}; break-even ROAS = price ÷ CM; max CPA = CM`,
    note: "At break-even ROAS ad spend consumes the whole contribution margin: profit before fixed costs is zero.",
  };
}

function round(n: number, d = 2) {
  return Math.round(n * 10 ** d) / 10 ** d;
}
