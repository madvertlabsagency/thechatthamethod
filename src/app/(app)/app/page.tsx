import Link from "next/link";
import { BookOpenCheck, CalendarClock, CircleDashed, Plug, ShieldCheck } from "lucide-react";
import { CommandComposer } from "@/components/app/command-composer";
import { Badge, SectionTitle, Surface } from "@/components/ui/primitives";
import { requireUser } from "@/lib/auth/session";
import { getMentorPresentation } from "@/lib/mentor/branding";
import { createClient } from "@/lib/supabase/server";
import { missingKeyFields, type BusinessRow } from "@/lib/business/schema";
import { aiConfigured } from "@/lib/env";
import { formatDate, formatDateTime } from "@/lib/utils";
import type { BriefingContent } from "@/lib/intel/briefing";

export const metadata = { title: "Command Center" };

function firstName(name: string) {
  return name.split(" ")[0];
}

export default async function CommandCenter() {
  const user = await requireUser();
  const supabase = await createClient();
  const [mentor, { data: businesses }, { data: principles }, { data: recent }] = await Promise.all([
    getMentorPresentation(),
    supabase.from("businesses").select("*").is("archived_at", null).order("created_at"),
    supabase.from("principle_versions").select("id, code, title, category, published_at").is("superseded_at", null).order("published_at", { ascending: false }).limit(5),
    supabase.from("conversations").select("id, title, last_message_at, business_id").order("last_message_at", { ascending: false, nullsFirst: false }).limit(4),
  ]);
  const biz = (businesses ?? []) as BusinessRow[];
  const main = biz.find((b) => !b.is_demo) ?? biz[0];
  const [{ data: briefing }, { data: alerts }, { data: decisions }] = await Promise.all([
    main ? supabase.from("briefings").select("for_date, content").eq("business_id", main.id).order("for_date", { ascending: false }).limit(1).maybeSingle() : Promise.resolve({ data: null }),
    main ? supabase.from("insights").select("id, title, urgency").eq("business_id", main.id).eq("kind", "alert").eq("status", "open").in("urgency", ["critical", "high", "medium"]).order("created_at", { ascending: false }).limit(3) : Promise.resolve({ data: [] }),
    supabase.from("decisions").select("id, title, status, review_date").eq("user_id", user.id).neq("status", "reviewed").order("updated_at", { ascending: false }).limit(3),
  ]);
  const bc = briefing?.content as BriefingContent | undefined;
  const greeting = "Aaj business mein kya chal raha hai? Koi decision discuss karna hai, koi problem solve karni hai, ya kuch naya seekhna hai?";

  // Deterministic recommended actions from real profile state (no AI, no invented data)
  const actions: { title: string; detail: string; href: string }[] = [];
  if (!biz.length) actions.push({ title: "Add your first business profile", detail: "Mentor aap ke numbers ke baghair sirf general guidance de sakta hai.", href: "/app/businesses/new" });
  for (const b of biz) {
    const missing = missingKeyFields(b);
    if (missing.length) actions.push({ title: `Complete ${b.brand_name} unit economics`, detail: `Missing: ${missing.slice(0, 3).join(", ")}${missing.length > 3 ? "…" : ""}`, href: `/app/businesses/${b.id}/edit` });
  }
  if (principles?.length) actions.push({ title: `Review principle ${principles[0].code}`, detail: principles[0].title, href: `/app/principles/${principles[0].code}` });

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 md:px-8 md:py-12">
      <CommandComposer greetingName={firstName(user.displayName)} mentorTitle={mentor.branded ? mentor.title : undefined} greeting={greeting} businesses={biz.map((b) => ({ id: b.id, brand_name: b.brand_name, is_demo: b.is_demo }))} portraits={mentor.portraits} mentorName={mentor.mentorName} />

      <div className="mt-12 grid gap-5 lg:grid-cols-3">
        <Surface className="p-5 lg:col-span-2">
          <SectionTitle aside={main && <Link href={`/app/briefing?business=${main.id}`} className="text-xs text-cyan-300 hover:underline">Open briefing</Link>}>Daily briefing{main ? ` · ${main.brand_name}` : ""}</SectionTitle>
          <div className="flex gap-3 text-sm text-fg-2">
            <CalendarClock className="mt-0.5 size-4 shrink-0 text-fg-3" aria-hidden />
            {bc ? (
              <div><p className="text-fg" dir="auto">{bc.headline}</p>{bc.hasData && <p className="mt-1 text-xs text-fg-3">{bc.date}: revenue {bc.yesterday.revenue}, orders {bc.yesterday.orders}, ROAS {bc.yesterday.roas}{main?.is_demo ? " (fictional demo data)" : ""}</p>}</div>
            ) : (
              <p>Abhi koi briefing nahi bani. <Link href="/app/analytics" className="text-cyan-300 hover:underline">Daily numbers add karein</Link> ya CSV import karein, phir briefing banayein. Data ke baghair koi number nahi dikhaya jata.</p>
            )}
          </div>
          <div className="mt-6 grid gap-5 md:grid-cols-2">
            <div>
              <p className="mb-2 text-xs font-medium text-fg-3">Important warnings</p>
              {alerts?.length ? <ul className="space-y-1 text-sm">{alerts.map((a) => <li key={a.id}><Badge tone={a.urgency === "medium" ? "neutral" : a.urgency === "critical" ? "critical" : "warning"} className="mr-2">{a.urgency}</Badge><Link href={`/app/war-room?business=${main!.id}#${a.id}`} className="hover:underline">{a.title}</Link></li>)}</ul>
                : <p className="text-sm text-fg-2">Koi open warning nahi. <Link href="/app/war-room" className="text-cyan-300 hover:underline">War Room</Link></p>}
            </div>
            <div>
              <p className="mb-2 text-xs font-medium text-fg-3">Unresolved decisions</p>
              {decisions?.length ? <ul className="space-y-1 text-sm">{decisions.map((d) => <li key={d.id}><Link href={`/app/journal`} className="hover:underline" dir="auto">{d.title}</Link><span className="ml-2 text-xs text-fg-3">{d.status}{d.review_date ? ` · review ${d.review_date}` : ""}</span></li>)}</ul>
                : <p className="text-sm text-fg-2">Koi pending decision nahi. <Link href="/app/decision-lab" className="text-cyan-300 hover:underline">Decision Lab</Link></p>}
            </div>
          </div>
        </Surface>

        <Surface className="p-5">
          <SectionTitle>Today&apos;s recommended actions</SectionTitle>
          {actions.length ? (
            <ol className="space-y-3">
              {actions.slice(0, 3).map((a, i) => (
                <li key={a.title}>
                  <Link href={a.href} className="flex gap-3 rounded-lg p-1 -m-1 hover:bg-white/[0.03]">
                    <span className="grid size-6 shrink-0 place-items-center rounded-full border border-line text-xs text-fg-2">{i + 1}</span>
                    <span><span className="block text-sm">{a.title}</span><span className="block text-xs text-fg-3">{a.detail}</span></span>
                  </Link>
                </li>
              ))}
            </ol>
          ) : (
            <p className="text-sm text-fg-2">Sab profiles complete hain. Mentor se koi decision discuss karein.</p>
          )}
          <p className="mt-4 text-[11px] text-fg-3">Based on profile completeness and newly published principles.</p>
        </Surface>

        <Surface className="p-5">
          <SectionTitle aside={<Link href="/app/principles" className="text-xs text-fg-2 hover:text-fg">View all</Link>}>Recently published principles</SectionTitle>
          {principles?.length ? (
            <ul className="space-y-2.5">
              {principles.map((p) => (
                <li key={p.id}>
                  <Link href={`/app/principles/${p.code}`} className="group block">
                    <span className="font-mono text-[11px] text-fg-3">{p.code}</span>
                    <span className="block text-sm group-hover:text-white">{p.title}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <div className="flex gap-3 text-sm text-fg-2"><BookOpenCheck className="mt-0.5 size-4 shrink-0 text-fg-3" aria-hidden />Abhi koi principle mentor approval ke baad publish nahi hua.</div>
          )}
        </Surface>

        <Surface className="p-5">
          <SectionTitle>Recent conversations</SectionTitle>
          {recent?.length ? (
            <ul className="space-y-1">
              {recent.map((c) => (
                <li key={c.id}>
                  <Link href={`/app/mentor/${c.id}`} className="block rounded-md px-2 py-1.5 -mx-2 hover:bg-white/[0.03]">
                    <span className="block truncate text-sm">{c.title}</span>
                    <span className="text-xs text-fg-3">{formatDateTime(c.last_message_at, user.timezone)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-fg-2">Pehli conversation upar se shuru karein.</p>
          )}
        </Surface>

        <Surface className="p-5">
          <SectionTitle>Data freshness & integrations</SectionTitle>
          <ul className="space-y-3 text-sm">
            <li className="flex items-center justify-between gap-3">
              <span className="flex items-center gap-2"><Plug className="size-4 text-fg-3" aria-hidden />Shopify</span>
              <Badge>Not configured</Badge>
            </li>
            <li className="flex items-center justify-between gap-3">
              <span className="flex items-center gap-2"><CircleDashed className="size-4 text-fg-3" aria-hidden />Latest order activity</span>
              <span className="text-xs text-fg-3">No store connected</span>
            </li>
            <li className="flex items-center justify-between gap-3">
              <span className="flex items-center gap-2"><ShieldCheck className="size-4 text-fg-3" aria-hidden />AI mentor</span>
              {aiConfigured() ? <Badge tone="success">AI enabled</Badge> : <Badge tone="warning">Retrieval only</Badge>}
            </li>
            {biz.map((b) => (
              <li key={b.id} className="flex items-center justify-between gap-3 text-xs">
                <span className="truncate text-fg-2">{b.brand_name} profile{b.is_demo ? " (demo)" : ""}</span>
                <span className="text-fg-3">updated {formatDate(b.updated_at, user.timezone)}</span>
              </li>
            ))}
          </ul>
          <p className="mt-4 text-[11px] text-fg-3">Relevant case studies appear here once the Case Study Vault ships (Phase 2).</p>
        </Surface>
      </div>
    </div>
  );
}
