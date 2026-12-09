import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge, Notice, PageHeader, SectionTitle, Surface } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { ContinueForm, CorrectionForm } from "@/components/debate/debate-forms";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/lib/auth/session";
import type { DebateAnalysis } from "@/lib/debate/analysis";
import { formatDateTime } from "@/lib/utils";
import { closeDebate } from "../actions";

function Panel({ title, items, tone }: { title: string; items: string[]; tone?: string }) {
  if (!items?.length) return null;
  return (
    <div className="rounded-xl border border-line p-4">
      <p className={`mb-2 text-xs font-medium uppercase tracking-wide ${tone ?? "text-fg-3"}`}>{title}</p>
      <ul className="space-y-1.5 text-sm text-fg-2" dir="auto">{items.map((x, i) => <li key={i}>{x}</li>)}</ul>
    </div>
  );
}

export default async function DebatePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await requireUser();
  const supabase = await createClient();
  const { data: d } = await supabase.from("debates").select("*").eq("id", id).maybeSingle();
  if (!d) notFound();
  const [{ data: turns }, { data: pv }] = await Promise.all([
    supabase.from("debate_turns").select("*").eq("debate_id", id).order("created_at"),
    d.principle_version_id ? supabase.from("principle_versions").select("code, title").eq("id", d.principle_version_id).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  const last = [...(turns ?? [])].reverse().find((t) => t.role === "mentor");
  const a = last?.analysis as DebateAnalysis | undefined;
  const firstArg = turns?.find((t) => t.role === "user")?.content;
  return (
    <div className="mx-auto max-w-6xl px-4 py-8 md:px-8">
      <PageHeader eyebrow="Debate Room" title={d.title}
        actions={d.status === "open" ? <form action={closeDebate}><input type="hidden" name="id" value={d.id} /><Button type="submit" variant="ghost" size="sm">Close debate</Button></form> : <Badge>closed</Badge>} />
      {a && (
        <>
          <div className="mb-3 flex flex-wrap items-center gap-2">
            {a.source === "ai" ? <Badge tone="indigo">AI analysis</Badge> : <Badge tone="warning">Approved principle only, argument not evaluated by AI</Badge>}
            {pv ? <Link href={`/app/principles/${pv.code}`}><Badge tone="success">Approved principle: {pv.code}</Badge></Link> : <Badge>No approved principle linked</Badge>}
            {a.contradicts_principle && <Badge tone="warning">Your evidence was sent for mentor review</Badge>}
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            <Surface className="p-5"><p className="mb-2 text-xs font-medium uppercase tracking-wide text-fg-3">Your argument</p><p className="text-sm" dir="auto">{a.restatement || firstArg}</p></Surface>
            <Surface className="p-5"><p className="mb-2 text-xs font-medium uppercase tracking-wide text-fg-3">Relevant principle</p><p className="text-sm">{a.principle_context}</p>{a.why_principle_exists && <p className="mt-2 text-sm text-fg-2" dir="auto"><span className="text-fg-3">Why it exists: </span>{a.why_principle_exists}</p>}</Surface>
          </div>
          <div className="mt-4 grid gap-4 md:grid-cols-3">
            <Panel title="Supporting evidence" items={a.supporting_evidence} tone="text-success" />
            <Panel title="Counterarguments" items={a.counterarguments} />
            <Panel title="Exceptions" items={a.exceptions} />
            <Panel title="When you may be right" items={a.user_may_be_right_when} tone="text-cyan" />
            <Panel title="Risks" items={a.risks} tone="text-critical" />
            {a.examples?.length > 0 && (
              <div className="rounded-xl border border-line p-4">
                <p className="mb-2 text-xs font-medium uppercase tracking-wide text-fg-3">Examples</p>
                <ul className="space-y-2 text-sm text-fg-2">{a.examples.map((e, i) => <li key={i}><Badge tone={e.label === "documented_case" ? "success" : "warning"} className="mr-1">{e.label === "documented_case" ? "Documented case" : "Hypothetical"}</Badge>{e.text}</li>)}</ul>
              </div>
            )}
          </div>
          <div className="mt-4 grid gap-4 md:grid-cols-3">
            {a.comparison && <Surface className="p-5"><p className="mb-2 text-xs font-medium uppercase tracking-wide text-fg-3">Comparison</p><p className="text-sm text-fg-2" dir="auto">{a.comparison}</p></Surface>}
            <Surface className="p-5"><p className="mb-2 text-xs font-medium uppercase tracking-wide text-indigo-soft">Experiment</p><p className="text-sm text-fg-2" dir="auto">{a.experiment}</p></Surface>
            <Surface className="p-5"><p className="mb-2 text-xs font-medium uppercase tracking-wide text-fg-3">Takeaway</p><p className="text-sm" dir="auto">{a.takeaway}</p></Surface>
          </div>
        </>
      )}
      <div className="mt-6 grid gap-5 lg:grid-cols-[1.4fr_1fr]">
        <Surface className="p-5">
          <SectionTitle>Conversation</SectionTitle>
          <ol className="space-y-3">
            {(turns ?? []).map((t) => (
              <li key={t.id} className={t.role === "user" ? "ml-auto max-w-[85%] rounded-2xl rounded-br-md bg-indigo/15 px-4 py-2.5 text-sm" : "max-w-[92%] rounded-2xl rounded-bl-md border border-line bg-surface px-4 py-2.5 text-sm text-fg-2"}>
                <p dir="auto">{t.content}</p>
                <p className="mt-1 text-[11px] text-fg-3">{formatDateTime(t.created_at)}{t.generation_mode && t.generation_mode !== "ai" ? " · not AI-generated" : ""}</p>
              </li>
            ))}
          </ol>
          {d.status === "open" && <div className="mt-4"><ContinueForm id={d.id} /></div>}
        </Surface>
        <Surface className="p-5">
          <SectionTitle>Have evidence?</SectionTitle>
          {pv ? <CorrectionForm id={d.id} /> : <Notice tone="neutral">Corrections can be proposed when the debate is about an approved principle.</Notice>}
        </Surface>
      </div>
    </div>
  );
}
