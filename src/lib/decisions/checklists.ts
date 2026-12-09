/**
 * Decision Lab readiness checklists. These are general business-logic checks written
 * by the platform team, NOT mentor teachings; the UI labels them as such. Relevant
 * mentor principles are retrieved separately and cited.
 */
export type Answer = "yes" | "no" | "unknown";
export type Criterion = {
  id: string;
  question: string;
  /** A "no" here makes the decision high-risk on its own. */
  critical?: boolean;
  /** Can be settled with a small test rather than existing data. */
  testable?: boolean;
  riskIfNo: string;
  test?: string;
};

const MARGIN: Criterion = { id: "margin_known", question: "Do you know your contribution margin per order after product, shipping, fees and returns?", critical: true, riskIfNo: "Without a known margin you cannot tell whether more sales make or lose money." };
const CASH: Criterion = { id: "cash_buffer", question: "Can you cover the extra cost for at least 30 days if results are slower than expected?", critical: true, riskIfNo: "A cash shortfall could force you to stop mid-way and lose the money already spent." };
const TRACKING: Criterion = { id: "tracking", question: "Is your tracking (orders, ad attribution, refunds) reliable enough to judge the result?", riskIfNo: "You may not be able to tell whether the change worked.", testable: true, test: "Reconcile one week of platform-reported sales with actual orders before deciding." };
const EXIT: Criterion = { id: "stop_rule", question: "Have you written down the result that would make you stop or reverse this decision?", riskIfNo: "Without a stop rule, losses tend to run longer than planned." };

export const DECISION_TYPES: Record<string, { label: string; criteria: Criterion[] }> = {
  increase_ad_budget: { label: "Increase advertising budget", criteria: [
    MARGIN,
    { id: "above_break_even", question: "Is your current ROAS clearly above break-even (at least 20% headroom) for the last 7–14 days?", critical: true, riskIfNo: "Scaling below break-even scales losses." },
    { id: "cac_stable", question: "Has your acquisition cost been stable or improving over the last two weeks?", riskIfNo: "Rising CAC usually gets worse with more spend.", testable: true, test: "Raise budget by 20–30% for 3–4 days and compare CAC to the previous period." },
    { id: "audience_capacity", question: "Is the audience large enough to absorb more spend without frequency rising sharply?", riskIfNo: "A small audience saturates quickly, pushing up costs.", testable: true, test: "Watch frequency and CPM daily during a limited budget increase." },
    { id: "creative_depth", question: "Do you have at least 3 proven or ready creatives to rotate?", riskIfNo: "Creative fatigue will raise costs as spend increases." },
    { id: "inventory", question: "Can inventory and fulfilment handle the extra orders for the next 30 days?", critical: true, riskIfNo: "Stock-outs and slow delivery waste ad spend and hurt reviews." },
    CASH, TRACKING, EXIT,
  ] },
  launch_product: { label: "Launch a new product", criteria: [
    MARGIN,
    { id: "demand_signal", question: "Do you have evidence of demand (searches, competitor sales, pre-orders, tests)?", critical: true, riskIfNo: "Launching without a demand signal is a guess.", testable: true, test: "Run a small paid test or pre-order page before buying full inventory." },
    { id: "supplier_quality", question: "Have you checked samples and a supplier's reliability?", riskIfNo: "Quality problems cause refunds and bad reviews." },
    { id: "differentiation", question: "Can you explain in one sentence why customers should buy yours instead of alternatives?", riskIfNo: "Without differentiation you compete only on price." },
    { id: "content_ready", question: "Are product photos, video and page copy ready?", riskIfNo: "Weak creative makes a good product look like a failed test." },
    CASH, TRACKING, EXIT,
  ] },
  new_market: { label: "Enter a new market", criteria: [
    MARGIN,
    { id: "landed_cost", question: "Do you know shipping time, duties and landed cost for this market?", critical: true, riskIfNo: "Hidden logistics costs can erase the margin." },
    { id: "payments", question: "Are local payment methods and currency supported?", riskIfNo: "Checkout friction lowers conversion sharply." },
    { id: "compliance", question: "Have you checked product compliance and labelling rules there?", critical: true, riskIfNo: "Non-compliant products can be seized or banned." },
    { id: "market_demand", question: "Is there evidence of demand in this specific market?", riskIfNo: "Demand rarely transfers one-to-one between markets.", testable: true, test: "Run a geo-limited ad test with a small budget." },
    CASH, EXIT,
  ] },
  change_pricing: { label: "Change product pricing", criteria: [
    MARGIN,
    { id: "price_reason", question: "Is the change based on data (margin, competitor pricing, conversion) rather than a feeling?", riskIfNo: "Unfounded price changes confuse customers and data." },
    { id: "elasticity_test", question: "Have you tested the new price on a portion of traffic or a variant?", riskIfNo: "You will not know whether revenue rose or fell because of price.", testable: true, test: "A/B test the price or test on one channel for 1–2 weeks." },
    { id: "break_even_recalc", question: "Have you recalculated break-even ROAS and maximum CPA at the new price?", critical: true, riskIfNo: "Ad targets based on the old price will be wrong." },
    TRACKING, EXIT,
  ] },
  switch_supplier: { label: "Switch suppliers", criteria: [
    { id: "samples", question: "Have you approved samples from the new supplier?", critical: true, riskIfNo: "Quality may differ from what customers expect." },
    { id: "overlap_stock", question: "Will you keep enough stock from the old supplier during the switch?", critical: true, riskIfNo: "A gap in supply can stop sales." },
    { id: "total_cost", question: "Have you compared total landed cost, not only unit price?", riskIfNo: "Cheaper units can cost more after shipping, duties and defects." },
    { id: "lead_time", question: "Do you know and trust the new lead times?", riskIfNo: "Late deliveries cause stock-outs." },
    EXIT,
  ] },
  hire: { label: "Hire a team member", criteria: [
    { id: "role_defined", question: "Is the role defined with clear outcomes and how you will measure them?", critical: true, riskIfNo: "Unclear roles lead to wasted salary and frustration." },
    { id: "cost_covered", question: "Can the business afford the salary for at least 3 months from current profit?", critical: true, riskIfNo: "Hiring on hope can strain cash flow." },
    { id: "process_documented", question: "Is the work documented well enough to hand over?", riskIfNo: "Without documented processes, onboarding takes much longer." },
    { id: "trial_task", question: "Will you use a paid trial task before committing?", riskIfNo: "Interviews alone rarely predict performance.", testable: true, test: "Give 2–3 candidates the same paid trial task." },
  ] },
  campaign_structure: { label: "Change campaign structure", criteria: [
    { id: "reason_data", question: "Is the change driven by a specific problem seen in the data?", critical: true, riskIfNo: "Restructuring without a diagnosis resets learning for no gain." },
    { id: "learning_reset", question: "Can you accept a temporary performance dip while the new structure learns?", riskIfNo: "You may misjudge the change during the learning phase." },
    { id: "keep_control", question: "Will you keep the current structure running as a control while testing?", riskIfNo: "Without a control you cannot compare.", testable: true, test: "Run the new structure alongside the old one at a smaller budget." },
    TRACKING, EXIT,
  ] },
  launch_offer: { label: "Launch an offer", criteria: [
    MARGIN,
    { id: "offer_margin", question: "Have you calculated margin after the discount or bonus?", critical: true, riskIfNo: "Offers can turn profitable orders into losses." },
    { id: "offer_end", question: "Does the offer have a clear end date and terms?", riskIfNo: "Open-ended discounts train customers to wait for sales." },
    { id: "stock_offer", question: "Can stock handle a spike in orders?", riskIfNo: "Overselling damages trust." },
    TRACKING,
  ] },
  store_redesign: { label: "Redesign the store", criteria: [
    { id: "problem_found", question: "Do you know which step of the funnel is underperforming?", critical: true, riskIfNo: "A redesign may change the wrong thing." },
    { id: "baseline", question: "Have you recorded current conversion rate and AOV as a baseline?", riskIfNo: "You will not know whether the redesign helped." },
    { id: "staged", question: "Can you roll changes out in stages or test them?", riskIfNo: "A full relaunch makes it hard to find what broke.", testable: true, test: "Change one page or section first and compare for 2 weeks." },
    TRACKING,
  ] },
  increase_inventory: { label: "Increase inventory", criteria: [
    MARGIN,
    { id: "sell_through", question: "Is current stock selling through at a predictable rate?", critical: true, riskIfNo: "Unpredictable sales risk dead stock." },
    { id: "cash_inventory", question: "Will the purchase leave enough cash for marketing and operations?", critical: true, riskIfNo: "Cash tied up in stock can starve growth." },
    { id: "storage", question: "Do you have storage and handling capacity?", riskIfNo: "Extra stock may cost more to store than expected." },
    EXIT,
  ] },
  start_business: { label: "Start a new business", criteria: [
    { id: "problem_customer", question: "Can you name the customer and the problem you solve for them?", critical: true, riskIfNo: "Unclear customers make every later step harder." },
    { id: "unit_econ_plan", question: "Have you estimated price, product cost and shipping to see if margins can work?", critical: true, riskIfNo: "Some products can never be profitable with paid ads." },
    { id: "runway", question: "Do you have a budget you can afford to lose while learning?", critical: true, riskIfNo: "Using money you cannot afford to lose leads to rushed decisions." },
    { id: "validation", question: "Have you validated demand with a small test?", riskIfNo: "Most first ideas need adjustment.", testable: true, test: "Test demand with a landing page or small ad budget before buying inventory." },
  ] },
  email_strategy: { label: "Change email marketing strategy", criteria: [
    { id: "baseline_email", question: "Do you know current email revenue share, open and click rates?", riskIfNo: "No baseline means no way to judge the change." },
    { id: "deliverability", question: "Is your sending domain authenticated (SPF, DKIM, DMARC)?", critical: true, riskIfNo: "Poor deliverability sends emails to spam." },
    { id: "flows_first", question: "Are core automated flows (welcome, abandoned cart, post-purchase) in place?", riskIfNo: "Flows usually matter more than one-off campaigns." },
    { id: "test_segment", question: "Will you test the new approach on a segment first?", riskIfNo: "Changing everything at once risks unsubscribes.", testable: true, test: "Send the new approach to 20% of the list and compare." },
  ] },
  new_category: { label: "Enter a new product category", criteria: [
    MARGIN,
    { id: "audience_overlap", question: "Does the new category serve your existing customers?", riskIfNo: "A new audience means starting customer acquisition from zero." },
    { id: "expertise", question: "Do you understand quality standards and regulations in the category?", critical: true, riskIfNo: "Category mistakes can cause returns or legal issues." },
    { id: "category_demand", question: "Is there evidence of demand?", riskIfNo: "Assumed demand is the most common failure.", testable: true, test: "Pre-sell or run a small test before stocking." },
    CASH, EXIT,
  ] },
};

export const READINESS_LABEL = {
  ready: "Ready for execution",
  proceed_cautiously: "Proceed cautiously",
  needs_information: "Requires more information",
  needs_validation: "Requires validation",
  high_risk: "High risk",
  not_recommended: "Not recommended under current assumptions",
} as const;
export type Readiness = keyof typeof READINESS_LABEL;

export type Assessment = {
  readiness: Readiness;
  rule: string;
  counts: { yes: number; no: number; unknown: number; total: number };
  criticalNo: string[];
  criticalUnknown: string[];
  missingInformation: string[];
  risks: string[];
  positives: string[];
  recommendedTests: string[];
};

/**
 * Transparent, rule-based readiness. No percentages: the result is explained by the
 * rule that fired and the exact answers behind it.
 */
export function assessDecision(type: string, answers: Record<string, Answer | undefined>): Assessment {
  const def = DECISION_TYPES[type];
  if (!def) throw new Error(`Unknown decision type: ${type}`);
  const a = (c: Criterion): Answer => answers[c.id] ?? "unknown";
  const by = (v: Answer) => def.criteria.filter((c) => a(c) === v);
  const criticalNo = by("no").filter((c) => c.critical);
  const criticalUnknown = by("unknown").filter((c) => c.critical);
  const testableOpen = def.criteria.filter((c) => c.testable && a(c) !== "yes");
  const nonCriticalNo = by("no").filter((c) => !c.critical);
  const unknownNonTestable = by("unknown").filter((c) => !c.critical && !c.testable);

  let readiness: Readiness;
  let rule: string;
  if (criticalNo.length >= 2) { readiness = "not_recommended"; rule = "Two or more critical checks answered No."; }
  else if (criticalNo.length === 1) { readiness = "high_risk"; rule = "One critical check answered No."; }
  else if (criticalUnknown.length > 0) { readiness = "needs_information"; rule = "At least one critical check is still unknown."; }
  else if (testableOpen.length > 0) { readiness = "needs_validation"; rule = "Critical checks pass, but some assumptions should be validated with a small test."; }
  else if (nonCriticalNo.length > 0 || unknownNonTestable.length > 0) { readiness = "proceed_cautiously"; rule = "Critical checks pass; some non-critical checks are No or unknown."; }
  else { readiness = "ready"; rule = "Every check answered Yes."; }

  return {
    readiness,
    rule,
    counts: { yes: by("yes").length, no: by("no").length, unknown: by("unknown").length, total: def.criteria.length },
    criticalNo: criticalNo.map((c) => c.question),
    criticalUnknown: criticalUnknown.map((c) => c.question),
    missingInformation: by("unknown").map((c) => c.question),
    risks: by("no").map((c) => c.riskIfNo),
    positives: by("yes").map((c) => c.question),
    recommendedTests: testableOpen.map((c) => c.test!).filter(Boolean),
  };
}

export type PastDecision = {
  id: string; title: string; decision_type: string; created_at: string;
  answers: Record<string, Answer>; outcome_rating: string | null; lessons: string | null;
};

/**
 * Mistake Vault: warnings grounded ONLY in the user's own recorded decisions with
 * recorded poor outcomes. Never infers a mistake without a record.
 */
export function recurringMistakes(type: string, answers: Record<string, Answer | undefined>, past: PastDecision[]) {
  const def = DECISION_TYPES[type];
  const bad = past.filter((p) => p.outcome_rating === "worse" || p.outcome_rating === "mixed");
  const warnings: { decisionId: string; title: string; date: string; message: string }[] = [];
  for (const p of bad) {
    const pdef = DECISION_TYPES[p.decision_type];
    const repeated = (def?.criteria ?? []).filter((c) => {
      const before = p.answers?.[c.id];
      const now = answers[c.id] ?? "unknown";
      return pdef?.criteria.some((x) => x.id === c.id) && (before === "no" || before === "unknown") && (now === "no" || now === "unknown");
    });
    if (repeated.length) {
      warnings.push({ decisionId: p.id, title: p.title, date: p.created_at, message: `In "${p.title}" (outcome: ${p.outcome_rating}) this was also unresolved: ${repeated.map((c) => c.question).join(" ")}` });
    } else if (p.decision_type === type) {
      warnings.push({ decisionId: p.id, title: p.title, date: p.created_at, message: `A similar decision, "${p.title}", had a ${p.outcome_rating} outcome.${p.lessons ? ` Your lesson then: ${p.lessons}` : ""}` });
    }
  }
  return warnings;
}
