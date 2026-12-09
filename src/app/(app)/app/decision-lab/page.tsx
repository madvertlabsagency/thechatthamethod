import Link from "next/link";
import { FlaskConical, Plus } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { EmptyState, PageHeader, Surface } from "@/components/ui/primitives";
import { ReadinessBadge } from "@/components/decisions/readiness";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/lib/auth/session";
import { DECISION_TYPES } from "@/lib/decisions/checklists";
import { formatDate } from "@/lib/utils";

export const metadata = { title: "Decision Lab" };

export default async function DecisionLabPage() {
  await requireUser();
  const supabase = await createClient();
  const { data } = await supabase.from("decisions").select("id, title, decision_type, readiness, status, created_at, businesses(brand_name)").order("created_at", { ascending: false }).limit(50);
  return (
    <div className="mx-auto max-w-5xl px-4 py-8 md:px-8">
      <PageHeader eyebrow="Ask before you act" title="Decision Lab" description="Check an important decision against a transparent readiness checklist, your business data and approved principles before you spend money."
        actions={<Link href="/app/decision-lab/new" className={buttonVariants()}><Plus className="size-4" /> New decision</Link>} />
      {!data?.length ? (
        <EmptyState icon={<FlaskConical />} title="No decisions yet" action={<Link href="/app/decision-lab/new" className={buttonVariants({ variant: "secondary" })}>Review a decision</Link>}>
          Start with something you are about to do: raising a budget, launching a product, changing a price.
        </EmptyState>
      ) : (
        <ul className="space-y-3">
          {data.map((d) => (
            <li key={d.id}>
              <Link href={`/app/decision-lab/${d.id}`} className="block rounded-xl border border-line bg-surface/60 p-4 transition-colors hover:border-line-strong">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-medium">{d.title}</p><ReadinessBadge r={d.readiness} />
                </div>
                <p className="mt-1 text-xs text-fg-3">{DECISION_TYPES[d.decision_type]?.label} · {(d.businesses as unknown as { brand_name: string } | null)?.brand_name ?? "No business"} · {formatDate(d.created_at)} · {d.status}</p>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
