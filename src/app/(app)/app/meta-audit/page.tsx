import Link from "next/link";
import { Megaphone } from "lucide-react";
import { Badge, EmptyState, Notice, PageHeader, SectionTitle, Surface } from "@/components/ui/primitives";
import { BusinessPicker } from "@/components/intel/business-picker";
import { AdSetForm } from "@/components/meta/ad-set-form";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/lib/auth/session";
import { selectBusiness } from "@/lib/intel/selection";
import { auditAdSets, BASIS_LABEL, DEFAULT_SETTINGS, type AdSet } from "@/lib/meta/audit";
import { deleteAdSet, toggleAdSet } from "../learning-actions";

export const metadata = { title: "Meta Funnel Check" };
const SEV_TONE = { critical: "critical", high: "warning", medium: "warning", info: "neutral" } as const;
const AUD: Record<string, string> = {
  broad: "Broad", interest: "Interest", lookalike: "Lookalike", rt_view_content: "RT ViewContent", rt_add_to_cart: "RT AddToCart",
  rt_engagers: "RT engagers", rt_purchasers: "RT purchasers", customer_list: "Customer list",
};

export default async function MetaAuditPage({ searchParams }: { searchParams: Promise<{ business?: string }> }) {
  const sp = await searchParams;
  await requireUser("/app/meta-audit");
  const supabase = await createClient();
  const { businesses, current } = await selectBusiness(supabase, sp.business);
  if (!current) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-8 md:px-8">
        <PageHeader eyebrow="Business" title="Meta Funnel Check" />
        <EmptyState icon={<Megaphone className="size-6" />} title="Add a business first" action={<Link href="/app/businesses" className="text-cyan-300 hover:underline">My Businesses</Link>}>Campaign checks belong to a business.</EmptyState>
      </div>
    );
  }
  const [{ data }, { data: integ }] = await Promise.all([
    supabase.from("meta_ad_sets").select("*").eq("business_id", current.id).order("funnel_stage").order("created_at"),
    supabase.from("integrations").select("status, account_label, last_sync_at, last_error").eq("business_id", current.id).eq("provider", "meta").maybeSingle(),
  ]);
  const connected = !!integ && integ.status === "connected";
  const sets = (data ?? []).map((r) => ({ ...r, lookalike_min_pct: r.lookalike_min_pct == null ? null : Number(r.lookalike_min_pct), lookalike_max_pct: r.lookalike_max_pct == null ? null : Number(r.lookalike_max_pct), daily_budget: r.daily_budget == null ? null : Number(r.daily_budget), previous_daily_budget: r.previous_daily_budget == null ? null : Number(r.previous_daily_budget), frequency: r.frequency == null ? null : Number(r.frequency) })) as (AdSet & { notes: string | null })[];
  const findings = auditAdSets(sets);

  // Link each finding to an approved principle when one matches; otherwise show none.
  const principleFor = new Map<string, { code: string; title: string }>();
  for (const terms of [...new Set(findings.map((f) => f.searchTerms))]) {
    const { data: hit } = await supabase.from("principle_versions").select("code, title").is("superseded_at", null)
      .textSearch("fts", terms.split(/\s+/).join(" or "), { type: "websearch", config: "simple" }).limit(1);
    if (hit?.[0]) principleFor.set(terms, hit[0]);
  }
  const askHref = (title: string, detail: string) => `/app/mentor?${new URLSearchParams({ q: `Meri Meta campaign mein yeh issue aaya: ${title}. ${detail} Mere business ke hisaab se step by step batao kya theek karun, aur approved principles ke saath.`, business: current.id })}`;

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 md:px-8">
      <PageHeader eyebrow="Business" title="Meta Funnel Check" description="Enter your campaign and ad set structure and the checker flags funnel mistakes: missing exclusions, overlapping lookalike tiers, early retargeting, risky scaling, and retargeting that repeats the TOF ad." actions={<BusinessPicker businesses={businesses} current={current.id} />} />
      {current.is_demo && <Notice tone="warning" className="mb-4" title="Fictional demo data">This business is a fictional demo.</Notice>}
      {connected ? (
        <Notice tone="success" className="mb-6" title={`Live from Meta: ${integ!.account_label ?? "ad account"}`}>
          Synced {integ!.last_sync_at ? new Date(integ!.last_sync_at).toLocaleString("en-GB", { timeZone: "Asia/Karachi", dateStyle: "medium", timeStyle: "short" }) + " PKT" : "not yet"}. Ad sets marked &quot;Meta&quot; refresh daily and from <Link href={`/app/integrations?business=${current.id}`} className="text-cyan-300 hover:underline">Integrations</Link>. Audience sizes aren&apos;t provided by Meta for saved targeting, so size-based checks use lookalike source sizes only.
        </Notice>
      ) : (
        <Notice tone="neutral" className="mb-6" title="Manual entry until Meta is connected">
          Connect Meta in <Link href={`/app/integrations?business=${current.id}`} className="text-cyan-300 hover:underline">Integrations</Link> to pull campaigns automatically, or enter ad sets here. Checks are deterministic rules with no AI cost; each one says where its rule comes from.
        </Notice>
      )}

      <section aria-labelledby="findings" className="mb-8">
        <SectionTitle aside={<span className="text-xs text-fg-3">{sets.filter((s) => s.status === "active").length} active ad set(s) checked</span>}><span id="findings">Findings</span></SectionTitle>
        {!sets.length ? <p className="text-sm text-fg-3">Add your ad sets below to run the checks.</p> : !findings.length ? (
          <Surface className="p-4 text-sm">No issues found by the current checks. This doesn&apos;t guarantee the campaigns will perform; it means none of the listed mistakes were found.</Surface>
        ) : (
          <ul className="space-y-3">
            {findings.map((f) => {
              const p = principleFor.get(f.searchTerms);
              return (
                <li key={f.key}>
                  <Surface className="p-4">
                    <div className="flex flex-wrap items-center gap-2"><Badge tone={SEV_TONE[f.severity]}>{f.severity}</Badge><p className="font-medium">{f.title}</p></div>
                    <p className="mt-2 text-sm text-fg-2" dir="auto">{f.detail}</p>
                    <p className="mt-2 text-xs text-fg-3">Basis: {BASIS_LABEL[f.basis]}.{p ? <> Related approved principle: <Link className="text-cyan-300 hover:underline" href={`/app/principles/${encodeURIComponent(p.code)}`}>{p.code} {p.title}</Link></> : " No approved principle matched yet."}</p>
                    <Link href={askHref(f.title, f.detail)} className="mt-2 inline-block text-sm text-cyan-300 hover:underline">Ask the mentor how to fix this</Link>
                  </Surface>
                </li>
              );
            })}
          </ul>
        )}
        <p className="mt-3 text-xs text-fg-3">Default check thresholds: budget step {DEFAULT_SETTINGS.maxBudgetStepPct}%, frequency {DEFAULT_SETTINGS.frequencyLimit}, retargeting {DEFAULT_SETTINGS.retargetingDelayDays}+ days after TOF, purchase lookalike source {DEFAULT_SETTINGS.purchaseLalMinSource.toLocaleString()} people. These change once the matching principles are approved.</p>
      </section>

      <section aria-labelledby="structure" className="mb-8">
        <SectionTitle><span id="structure">Your ad sets</span></SectionTitle>
        {sets.length ? (
          <div className="overflow-x-auto rounded-2xl border border-line">
            <table className="w-full text-left text-sm">
              <caption className="sr-only">Ad sets entered for {current.brand_name}</caption>
              <thead className="text-xs text-fg-3"><tr>{["Campaign / ad set", "Stage", "Objective", "Audience", "Excludes", `Budget (${current.currency})`, "Freq.", "Status", ""].map((h) => <th key={h} scope="col" className="px-3 py-2 font-medium">{h}</th>)}</tr></thead>
              <tbody>
                {sets.map((s) => (
                  <tr key={s.id} className="border-t border-line align-top">
                    <td className="px-3 py-2" dir="auto"><p>{s.campaign_name}{(s as unknown as { source: string }).source === "meta" && <Badge tone="indigo" className="ml-2">Meta</Badge>}</p><p className="text-xs text-fg-3">{s.ad_set_name}</p></td>
                    <td className="px-3 py-2 uppercase">{s.funnel_stage}</td>
                    <td className="px-3 py-2">{s.objective}</td>
                    <td className="px-3 py-2">{AUD[s.audience_type]}{s.audience_type === "lookalike" && <span className="block text-xs text-fg-3">{s.lookalike_source ?? "?"} {s.lookalike_min_pct ?? "?"}–{s.lookalike_max_pct ?? "?"}%</span>}</td>
                    <td className="px-3 py-2 text-xs">{s.excludes.length ? s.excludes.join(", ") : <span className="text-fg-3">none</span>}</td>
                    <td className="px-3 py-2 tabular-nums">{s.daily_budget ?? "—"}{s.previous_daily_budget != null && <span className="block text-xs text-fg-3">was {s.previous_daily_budget}</span>}</td>
                    <td className="px-3 py-2 tabular-nums">{s.frequency ?? "—"}</td>
                    <td className="px-3 py-2">{(s as unknown as { source: string }).source === "meta" ? <span className="text-xs text-fg-2">{s.status}</span> : <form action={toggleAdSet}><input type="hidden" name="id" value={s.id} /><input type="hidden" name="to" value={s.status === "active" ? "paused" : "active"} /><button className="text-xs text-fg-2 hover:text-fg">{s.status}</button></form>}</td>
                    <td className="px-3 py-2">{(s as unknown as { source: string }).source !== "meta" && <form action={deleteAdSet}><input type="hidden" name="id" value={s.id} /><button className="text-xs text-fg-3 hover:text-critical" aria-label={`Delete ${s.ad_set_name}`}>Delete</button></form>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <p className="text-sm text-fg-3">No ad sets yet.</p>}
      </section>

      <Surface className="p-5">
        <SectionTitle>Add an ad set</SectionTitle>
        <AdSetForm businessId={current.id} currency={current.currency} />
      </Surface>
    </div>
  );
}
