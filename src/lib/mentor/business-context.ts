import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { formatMoney } from "@/lib/business/money";
import { sanitizeUntrusted } from "./context";
import { addDays, totals } from "@/lib/intel/series";
import { loadSeries } from "@/lib/intel/engine";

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
    "Note: profile figures are user-entered values, not verified store data.",
  ].filter(Boolean);

  // Business memory: recorded performance, open alerts, experiments and strategies for THIS business only.
  const memory: string[] = [];
  try {
    const { series, today } = await loadSeries(supabase, businessId);
    const end = addDays(today, -1);
    const t = totals(series, addDays(end, -29), end);
    if (t.daysWithData) {
      const sources = [...new Set(series.map((d) => d.source.split("+")[0]))].join(", ");
      memory.push(`Recorded performance ${addDays(end, -29)} to ${end} (${t.daysWithData} days with data; sources: ${sources}): revenue ${formatMoney(t.revenue, c)}, orders ${t.orders ?? "n/a"}, AOV ${formatMoney(t.aov, c)}, ad spend ${formatMoney(t.adSpend, c)}, ROAS ${t.roas ?? "n/a"}, refund rate ${t.refundRatePct ?? "n/a"}%.`);
    } else memory.push("No daily performance data recorded yet.");
  } catch {
    memory.push("Performance data could not be loaded (for example mixed currencies).");
  }
  const [{ data: alerts }, { data: exps }, { data: strategies }] = await Promise.all([
    supabase.from("insights").select("title, urgency").eq("business_id", businessId).eq("kind", "alert").eq("status", "open").limit(5),
    supabase.from("experiments").select("title, status, outcome, learnings").eq("business_id", businessId).order("updated_at", { ascending: false }).limit(5),
    supabase.from("strategies").select("title, status").eq("business_id", businessId).neq("status", "archived").limit(3),
  ]);
  if (alerts?.length) memory.push(`Open monitoring alerts: ${alerts.map((a) => `${a.title} (${a.urgency})`).join("; ")}`);
  if (exps?.length) memory.push(`Experiments: ${exps.map((e) => `${e.title} [${e.status}${e.outcome ? `, ${e.outcome}` : ""}]${e.learnings ? ` learned: ${e.learnings}` : ""}`).join("; ")}`);
  if (strategies?.length) memory.push(`Strategies: ${strategies.map((x) => `${x.title} (${x.status})`).join("; ")}`);
  return sanitizeUntrusted([...lines, ...memory].join("\n"), 4500);
}
