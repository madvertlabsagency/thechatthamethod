import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { formatMoney } from "@/lib/business/money";
import { sanitizeUntrusted } from "./context";

/** Compact business profile for the model. Uses the caller's RLS client (authorisation). */
export async function businessContextText(supabase: SupabaseClient, businessId: string) {
  const { data: b } = await supabase.from("businesses").select("*").eq("id", businessId).maybeSingle();
  if (!b) return null;
  const c = b.currency as string;
  const lines = [
    `Brand: ${b.brand_name}${b.is_demo ? " (FICTIONAL DEMO DATA)" : ""}`,
    b.industry && `Industry: ${b.industry}`,
    b.product_category && `Product category: ${b.product_category}`,
    b.business_model && `Business model: ${b.business_model}`,
    b.business_stage && `Stage: ${b.business_stage}`,
    b.country && `Country: ${b.country}`,
    b.target_markets?.length && `Target markets: ${b.target_markets.join(", ")}`,
    b.target_audience && `Target audience: ${b.target_audience}`,
    b.objectives && `Objectives: ${b.objectives}`,
    `Currency: ${c}`,
    b.monthly_revenue_target_minor != null && `Monthly revenue target: ${formatMoney(b.monthly_revenue_target_minor, c)}`,
    b.monthly_marketing_budget_minor != null && `Monthly marketing budget: ${formatMoney(b.monthly_marketing_budget_minor, c)}`,
    b.average_order_value_minor != null && `Average order value: ${formatMoney(b.average_order_value_minor, c)}`,
    b.avg_product_cost_minor != null && `Average product cost per order: ${formatMoney(b.avg_product_cost_minor, c)}`,
    b.avg_shipping_cost_minor != null && `Average shipping cost per order: ${formatMoney(b.avg_shipping_cost_minor, c)}`,
    b.payment_processing_pct != null && `Payment processing: ${b.payment_processing_pct}%`,
    b.return_rate_pct != null && `Return rate: ${b.return_rate_pct}%`,
    b.refund_rate_pct != null && `Refund rate: ${b.refund_rate_pct}%`,
    b.marketing_channels?.length && `Active channels: ${b.marketing_channels.join(", ")}`,
    b.current_problems && `Current problems: ${b.current_problems}`,
    b.inventory_notes && `Inventory: ${b.inventory_notes}`,
    b.competitors?.length && `Competitors: ${b.competitors.join(", ")}`,
    "Note: figures are user-entered profile values, not verified store data. No live integrations are connected.",
  ].filter(Boolean);
  return sanitizeUntrusted(lines.join("\n"), 3000);
}
