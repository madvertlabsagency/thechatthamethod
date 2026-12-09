import { notFound } from "next/navigation";
import { BusinessForm } from "@/components/app/business-form";
import { PageHeader } from "@/components/ui/primitives";
import { createClient } from "@/lib/supabase/server";
import { fromMinor } from "@/lib/business/money";
import { updateBusiness } from "../../actions";

export default async function EditBusinessPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const { data: b } = await supabase.from("businesses").select("*").eq("id", id).maybeSingle();
  if (!b) notFound();
  const money = (v: number | null) => (v === null ? "" : String(fromMinor(v, b.currency)));
  const defaults: Record<string, string> = {
    brand_name: b.brand_name, website: b.website ?? "", industry: b.industry ?? "", product_category: b.product_category ?? "",
    country: b.country ?? "", target_markets: (b.target_markets ?? []).join(", "), business_model: b.business_model ?? "",
    business_stage: b.business_stage ?? "", products_summary: b.products_summary ?? "", target_audience: b.target_audience ?? "",
    objectives: b.objectives ?? "", currency: b.currency, monthly_revenue_target: money(b.monthly_revenue_target_minor),
    monthly_marketing_budget: money(b.monthly_marketing_budget_minor), average_order_value: money(b.average_order_value_minor),
    avg_product_cost: money(b.avg_product_cost_minor), avg_shipping_cost: money(b.avg_shipping_cost_minor),
    payment_processing_pct: b.payment_processing_pct?.toString() ?? "", return_rate_pct: b.return_rate_pct?.toString() ?? "",
    refund_rate_pct: b.refund_rate_pct?.toString() ?? "", inventory_notes: b.inventory_notes ?? "", team_summary: b.team_summary ?? "",
    current_problems: b.current_problems ?? "", competitors: (b.competitors ?? []).join(", "), marketing_channels: (b.marketing_channels ?? []).join(", "),
  };
  return (
    <div className="mx-auto max-w-3xl px-4 py-8 md:px-8 md:py-10">
      <PageHeader eyebrow="Business" title={`Edit ${b.brand_name}`} />
      <BusinessForm action={updateBusiness.bind(null, id)} defaults={defaults} submitLabel="Save changes" />
    </div>
  );
}
