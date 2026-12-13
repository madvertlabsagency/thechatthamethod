import { Badge, SectionTitle, Surface } from "@/components/ui/primitives";
import { IntelShell } from "@/components/intel/shell";
import { ExperimentForm, ExperimentUpdateForm } from "@/components/intel/forms";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/lib/auth/session";
import { selectBusiness } from "@/lib/intel/selection";

export const metadata = { title: "Experiments" };

export default async function Experiments({ searchParams }: { searchParams: Promise<{ business?: string }> }) {
  const sp = await searchParams;
  await requireUser("/app/experiments");
  const supabase = await createClient();
  const { businesses, current } = await selectBusiness(supabase, sp.business);
  if (!current) return <IntelShell title="Experiments" businesses={businesses} current={null} />;
  const { data } = await supabase.from("experiments").select("*").eq("business_id", current.id).order("created_at", { ascending: false });
  return (
    <IntelShell title="Experiments" description="Write the hypothesis before you test, then record what actually happened. Results are your own observations." businesses={businesses} current={current} width="max-w-4xl">
      <Surface className="mb-6 p-5"><SectionTitle>New experiment</SectionTitle><ExperimentForm businessId={current.id} /></Surface>
      <div className="space-y-4">
        {(data ?? []).map((e) => (
          <Surface key={e.id} id={e.id} className="p-5">
            <div className="flex flex-wrap items-center gap-2"><Badge tone={e.status === "running" ? "indigo" : e.status === "completed" ? "success" : "neutral"}>{e.status}</Badge>{e.outcome && <Badge>{e.outcome}</Badge>}<p className="font-medium" dir="auto">{e.title}</p></div>
            {e.hypothesis && <p className="mt-2 text-sm text-fg-2" dir="auto">{e.hypothesis}</p>}
            <p className="mt-1 text-xs text-fg-3">{[e.metric && `Metric: ${e.metric}`, e.baseline && `Baseline: ${e.baseline}`, e.target && `Target: ${e.target}`, e.start_date && `${e.start_date} → ${e.end_date ?? "?"}`].filter(Boolean).join(" · ")}</p>
            <details className="mt-3"><summary className="cursor-pointer text-xs text-fg-2">Update status and results</summary><div className="mt-3"><ExperimentUpdateForm e={e} /></div></details>
          </Surface>
        ))}
        {!data?.length && <p className="text-sm text-fg-3">No experiments yet.</p>}
      </div>
    </IntelShell>
  );
}
