import Link from "next/link";
import { Badge, SectionTitle, Stat, Surface } from "@/components/ui/primitives";
import { IntelShell } from "@/components/intel/shell";
import { BriefingButton, PreferencesForm } from "@/components/intel/forms";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/lib/auth/session";
import { selectBusiness } from "@/lib/intel/selection";
import type { BriefingContent } from "@/lib/intel/briefing";
import { emailConfigured } from "@/lib/email/send";

export const metadata = { title: "Daily Briefing" };
const pct = (n: number | null) => (n == null ? "no comparison" : `${n > 0 ? "+" : ""}${n.toFixed(1)}%`);

export default async function BriefingPage({ searchParams }: { searchParams: Promise<{ business?: string; date?: string }> }) {
  const sp = await searchParams;
  const user = await requireUser("/app/briefing");
  const supabase = await createClient();
  const { businesses, current } = await selectBusiness(supabase, sp.business);
  if (!current) return <IntelShell title="Daily Briefing" businesses={businesses} current={null} />;
  const [{ data: list }, { data: prefs }] = await Promise.all([
    supabase.from("briefings").select("id, for_date, content, created_at").eq("business_id", current.id).order("for_date", { ascending: false }).limit(30),
    supabase.from("user_preferences").select("timezone, briefing_hour, briefing_email").eq("user_id", user.id).maybeSingle(),
  ]);
  const b = (list ?? []).find((x) => x.for_date === sp.date) ?? list?.[0];
  const c = b?.content as BriefingContent | undefined;
  return (
    <IntelShell title="Daily Briefing" description="Yesterday's numbers, open risks and opportunities, and today's tasks, built from your data with fixed rules." businesses={businesses} current={current} width="max-w-4xl">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-fg-3">The server builds briefings once a day; you can also build one now.</p>
        <BriefingButton businessId={current.id} />
      </div>
      {!c ? <Surface className="p-5 text-sm text-fg-2">No briefing yet. Press the button above.</Surface> : (
        <div className="space-y-5">
          <Surface className="glass-strong p-5">
            <p className="text-xs text-fg-3">Report for {c.date} · built {new Date(b!.created_at).toLocaleString("en-GB", { timeZone: prefs?.timezone ?? "Asia/Karachi", dateStyle: "medium", timeStyle: "short" })}{c.yesterday.source ? ` · source: ${c.yesterday.source}` : ""}</p>
            <p className="mt-2 font-display text-xl font-semibold" dir="auto">{c.headline}</p>
            {c.hasData && (
              <div className="mt-4 grid gap-3 sm:grid-cols-5">
                <Stat label="Revenue" value={c.yesterday.revenue} /><Stat label="Orders" value={c.yesterday.orders} /><Stat label="AOV" value={c.yesterday.aov} />
                <Stat label="Ad spend" value={c.yesterday.adSpend} /><Stat label="ROAS" value={c.yesterday.roas} />
              </div>
            )}
            {c.hasData && <p className="mt-3 text-xs text-fg-2">{c.comparison.label}: revenue {pct(c.comparison.revenuePct)}, orders {pct(c.comparison.ordersPct)}, AOV {pct(c.comparison.aovPct)}</p>}
          </Surface>
          {!!c.actions.length && <Surface className="p-5"><SectionTitle>Do these today</SectionTitle><ol className="list-decimal space-y-1 pl-5 text-sm">{c.actions.map((a) => <li key={a} dir="auto">{a}</li>)}</ol></Surface>}
          <div className="grid gap-5 md:grid-cols-2">
            <Surface className="p-5"><SectionTitle>Risks</SectionTitle><ul className="space-y-1 text-sm">{c.risks.map((r) => <li key={r.id}><Badge tone={r.urgency === "critical" ? "critical" : "warning"} className="mr-2">{r.urgency}</Badge><Link href={`/app/war-room?business=${current.id}#${r.id}`} className="hover:underline">{r.title}</Link></li>)}{!c.risks.length && <li className="text-fg-3">None open.</li>}</ul></Surface>
            <Surface className="p-5"><SectionTitle>Opportunities</SectionTitle><ul className="space-y-1 text-sm">{c.opportunities.map((o) => <li key={o.id}><Link href={`/app/opportunities?business=${current.id}#${o.id}`} className="hover:underline">{o.title}</Link></li>)}{!c.opportunities.length && <li className="text-fg-3">None open.</li>}</ul></Surface>
            <Surface className="p-5"><SectionTitle>Tasks</SectionTitle><ul className="space-y-1 text-sm">{c.tasks.map((t) => <li key={t.id}>{t.title}{t.due_date && <span className={`ml-2 text-xs ${t.overdue ? "text-critical" : "text-fg-3"}`}>{t.overdue ? "overdue " : "due "}{t.due_date}</span>}</li>)}{!c.tasks.length && <li className="text-fg-3">No open tasks.</li>}</ul></Surface>
            <Surface className="p-5"><SectionTitle>Principles to keep in mind</SectionTitle><ul className="space-y-1 text-sm">{c.principles.map((p) => <li key={p.code}><Link href={`/app/principles/${encodeURIComponent(p.code)}`} className="hover:underline">{p.code} {p.title}</Link></li>)}{!c.principles.length && <li className="text-fg-3">No approved principle linked to today&apos;s items.</li>}</ul></Surface>
          </div>
        </div>
      )}
      {(list ?? []).length > 1 && <Surface className="mt-6 p-5"><SectionTitle>History</SectionTitle><div className="flex flex-wrap gap-2 text-xs">{list!.map((x) => <Link key={x.id} href={`?business=${current.id}&date=${x.for_date}`} className={`rounded-full border px-3 py-1 ${x.id === b?.id ? "border-cyan-300/60" : "border-line text-fg-2"}`}>{x.for_date}</Link>)}</div></Surface>}
      <Surface className="mt-6 p-5"><SectionTitle>Time zone</SectionTitle><PreferencesForm timezone={prefs?.timezone ?? "Asia/Karachi"} hour={prefs?.briefing_hour ?? 8} email={!!prefs?.briefing_email} emailAvailable={emailConfigured()} /><p className="mt-2 text-xs text-fg-3">The email goes out with the daily server run (once a day), not at an exact hour.</p></Surface>
    </IntelShell>
  );
}
