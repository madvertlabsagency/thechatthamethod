import { Badge, SectionTitle, Stat, Surface } from "@/components/ui/primitives";
import { IntelShell } from "@/components/intel/shell";
import { CsvImportForm, InventoryForm } from "@/components/intel/forms";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/lib/auth/session";
import { selectBusiness, userTimeZone } from "@/lib/intel/selection";
import { addDays, dayInZone } from "@/lib/intel/series";
import { formatMoney } from "@/lib/business/money";

export const metadata = { title: "Orders Intelligence" };

export default async function OrdersPage({ searchParams }: { searchParams: Promise<{ business?: string }> }) {
  const sp = await searchParams;
  const user = await requireUser("/app/orders");
  const supabase = await createClient();
  const { businesses, current } = await selectBusiness(supabase, sp.business);
  if (!current) return <IntelShell title="Orders Intelligence" businesses={businesses} current={null} />;
  const tz = await userTimeZone(supabase, user.id);
  const today = dayInZone(new Date(), tz);
  const since = addDays(today, -30);
  const ccy = current.currency;
  const [{ data: orders }, { data: lines }, { data: products }, { data: imports }] = await Promise.all([
    supabase.from("orders").select("id, order_number, ordered_at, source, currency, total_minor, refunded_minor, cancelled_at, fulfillment_status, financial_status").eq("business_id", current.id).gte("ordered_at", `${since}T00:00:00Z`).order("ordered_at", { ascending: false }).limit(5000),
    supabase.from("order_lines").select("product_id, sku, title, quantity, unit_price_minor, orders!inner(ordered_at, cancelled_at)").eq("business_id", current.id).gte("orders.ordered_at", `${since}T00:00:00Z`).limit(20000),
    supabase.from("products").select("id, name, sku, inventory_quantity, low_stock_threshold, is_active").eq("business_id", current.id).eq("is_active", true).order("name"),
    supabase.from("data_imports").select("id, kind, filename, rows_ok, rows_failed, created_at").eq("business_id", current.id).eq("kind", "orders").order("created_at", { ascending: false }).limit(3),
  ]);
  const live = (orders ?? []).filter((o) => !o.cancelled_at);
  const sameCcy = live.filter((o) => o.currency === ccy);
  const revenue = sameCcy.reduce((a, o) => a + o.total_minor, 0);
  const refunded = sameCcy.reduce((a, o) => a + (o.refunded_minor ?? 0), 0);
  const unfulfilled = live.filter((o) => !o.fulfillment_status || o.fulfillment_status === "unfulfilled").length;
  const otherCcy = live.length - sameCcy.length;

  const top = new Map<string, { title: string; units: number; revenue: number }>();
  for (const l of lines ?? []) {
    if ((l.orders as unknown as { cancelled_at: string | null }).cancelled_at) continue;
    const k = l.product_id ?? l.sku ?? l.title;
    const t = top.get(k) ?? { title: l.title, units: 0, revenue: 0 };
    t.units += l.quantity; t.revenue += l.quantity * l.unit_price_minor;
    top.set(k, t);
  }
  const topList = [...top.values()].sort((a, b) => b.units - a.units).slice(0, 8);
  const unitsByProduct = new Map<string, number>();
  for (const l of lines ?? []) if (l.product_id) unitsByProduct.set(l.product_id, (unitsByProduct.get(l.product_id) ?? 0) + l.quantity);

  return (
    <IntelShell title="Orders Intelligence" description="Orders from CSV imports (and Shopify once connected). Customer names, emails and addresses are never stored." businesses={businesses} current={current}>
      <p className="mb-3 text-xs text-fg-3">Last 30 days: {since} to {today} ({tz}). {live.length} orders, cancelled excluded.{otherCcy ? ` ${otherCcy} order(s) in another currency are left out of money totals.` : ""}</p>
      <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <Stat label="Orders" value={live.length} />
        <Stat label={`Revenue (${ccy})`} value={live.length ? formatMoney(revenue, ccy) : "—"} />
        <Stat label="AOV" value={sameCcy.length ? formatMoney(Math.round(revenue / sameCcy.length), ccy) : "—"} />
        <Stat label="Refunded" value={live.length ? formatMoney(refunded, ccy) : "—"} />
        <Stat label="Not yet fulfilled" value={unfulfilled} />
      </div>
      <div className="mb-6 grid gap-5 lg:grid-cols-2">
        <Surface className="p-5">
          <SectionTitle>Top products (units, 30 days)</SectionTitle>
          {topList.length ? (
            <table className="w-full text-sm"><caption className="sr-only">Top products by units sold</caption>
              <thead className="text-xs text-fg-3"><tr><th scope="col" className="py-1 text-left font-medium">Product</th><th scope="col" className="text-right font-medium">Units</th><th scope="col" className="text-right font-medium">Revenue</th></tr></thead>
              <tbody>{topList.map((t) => <tr key={t.title} className="border-t border-line"><td className="py-1.5" dir="auto">{t.title}</td><td className="text-right tabular-nums">{t.units}</td><td className="text-right tabular-nums">{formatMoney(t.revenue, ccy)}</td></tr>)}</tbody>
            </table>
          ) : <p className="text-sm text-fg-3">No order lines yet. Import an orders CSV with line items.</p>}
        </Surface>
        <Surface className="p-5">
          <SectionTitle>Inventory</SectionTitle>
          {(products ?? []).length ? (
            <ul className="space-y-3">
              {(products ?? []).map((p) => {
                const low = p.inventory_quantity != null && p.low_stock_threshold != null && p.inventory_quantity <= p.low_stock_threshold;
                const sold = unitsByProduct.get(p.id) ?? 0;
                const daysLeft = p.inventory_quantity != null && sold > 0 ? Math.floor(p.inventory_quantity / (sold / 30)) : null;
                return (
                  <li key={p.id} className="border-b border-line pb-3 last:border-0">
                    <div className="mb-2 flex flex-wrap items-center gap-2 text-sm"><span dir="auto">{p.name}</span>{low && <Badge tone="warning">Low stock</Badge>}{daysLeft != null && <span className="text-xs text-fg-3">about {daysLeft} days left at the last 30 days&apos; pace ({sold} sold)</span>}</div>
                    <InventoryForm productId={p.id} qty={p.inventory_quantity} threshold={p.low_stock_threshold} />
                  </li>
                );
              })}
            </ul>
          ) : <p className="text-sm text-fg-3">No products. Add products on the business page to track stock.</p>}
        </Surface>
      </div>
      <div className="grid gap-5 lg:grid-cols-[2fr_1fr]">
        <Surface className="p-5">
          <SectionTitle>Recent orders</SectionTitle>
          {live.length ? (
            <div className="overflow-x-auto"><table className="w-full text-sm"><caption className="sr-only">Recent orders</caption>
              <thead className="text-xs text-fg-3"><tr>{["Order", "Date", "Total", "Fulfilment", "Source"].map((h) => <th key={h} scope="col" className="py-1 text-left font-medium">{h}</th>)}</tr></thead>
              <tbody>{(orders ?? []).slice(0, 25).map((o) => <tr key={o.id} className="border-t border-line"><td className="py-1.5">{o.order_number ?? "—"}{o.cancelled_at && <Badge className="ml-2">cancelled</Badge>}</td><td className="tabular-nums">{dayInZone(o.ordered_at, tz)}</td><td className="tabular-nums">{formatMoney(o.total_minor, o.currency)}</td><td>{o.fulfillment_status ?? "unfulfilled"}</td><td className="text-fg-3">{o.source}</td></tr>)}</tbody>
            </table></div>
          ) : <p className="text-sm text-fg-3">No orders in the last 30 days.</p>}
        </Surface>
        <div className="space-y-5">
          <Surface className="p-5"><SectionTitle>Import orders CSV</SectionTitle><CsvImportForm businessId={current.id} kind="orders" /></Surface>
          {!!imports?.length && <Surface className="p-5"><SectionTitle>Recent imports</SectionTitle><ul className="space-y-1 text-xs text-fg-2">{imports.map((i) => <li key={i.id}>{i.filename ?? "file"}: {i.rows_ok} ok, {i.rows_failed} failed</li>)}</ul></Surface>}
        </div>
      </div>
    </IntelShell>
  );
}
