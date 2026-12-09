import Link from "next/link";
import { Building2, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge, EmptyState, PageHeader, Surface } from "@/components/ui/primitives";
import { createClient } from "@/lib/supabase/server";
import { formatMoney } from "@/lib/business/money";
import { missingKeyFields, type BusinessRow } from "@/lib/business/schema";
import { formatDate } from "@/lib/utils";

export const metadata = { title: "My Businesses" };

export default async function BusinessesPage() {
  const supabase = await createClient();
  const { data } = await supabase.from("businesses").select("*").is("archived_at", null).order("created_at");
  const rows = (data ?? []) as BusinessRow[];
  return (
    <div className="mx-auto max-w-5xl px-4 py-8 md:px-8 md:py-10">
      <PageHeader
        eyebrow="Business"
        title="My Businesses"
        description="Har business ki apni isolated memory, history aur recommendations hain. Mentor conversation mein business attach karein taake jawab aap ke numbers par mabni ho."
        actions={<Button asChild><Link href="/app/businesses/new"><Plus /> Add business</Link></Button>}
      />
      {!rows.length ? (
        <EmptyState icon={<Building2 />} title="Abhi koi business profile nahi" action={<Button asChild><Link href="/app/businesses/new"><Plus /> Add your first business</Link></Button>}>
          Profile mein unit economics add karein (AOV, product cost, shipping) taake mentor deterministic calculations se jawab de sake.
        </EmptyState>
      ) : (
        <ul className="grid gap-3 md:grid-cols-2">
          {rows.map((b) => {
            const missing = missingKeyFields(b);
            return (
              <li key={b.id}>
                <Link href={`/app/businesses/${b.id}`} className="block rounded-xl transition-colors focus-visible:outline-indigo">
                  <Surface className="h-full p-5 transition-colors hover:border-line-strong hover:bg-surface">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="font-medium">{b.brand_name}</p>
                        <p className="mt-0.5 text-sm text-fg-2">{[b.industry, b.business_model].filter(Boolean).join(" · ") || "No industry set"}</p>
                      </div>
                      {b.is_demo && <Badge tone="warning">Fictional demo data</Badge>}
                    </div>
                    <dl className="mt-4 grid grid-cols-3 gap-3 text-xs">
                      <div><dt className="text-fg-3">AOV</dt><dd className="mt-0.5 tabular-nums">{formatMoney(b.average_order_value_minor, b.currency)}</dd></div>
                      <div><dt className="text-fg-3">Budget / mo</dt><dd className="mt-0.5 tabular-nums">{formatMoney(b.monthly_marketing_budget_minor, b.currency)}</dd></div>
                      <div><dt className="text-fg-3">Stage</dt><dd className="mt-0.5 capitalize">{b.business_stage?.replace("_", " ") ?? "—"}</dd></div>
                    </dl>
                    <p className="mt-4 text-xs text-fg-3">
                      {missing.length ? `${missing.length} key fields missing` : "Profile complete"} · Updated {formatDate(b.updated_at)}
                    </p>
                  </Surface>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
