import Link from "next/link";
import { Badge, Surface } from "@/components/ui/primitives";
import { insightToExperiment, insightToTask, triageInsight } from "@/app/(app)/app/intel-actions";

export type InsightRow = {
  id: string; kind: string; rule_key: string; title: string; what_happened: string; occurred_on: string | null;
  evidence: { label: string; value: string; period?: string; source?: string }[]; why_it_matters: string; investigation: string | null;
  recommended_action: string | null; urgency: string; effort: string | null; potential_impact: string | null; evidence_quality: string | null;
  suggested_experiment: string | null; status: string; feedback: string | null; data_as_of: string | null;
  principle_versions: { code: string; title: string } | null;
};
const TONE = { critical: "critical", high: "warning", medium: "warning", low: "neutral" } as const;

function Act({ id, action, label }: { id: string; action: string; label: string }) {
  return <form action={triageInsight}><input type="hidden" name="id" value={id} /><input type="hidden" name="action" value={action} /><button className="text-xs text-fg-2 hover:text-fg">{label}</button></form>;
}

export function InsightCard({ i, businessId }: { i: InsightRow; businessId: string }) {
  const ask = `/app/mentor?${new URLSearchParams({ q: `${i.title}. ${i.what_happened} Is ki wajah kya ho sakti hai aur mujhe pehle kya check karna chahiye?`, business: businessId })}`;
  return (
    <Surface className="p-4" id={i.id}>
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone={TONE[i.urgency as keyof typeof TONE] ?? "neutral"}>{i.urgency}</Badge>
        {i.status !== "open" && <Badge>{i.status}</Badge>}
        <p className="font-medium">{i.title}</p>
      </div>
      <p className="mt-2 text-sm text-fg-2">{i.what_happened}</p>
      {!!i.evidence?.length && (
        <dl className="mt-3 grid gap-x-4 gap-y-1 text-xs sm:grid-cols-2">
          {i.evidence.map((e, n) => <div key={n} className="flex justify-between gap-2 border-b border-line py-1"><dt className="text-fg-3">{e.label}{e.period ? ` (${e.period})` : ""}</dt><dd className="tabular-nums">{e.value}</dd></div>)}
        </dl>
      )}
      {i.why_it_matters && <p className="mt-3 text-sm"><span className="text-fg-3">Why it matters: </span>{i.why_it_matters}</p>}
      {i.investigation && <p className="mt-1 text-sm"><span className="text-fg-3">Check first: </span>{i.investigation}</p>}
      {i.recommended_action && <p className="mt-1 text-sm"><span className="text-fg-3">Suggested action: </span>{i.recommended_action}</p>}
      <p className="mt-2 text-xs text-fg-3">
        {i.principle_versions ? <>Approved principle: <Link className="text-cyan-300 hover:underline" href={`/app/principles/${encodeURIComponent(i.principle_versions.code)}`}>{i.principle_versions.code} {i.principle_versions.title}</Link>. </> : "No approved principle linked; this is a data rule. "}
        {i.evidence_quality && `Evidence: ${i.evidence_quality}. `}{i.effort && `Effort: ${i.effort}. `}{i.data_as_of && `Data as of ${i.data_as_of.slice(0, 10)}.`}
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
        <form action={insightToTask}><input type="hidden" name="id" value={i.id} /><button className="text-xs text-cyan-300 hover:underline">Add to tasks</button></form>
        {i.suggested_experiment && <form action={insightToExperiment}><input type="hidden" name="id" value={i.id} /><button className="text-xs text-cyan-300 hover:underline">Plan experiment</button></form>}
        <Link href={ask} className="text-xs text-cyan-300 hover:underline">Ask the mentor</Link>
        {i.status === "open" ? <><Act id={i.id} action="snooze" label="Snooze 7 days" /><Act id={i.id} action="resolve" label="Resolved" /><Act id={i.id} action="dismiss" label="Dismiss" /></> : <Act id={i.id} action="reopen" label="Reopen" />}
        <span className="text-xs text-fg-3">Useful?</span>
        {(["helpful", "not_helpful", "wrong"] as const).map((f) => <Act key={f} id={i.id} action={f} label={i.feedback === f ? `${f.replace("_", " ")} (chosen)` : f.replace("_", " ")} />)}
      </div>
    </Surface>
  );
}

export const INSIGHT_SELECT = "id, kind, rule_key, title, what_happened, occurred_on, evidence, why_it_matters, investigation, recommended_action, urgency, effort, potential_impact, evidence_quality, suggested_experiment, status, feedback, data_as_of, snoozed_until, principle_versions(code, title)";
