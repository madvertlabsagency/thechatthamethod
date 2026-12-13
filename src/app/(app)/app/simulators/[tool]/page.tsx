import Link from "next/link";
import { notFound } from "next/navigation";
import { SectionTitle, Surface } from "@/components/ui/primitives";
import { IntelShell } from "@/components/intel/shell";
import { Calculator } from "@/components/intel/calculator";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/lib/auth/session";
import { selectBusiness } from "@/lib/intel/selection";
import { getTool } from "@/lib/business/tools";
import { formatDateTime } from "@/lib/utils";
import { deleteCalculation } from "../../intel-actions";

export default async function ToolPage({ params, searchParams }: { params: Promise<{ tool: string }>; searchParams: Promise<{ business?: string; load?: string }> }) {
  const [{ tool: key }, sp] = await Promise.all([params, searchParams]);
  const tool = getTool(key);
  if (!tool) notFound();
  await requireUser(`/app/simulators/${key}`);
  const supabase = await createClient();
  const { businesses, current } = await selectBusiness(supabase, sp.business);
  const { data: saved } = current ? await supabase.from("saved_calculations").select("id, title, currency, inputs, outputs, created_at").eq("business_id", current.id).eq("tool", key).order("created_at", { ascending: false }).limit(20) : { data: [] };
  const loaded = saved?.find((s) => s.id === sp.load);
  return (
    <IntelShell title={tool.title} description={tool.description} businesses={businesses} current={current ?? { id: "", brand_name: "No business", is_demo: false, currency: "USD" }}>
      <p className="mb-4 text-sm"><Link href="/app/simulators" className="text-fg-2 hover:text-fg">All simulators</Link></p>
      <Calculator key={loaded?.id ?? "new"} toolKey={key} currency={current?.currency ?? "USD"} businessId={current?.id ?? null} initial={loaded?.inputs as Record<string, number> | undefined} />
      {!!saved?.length && (
        <Surface className="mt-6 p-5">
          <SectionTitle>Saved scenarios</SectionTitle>
          <ul className="space-y-2 text-sm">
            {saved.map((s) => (
              <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-2 last:border-0">
                <Link href={`?business=${current!.id}&load=${s.id}`} className="text-cyan-300 hover:underline">{s.title}</Link>
                <span className="text-xs text-fg-3">{s.currency} · {formatDateTime(s.created_at)}</span>
                <form action={deleteCalculation}><input type="hidden" name="id" value={s.id} /><button className="text-xs text-fg-3 hover:text-critical">Delete</button></form>
              </li>
            ))}
          </ul>
        </Surface>
      )}
    </IntelShell>
  );
}
