import { Surface } from "@/components/ui/primitives";
import { IntelShell } from "@/components/intel/shell";
import { RunChecksButton } from "@/components/intel/forms";
import { InsightCard, INSIGHT_SELECT, type InsightRow } from "@/components/intel/insight-card";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/lib/auth/session";
import { selectBusiness } from "@/lib/intel/selection";
import { rankScore } from "@/lib/intel/opportunities";

export const metadata = { title: "Opportunity Center" };

export default async function Opportunities({ searchParams }: { searchParams: Promise<{ business?: string }> }) {
  const sp = await searchParams;
  await requireUser("/app/opportunities");
  const supabase = await createClient();
  const { businesses, current } = await selectBusiness(supabase, sp.business);
  if (!current) return <IntelShell title="Opportunity Center" businesses={businesses} current={null} />;
  const { data } = await supabase.from("insights").select(INSIGHT_SELECT).eq("business_id", current.id).eq("kind", "opportunity").in("status", ["open", "snoozed"]).limit(100);
  const now = new Date().toISOString();
  const rows = ((data ?? []) as unknown as (InsightRow & { snoozed_until: string | null })[])
    .filter((i) => i.status === "open" || (i.snoozed_until ?? "") <= now)
    .map((i) => ({ i, score: rankScore({ urgency: i.urgency as "low", evidenceQuality: (i.evidence_quality ?? "limited") as "limited", effort: (i.effort ?? "medium") as "medium" }) }))
    .sort((a, b) => b.score - a.score);
  return (
    <IntelShell title="Opportunity Center" description="Ranked by urgency, strength of evidence and effort. Impact is described, never promised as a number." businesses={businesses} current={current} width="max-w-4xl">
      <div className="mb-5 flex justify-end"><RunChecksButton businessId={current.id} /></div>
      <div className="space-y-3">
        {rows.map(({ i }) => <InsightCard key={i.id} i={i} businessId={current.id} />)}
        {!rows.length && <Surface className="p-5 text-sm text-fg-2">No open opportunities. Add more data (costs, ad spend, sessions, products) so the generators have something to work with.</Surface>}
      </div>
    </IntelShell>
  );
}
