import Link from "next/link";
import { notFound } from "next/navigation";
import { MessagesSquare, Pencil, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge, Notice, PageHeader, SectionTitle, Surface } from "@/components/ui/primitives";
import { createClient } from "@/lib/supabase/server";
import { formatMoney } from "@/lib/business/money";
import { breakEvenRoas } from "@/lib/business/calculators";
import { fromMinor } from "@/lib/business/money";
import { missingKeyFields, type BusinessRow } from "@/lib/business/schema";
import { formatDateTime } from "@/lib/utils";
import { deleteBusiness } from "../actions";

export default async function BusinessPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const { data } = await supabase.from("businesses").select("*").eq("id", id).maybeSingle();
  if (!data) notFound();
  const b = data as BusinessRow;
  const { data: convs } = await supabase.from("conversations").select("id, title, last_message_at").eq("business_id", id).order("last_message_at", { ascending: false, nullsFirst: false }).limit(8);
  const missing = missingKeyFields(b);
  const c = b.currency;

  let be: ReturnType<typeof breakEvenRoas> | null = null;
  if (b.average_order_value_minor && b.avg_product_cost_minor !== null) {
    be = breakEvenRoas({
      price: fromMinor(b.average_order_value_minor, c)!,
      productCost: fromMinor(b.avg_product_cost_minor, c)!,
      shippingCost: fromMinor(b.avg_shipping_cost_minor, c) ?? 0,
      paymentFeePct: b.payment_processing_pct ?? 0,
      returnRatePct: b.return_rate_pct ?? 0,
    });
  }
  const row = (label: string, value: React.ReactNode) => (
    <div className="flex justify-between gap-4 border-b border-line py-2.5 text-sm last:border-0">
      <dt className="text-fg-2">{label}</dt>
      <dd className="text-right tabular-nums">{value ?? "—"}</dd>
    </div>
  );
  return (
    <div className="mx-auto max-w-5xl px-4 py-8 md:px-8 md:py-10">
      <PageHeader
        eyebrow="Business profile"
        title={b.brand_name}
        description={<span className="flex flex-wrap items-center gap-2">{[b.industry, b.business_model, b.country].filter(Boolean).join(" · ")}{b.is_demo && <Badge tone="warning">Fictional demo data</Badge>}</span>}
        actions={
          <>
            <Button asChild><Link href={`/app/mentor?business=${b.id}`}><MessagesSquare /> Discuss this business</Link></Button>
            <Button asChild variant="secondary"><Link href={`/app/businesses/${b.id}/edit`}><Pencil /> Edit</Link></Button>
          </>
        }
      />
      {missing.length > 0 && (
        <Notice tone="warning" title="Missing information" className="mb-6">
          Mentor in fields ke baghair financial reasoning nahi kar sakta aur poochega: {missing.join(", ")}.
        </Notice>
      )}
      <div className="grid gap-5 lg:grid-cols-[1.3fr_1fr]">
        <Surface className="p-5">
          <SectionTitle>Unit economics ({c})</SectionTitle>
          <dl>
            {row("Average order value", formatMoney(b.average_order_value_minor, c))}
            {row("Product cost per order", formatMoney(b.avg_product_cost_minor, c))}
            {row("Shipping cost per order", formatMoney(b.avg_shipping_cost_minor, c))}
            {row("Payment processing", b.payment_processing_pct != null ? `${b.payment_processing_pct}%` : "—")}
            {row("Return rate", b.return_rate_pct != null ? `${b.return_rate_pct}%` : "—")}
            {row("Refund rate", b.refund_rate_pct != null ? `${b.refund_rate_pct}%` : "—")}
            {row("Monthly marketing budget", formatMoney(b.monthly_marketing_budget_minor, c))}
            {row("Monthly revenue target", formatMoney(b.monthly_revenue_target_minor, c))}
          </dl>
          <p className="mt-3 text-xs text-fg-3">Source: user-entered profile values{b.is_demo ? " (fictional demo)" : ""}. Not verified store data.</p>
        </Surface>
        <Surface className="p-5">
          <SectionTitle>Break-even ROAS</SectionTitle>
          {be ? (
            be.breakEvenRoas === null ? (
              <p className="text-sm text-critical">{be.note}</p>
            ) : (
              <>
                <p className="text-3xl font-semibold tabular-nums">{be.breakEvenRoas}x</p>
                <p className="mt-1 text-sm text-fg-2">Max CPA {formatMoney(Math.round(be.maxCpa * 100), c)} · Contribution margin {be.contributionMarginPct}%</p>
                <p className="mt-4 text-xs leading-relaxed text-fg-3">
                  Deterministic formula: {be.formula}. Uses profile averages only; excludes fixed costs and taxes not entered here.
                </p>
              </>
            )
          ) : (
            <p className="text-sm text-fg-2">AOV aur product cost add karein taake break-even ROAS calculate ho sake.</p>
          )}
        </Surface>
      </div>
      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        <Surface className="p-5">
          <SectionTitle>Context</SectionTitle>
          <dl className="space-y-3 text-sm">
            {[
              ["Products", b.products_summary], ["Target audience", b.target_audience], ["Objectives", b.objectives],
              ["Current problems", b.current_problems], ["Inventory", b.inventory_notes], ["Team", b.team_summary],
              ["Channels", b.marketing_channels?.join(", ")], ["Competitors", b.competitors?.join(", ")], ["Target markets", b.target_markets?.join(", ")],
            ].map(([k, v]) => (
              <div key={k as string}><dt className="text-xs text-fg-3">{k}</dt><dd className="mt-0.5 whitespace-pre-wrap text-fg-2">{v || "—"}</dd></div>
            ))}
          </dl>
        </Surface>
        <Surface className="p-5">
          <SectionTitle>Conversations about this business</SectionTitle>
          {convs?.length ? (
            <ul className="space-y-1">
              {convs.map((cv) => (
                <li key={cv.id}>
                  <Link href={`/app/mentor/${cv.id}`} className="flex justify-between gap-3 rounded-md px-2 py-2 text-sm hover:bg-white/[0.03]">
                    <span className="truncate">{cv.title}</span>
                    <span className="shrink-0 text-xs text-fg-3">{formatDateTime(cv.last_message_at)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-fg-2">Is business par abhi koi conversation nahi.</p>
          )}
          <div className="mt-6 border-t border-line pt-4">
            <form action={deleteBusiness.bind(null, b.id)}>
              <Button type="submit" variant="danger" size="sm"><Trash2 /> Delete business and its data</Button>
            </form>
            <p className="mt-2 text-xs text-fg-3">Permanently deletes this profile, goals and products. Conversations stay but are detached.</p>
          </div>
        </Surface>
      </div>
    </div>
  );
}
