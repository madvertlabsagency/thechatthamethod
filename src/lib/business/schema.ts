import { z } from "zod";
import { toMinor } from "./money";

const optText = (max = 2000) => z.string().trim().max(max).optional().transform((v) => (v ? v : null));
const list = z.string().optional().transform((v) => (v ? v.split(",").map((s) => s.trim()).filter(Boolean).slice(0, 30) : []));
const optNum = z.string().optional().transform((v, ctx) => {
  if (!v || !v.trim()) return null;
  const n = Number(v.replace(/,/g, ""));
  if (!Number.isFinite(n) || n < 0) {
    ctx.addIssue({ code: "custom", message: "Must be a non-negative number" });
    return z.NEVER;
  }
  return n;
});
const optPct = optNum.refine((v) => v === null || v <= 100, "Must be between 0 and 100");

export const STAGES = ["idea", "pre_launch", "launched", "growing", "scaling", "mature"] as const;

export const businessFormSchema = z
  .object({
    brand_name: z.string().trim().min(1, "Brand name is required").max(120),
    website: z.string().trim().max(300).optional().transform((v) => (v ? v : null)).refine((v) => !v || /^https?:\/\/[^\s]+$/i.test(v), "Website must start with http:// or https://"),
    industry: optText(120),
    product_category: optText(120),
    country: optText(80),
    target_markets: list,
    business_model: optText(120),
    business_stage: z.enum(STAGES).optional().or(z.literal("").transform(() => undefined)),
    products_summary: optText(),
    target_audience: optText(),
    objectives: optText(),
    currency: z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/, "3-letter currency code, e.g. USD or PKR"),
    monthly_revenue_target: optNum,
    monthly_marketing_budget: optNum,
    average_order_value: optNum,
    avg_product_cost: optNum,
    avg_shipping_cost: optNum,
    payment_processing_pct: optPct,
    return_rate_pct: optPct,
    refund_rate_pct: optPct,
    inventory_notes: optText(),
    team_summary: optText(),
    current_problems: optText(),
    competitors: list,
    marketing_channels: list,
  })
  .transform((v) => ({
    brand_name: v.brand_name,
    website: v.website,
    industry: v.industry,
    product_category: v.product_category,
    country: v.country,
    target_markets: v.target_markets,
    business_model: v.business_model,
    business_stage: v.business_stage ?? null,
    products_summary: v.products_summary,
    target_audience: v.target_audience,
    objectives: v.objectives,
    currency: v.currency,
    monthly_revenue_target_minor: toMinor(v.monthly_revenue_target, v.currency),
    monthly_marketing_budget_minor: toMinor(v.monthly_marketing_budget, v.currency),
    average_order_value_minor: toMinor(v.average_order_value, v.currency),
    avg_product_cost_minor: toMinor(v.avg_product_cost, v.currency),
    avg_shipping_cost_minor: toMinor(v.avg_shipping_cost, v.currency),
    payment_processing_pct: v.payment_processing_pct,
    return_rate_pct: v.return_rate_pct,
    refund_rate_pct: v.refund_rate_pct,
    inventory_notes: v.inventory_notes,
    team_summary: v.team_summary,
    current_problems: v.current_problems,
    competitors: v.competitors,
    marketing_channels: v.marketing_channels,
  }));

export type BusinessRow = z.output<typeof businessFormSchema> & { id: string; is_demo: boolean; organization_id: string; updated_at: string; created_at: string };

/** Which profile fields the mentor needs for financial reasoning but are missing. */
export function missingKeyFields(b: Partial<BusinessRow>) {
  const checks: [keyof BusinessRow, string][] = [
    ["average_order_value_minor", "Average order value"],
    ["avg_product_cost_minor", "Product cost per order"],
    ["avg_shipping_cost_minor", "Shipping cost per order"],
    ["payment_processing_pct", "Payment processing %"],
    ["monthly_marketing_budget_minor", "Monthly marketing budget"],
    ["return_rate_pct", "Return rate"],
    ["target_audience", "Target audience"],
  ];
  return checks.filter(([k]) => b[k] === null || b[k] === undefined || b[k] === "").map(([, label]) => label);
}
