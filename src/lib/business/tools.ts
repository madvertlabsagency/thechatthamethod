/**
 * eCommerce intelligence tools: deterministic formulas with their inputs, outputs and
 * formula text. Used by the calculators page, saved scenarios and the AI mentor's tools.
 * All money inputs are in the single currency given; nothing converts currencies.
 */
import { breakEvenRoas, contributionMargin } from "./calculators";

export type Field = { key: string; label: string; kind: "money" | "pct" | "number" | "int"; default?: number; optional?: boolean; hint?: string };
export type Output = { label: string; value: number | string | null; kind?: "money" | "pct" | "number" | "text" };
export type ToolResult = { outputs: Output[]; formula: string; notes?: string[] };
export type ToolDef = { key: string; title: string; description: string; fields: Field[]; run: (v: Record<string, number>) => ToolResult };

const r2 = (n: number) => Math.round(n * 100) / 100;
const pos = (v: number, name: string) => { if (!(v > 0)) throw new Error(`${name} must be greater than 0`); return v; };

const UE_FIELDS: Field[] = [
  { key: "price", label: "Selling price per order", kind: "money", default: 40 },
  { key: "productCost", label: "Product cost per order", kind: "money", default: 12 },
  { key: "shippingCost", label: "Shipping & fulfilment per order", kind: "money", default: 5, optional: true },
  { key: "paymentFeePct", label: "Payment fee %", kind: "pct", default: 3, optional: true },
  { key: "paymentFeeFixed", label: "Fixed fee per order", kind: "money", default: 0, optional: true },
  { key: "otherVariableCost", label: "Packaging / other per order", kind: "money", default: 0, optional: true },
  { key: "returnRatePct", label: "Return/refund rate %", kind: "pct", default: 5, optional: true },
  { key: "taxPct", label: "Tax included in price %", kind: "pct", default: 0, optional: true },
];

export const TOOLS: ToolDef[] = [
  {
    key: "break-even-roas", title: "Break-even ROAS", description: "The ROAS at which ad spend uses up the whole contribution margin.", fields: UE_FIELDS,
    run: (v) => {
      const r = breakEvenRoas(v as never);
      return { outputs: [
        { label: "Contribution margin / order", value: r.contributionMarginPerOrder, kind: "money" },
        { label: "Contribution margin %", value: r.contributionMarginPct, kind: "pct" },
        { label: "Break-even ROAS", value: r.breakEvenRoas, kind: "number" },
        { label: "Max CPA (break-even)", value: r.maxCpa, kind: "money" },
      ], formula: r.formula, notes: [r.note] };
    },
  },
  {
    key: "contribution-margin", title: "Contribution margin", description: "What each order leaves after variable costs, before ads and fixed costs.", fields: UE_FIELDS,
    run: (v) => {
      const r = contributionMargin(v as never);
      return { outputs: [
        { label: "Net revenue / order", value: r.netRevenuePerOrder, kind: "money" },
        { label: "Variable costs / order", value: r.variableCostsPerOrder, kind: "money" },
        { label: "Contribution margin / order", value: r.contributionMarginPerOrder, kind: "money" },
        { label: "Contribution margin %", value: r.contributionMarginPct, kind: "pct" },
      ], formula: r.formula };
    },
  },
  {
    key: "target-cac", title: "Target CAC", description: "Highest acquisition cost that still leaves your target profit per order.",
    fields: [...UE_FIELDS, { key: "targetProfit", label: "Target profit per order", kind: "money", default: 5 }],
    run: (v) => {
      const cm = contributionMargin(v as never).contributionMarginPerOrder;
      const target = cm - (v.targetProfit ?? 0);
      return { outputs: [
        { label: "Contribution margin / order", value: cm, kind: "money" },
        { label: "Target CAC", value: target > 0 ? r2(target) : 0, kind: "money" },
        { label: "Target ROAS", value: target > 0 ? r2(v.price / target) : null, kind: "number" },
      ], formula: "Target CAC = contribution margin − target profit; target ROAS = price ÷ target CAC",
      notes: target <= 0 ? ["Your target profit is larger than the contribution margin: no acquisition cost works."] : [] };
    },
  },
  {
    key: "pricing", title: "Product pricing", description: "Price needed for a target contribution margin %.",
    fields: [
      { key: "productCost", label: "Product cost", kind: "money", default: 12 }, { key: "shippingCost", label: "Shipping & fulfilment", kind: "money", default: 5 },
      { key: "otherVariableCost", label: "Other variable cost", kind: "money", default: 0, optional: true }, { key: "paymentFeePct", label: "Payment fee %", kind: "pct", default: 3 },
      { key: "returnRatePct", label: "Return rate %", kind: "pct", default: 5 }, { key: "targetMarginPct", label: "Target contribution margin %", kind: "pct", default: 40 },
    ],
    run: (v) => {
      const costs = v.productCost + (v.shippingCost ?? 0) + (v.otherVariableCost ?? 0);
      const keep = (1 - (v.returnRatePct ?? 0) / 100) - (v.paymentFeePct ?? 0) / 100 - v.targetMarginPct / 100;
      if (keep <= 0) return { outputs: [{ label: "Required price", value: "Not reachable", kind: "text" }], formula: "price = costs ÷ (1 − return rate − fee % − target margin %)", notes: ["Return rate, fees and target margin add up to 100% or more."] };
      const price = costs / keep;
      return { outputs: [
        { label: "Required price", value: r2(price), kind: "money" },
        { label: "Contribution margin / order", value: r2(price * v.targetMarginPct / 100), kind: "money" },
        { label: "Break-even ROAS at this price", value: r2(100 / v.targetMarginPct), kind: "number" },
      ], formula: "price = variable costs ÷ (1 − return rate − payment fee % − target margin %)" };
    },
  },
  {
    key: "profitability", title: "Profitability simulator", description: "Monthly profit from orders, unit economics, ad spend and fixed costs.",
    fields: [...UE_FIELDS, { key: "orders", label: "Orders per month", kind: "int", default: 300 }, { key: "adSpend", label: "Ad spend per month", kind: "money", default: 4000 }, { key: "fixedCosts", label: "Fixed costs per month", kind: "money", default: 1500 }],
    run: (v) => {
      const cm = contributionMargin(v as never).contributionMarginPerOrder;
      const contribution = cm * v.orders;
      const profit = contribution - v.adSpend - v.fixedCosts;
      return { outputs: [
        { label: "Revenue", value: r2(v.price * v.orders), kind: "money" },
        { label: "Total contribution", value: r2(contribution), kind: "money" },
        { label: "Net profit", value: r2(profit), kind: "money" },
        { label: "CAC (ad spend ÷ orders)", value: v.orders ? r2(v.adSpend / v.orders) : null, kind: "money" },
        { label: "Orders to break even", value: cm > 0 ? Math.ceil((v.adSpend + v.fixedCosts) / cm) : "never", kind: "number" },
      ], formula: "profit = CM × orders − ad spend − fixed costs" };
    },
  },
  {
    key: "ad-budget", title: "Advertising budget simulator", description: "What a budget buys at a given CPA, and what it leaves.",
    fields: [...UE_FIELDS, { key: "budget", label: "Ad budget", kind: "money", default: 3000 }, { key: "cpa", label: "Expected CPA", kind: "money", default: 15 }],
    run: (v) => {
      pos(v.cpa, "CPA");
      const cm = contributionMargin(v as never).contributionMarginPerOrder;
      const orders = Math.floor(v.budget / v.cpa);
      return { outputs: [
        { label: "Orders", value: orders, kind: "number" },
        { label: "Revenue", value: r2(orders * v.price), kind: "money" },
        { label: "ROAS", value: r2((orders * v.price) / v.budget), kind: "number" },
        { label: "Profit after ads", value: r2(orders * cm - v.budget), kind: "money" },
      ], formula: "orders = budget ÷ CPA; profit = orders × CM − budget",
      notes: ["CPA usually rises as budget grows; test increases gradually and re-measure."] };
    },
  },
  {
    key: "aov", title: "Average order value simulator", description: "Effect of a higher AOV on margin and break-even ROAS.",
    fields: [...UE_FIELDS, { key: "newPrice", label: "New AOV", kind: "money", default: 48 }, { key: "newProductCost", label: "Product cost at new AOV", kind: "money", default: 15 }],
    run: (v) => {
      const a = breakEvenRoas(v as never), b = breakEvenRoas({ ...(v as Record<string, number>), price: v.newPrice, productCost: v.newProductCost } as never);
      return { outputs: [
        { label: "CM / order now", value: a.contributionMarginPerOrder, kind: "money" }, { label: "CM / order at new AOV", value: b.contributionMarginPerOrder, kind: "money" },
        { label: "Break-even ROAS now", value: a.breakEvenRoas, kind: "number" }, { label: "Break-even ROAS at new AOV", value: b.breakEvenRoas, kind: "number" },
      ], formula: "Same contribution margin formula at both AOVs" };
    },
  },
  {
    key: "bundle", title: "Bundle profitability", description: "Compare selling two products separately vs as a discounted bundle.",
    fields: [
      { key: "priceA", label: "Product A price", kind: "money", default: 25 }, { key: "costA", label: "Product A cost", kind: "money", default: 8 },
      { key: "priceB", label: "Product B price", kind: "money", default: 20 }, { key: "costB", label: "Product B cost", kind: "money", default: 6 },
      { key: "discountPct", label: "Bundle discount %", kind: "pct", default: 15 }, { key: "shippingCost", label: "Shipping per order", kind: "money", default: 5 },
      { key: "paymentFeePct", label: "Payment fee %", kind: "pct", default: 3 },
    ],
    run: (v) => {
      const bundlePrice = (v.priceA + v.priceB) * (1 - v.discountPct / 100);
      const fee = (p: number) => p * v.paymentFeePct / 100;
      const single = v.priceA - v.costA - v.shippingCost - fee(v.priceA);
      const bundle = bundlePrice - v.costA - v.costB - v.shippingCost - fee(bundlePrice);
      return { outputs: [
        { label: "Bundle price", value: r2(bundlePrice), kind: "money" },
        { label: "CM: product A alone", value: r2(single), kind: "money" },
        { label: "CM: bundle", value: r2(bundle), kind: "money" },
        { label: "Bundle CM %", value: r2((bundle / bundlePrice) * 100), kind: "pct" },
      ], formula: "bundle CM = bundle price − both product costs − one shipping − payment fee",
      notes: ["A bundle ships once, which is often where its extra margin comes from."] };
    },
  },
  {
    key: "inventory", title: "Inventory planning", description: "Reorder point and order quantity from sales pace and lead time.",
    fields: [
      { key: "dailyUnits", label: "Average units sold per day", kind: "number", default: 12 }, { key: "leadTimeDays", label: "Supplier lead time (days)", kind: "int", default: 20 },
      { key: "safetyDays", label: "Safety stock (days)", kind: "int", default: 7 }, { key: "coverDays", label: "Days each order should cover", kind: "int", default: 45 },
      { key: "onHand", label: "Units on hand", kind: "int", default: 300 },
    ],
    run: (v) => {
      const reorderPoint = Math.ceil(v.dailyUnits * (v.leadTimeDays + v.safetyDays));
      const qty = Math.ceil(v.dailyUnits * v.coverDays);
      return { outputs: [
        { label: "Reorder point (units)", value: reorderPoint, kind: "number" },
        { label: "Suggested order quantity", value: qty, kind: "number" },
        { label: "Days of cover on hand", value: v.dailyUnits > 0 ? r2(v.onHand / v.dailyUnits) : null, kind: "number" },
        { label: "Reorder now?", value: v.onHand <= reorderPoint ? "Yes" : "Not yet", kind: "text" },
      ], formula: "reorder point = daily units × (lead time + safety days); quantity = daily units × cover days" };
    },
  },
  {
    key: "ltv", title: "Customer lifetime value", description: "Contribution earned from a customer over their purchases.",
    fields: [{ key: "aov", label: "Average order value", kind: "money", default: 40 }, { key: "marginPct", label: "Contribution margin %", kind: "pct", default: 35 }, { key: "ordersPerYear", label: "Orders per customer per year", kind: "number", default: 1.6 }, { key: "years", label: "Customer lifespan (years)", kind: "number", default: 2 }],
    run: (v) => {
      const ltv = v.aov * (v.marginPct / 100) * v.ordersPerYear * v.years;
      return { outputs: [{ label: "Lifetime contribution", value: r2(ltv), kind: "money" }, { label: "Lifetime revenue", value: r2(v.aov * v.ordersPerYear * v.years), kind: "money" }],
        formula: "LTV = AOV × margin % × orders per year × years", notes: ["Use repeat-rate data from your own orders; guesses here make the result a guess."] };
    },
  },
  {
    key: "cac-payback", title: "CAC payback", description: "How many orders or months until a customer repays their acquisition cost.",
    fields: [{ key: "cac", label: "CAC", kind: "money", default: 25 }, { key: "aov", label: "Average order value", kind: "money", default: 40 }, { key: "marginPct", label: "Contribution margin %", kind: "pct", default: 35 }, { key: "ordersPerYear", label: "Orders per customer per year", kind: "number", default: 1.6 }],
    run: (v) => {
      const perOrder = v.aov * v.marginPct / 100;
      pos(perOrder, "Contribution per order");
      const orders = v.cac / perOrder;
      return { outputs: [{ label: "Contribution per order", value: r2(perOrder), kind: "money" }, { label: "Orders to repay CAC", value: r2(orders), kind: "number" }, { label: "Months to repay", value: v.ordersPerYear > 0 ? r2((Math.max(orders - 1, 0) / v.ordersPerYear) * 12) : null, kind: "number" }],
        formula: "orders to payback = CAC ÷ (AOV × margin %); months counts orders after the first at the yearly order rate" };
    },
  },
  {
    key: "cash-flow", title: "Cash-flow projection", description: "Six-month cash balance from revenue growth, margin, ad spend and fixed costs.",
    fields: [{ key: "startCash", label: "Starting cash", kind: "money", default: 5000 }, { key: "revenue", label: "Revenue this month", kind: "money", default: 12000 }, { key: "growthPct", label: "Monthly revenue growth %", kind: "pct", default: 5 }, { key: "marginPct", label: "Contribution margin %", kind: "pct", default: 35 }, { key: "adSpendPct", label: "Ad spend as % of revenue", kind: "pct", default: 20 }, { key: "fixedCosts", label: "Fixed costs per month", kind: "money", default: 1500 }, { key: "inventoryPrepayPct", label: "Inventory paid one month ahead (% of next month revenue)", kind: "pct", default: 0, optional: true }],
    run: (v) => {
      let cash = v.startCash, rev = v.revenue;
      const outs: Output[] = [];
      let lowest = cash;
      for (let mth = 1; mth <= 6; mth++) {
        const next = rev * (1 + v.growthPct / 100);
        cash += rev * v.marginPct / 100 - rev * v.adSpendPct / 100 - v.fixedCosts - next * (v.inventoryPrepayPct ?? 0) / 100;
        lowest = Math.min(lowest, cash);
        outs.push({ label: `Month ${mth} closing cash`, value: r2(cash), kind: "money" });
        rev = next;
      }
      return { outputs: [...outs, { label: "Lowest balance", value: r2(lowest), kind: "money" }], formula: "cash += revenue × margin % − revenue × ad % − fixed − next month inventory prepayment",
        notes: lowest < 0 ? ["Cash goes negative: growth needs funding or slower spend."] : [] };
    },
  },
  {
    key: "audience-scaling", title: "Audience scaling worksheet", description: "How far a budget can go before frequency climbs.",
    fields: [{ key: "audienceSize", label: "Audience size", kind: "int", default: 2_000_000 }, { key: "dailyBudget", label: "Daily budget", kind: "money", default: 200 }, { key: "cpm", label: "CPM", kind: "money", default: 8 }, { key: "days", label: "Days", kind: "int", default: 7 }, { key: "maxFrequency", label: "Max comfortable frequency", kind: "number", default: 3 }],
    run: (v) => {
      pos(v.cpm, "CPM"); pos(v.audienceSize, "Audience size");
      const impressions = (v.dailyBudget * v.days / v.cpm) * 1000;
      const freqIfFull = impressions / v.audienceSize;
      const maxDaily = (v.maxFrequency * v.audienceSize * v.cpm / 1000) / v.days;
      return { outputs: [
        { label: "Impressions", value: Math.round(impressions), kind: "number" },
        { label: "Frequency if the whole audience is reached", value: r2(freqIfFull), kind: "number" },
        { label: "Daily budget at max frequency", value: r2(maxDaily), kind: "money" },
      ], formula: "impressions = budget ÷ CPM × 1000; frequency = impressions ÷ audience",
      notes: ["Platforms rarely reach the whole audience, so real frequency is usually higher than this lower bound."] };
    },
  },
];

export const CHECKLISTS: Record<string, { title: string; description: string; items: string[] }> = {
  "product-validation": { title: "Product validation checklist", description: "Evidence to collect before ordering inventory.", items: [
    "There is visible demand (search volume, competitor sales, marketplace reviews).",
    "Contribution margin is at least 30% at a realistic price.",
    "Shipping cost and time to the target market are known.",
    "A sample has been checked for quality.",
    "You can explain in one sentence why customers would choose yours.",
    "At least three ad creative angles are ready.",
    "A small paid test or pre-order page was run before a large order.",
    "Returns and warranty handling are planned.",
  ] },
  "cro-audit": { title: "CRO audit checklist", description: "Common conversion blockers on a product page and checkout.", items: [
    "The headline states the main benefit above the fold on mobile.",
    "Product images show scale, use and detail.",
    "Price, shipping cost and delivery time are visible before checkout.",
    "Reviews or other proof are shown near the add-to-cart button.",
    "The page loads in under 3 seconds on mobile data.",
    "Checkout works without forced account creation.",
    "Local payment options (e.g. COD where relevant) are offered.",
    "Return policy is linked and clear.",
    "Add-to-cart button is visible without scrolling on mobile.",
  ] },
  "offer-evaluation": { title: "Offer evaluation framework", description: "Check an offer before spending on it.", items: [
    "The offer solves a problem the customer already knows they have.",
    "The perceived value is clearly higher than the price.",
    "Any discount still leaves a positive contribution margin.",
    "There is a genuine reason for urgency (no fake countdowns).",
    "The guarantee is something you can honour at scale.",
    "The offer is easy to explain in an ad in under 5 seconds.",
  ] },
};

export function getTool(key: string) {
  return TOOLS.find((t) => t.key === key) ?? null;
}
