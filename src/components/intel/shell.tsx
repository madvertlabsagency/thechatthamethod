import Link from "next/link";
import { Building2 } from "lucide-react";
import { EmptyState, Notice, PageHeader } from "@/components/ui/primitives";
import { BusinessPicker } from "@/components/intel/business-picker";
import type { BizOption } from "@/lib/intel/selection";

/** Common header for business-scoped pages: title, business picker, demo label, empty state. */
export function IntelShell({ title, description, businesses, current, children, width = "max-w-6xl" }: {
  title: string; description?: string; businesses: BizOption[]; current: BizOption | null; children?: React.ReactNode; width?: string;
}) {
  return (
    <div className={`mx-auto ${width} px-4 py-8 md:px-8`}>
      <PageHeader eyebrow="Business" title={title} description={description} actions={current && businesses.length > 1 ? <BusinessPicker businesses={businesses} current={current.id} /> : current ? <span className="text-sm text-fg-2">{current.brand_name}</span> : undefined} />
      {!current ? (
        <EmptyState icon={<Building2 className="size-6" />} title="Add a business first" action={<Link href="/app/businesses" className="text-cyan-300 hover:underline">My Businesses</Link>}>This page works on one of your businesses.</EmptyState>
      ) : (
        <>
          {current.is_demo && <Notice tone="warning" className="mb-5" title="Fictional demo data">This business and its numbers are fictional, for demonstration only.</Notice>}
          {children}
        </>
      )}
    </div>
  );
}

export function Delta({ pct }: { pct: number | null }) {
  if (pct === null) return <span className="text-fg-3">no comparison</span>;
  const up = pct > 0;
  return <span className={up ? "text-success" : pct < 0 ? "text-critical" : "text-fg-2"}>{up ? "+" : ""}{pct.toFixed(1)}% vs prior period</span>;
}
