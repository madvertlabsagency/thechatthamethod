"use client";
import { useActionState, useState, useTransition } from "react";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { SubmitButton } from "@/components/ui/submit-button";
import { Button } from "@/components/ui/button";
import { FormMessage } from "@/components/app/auth-shell";
import { DECISION_TYPES, type Answer } from "@/lib/decisions/checklists";
import { createDecision, recordDecision, requestAiReview, reviewOutcome, updateAnswers, type DState } from "@/app/(app)/app/decision-lab/actions";
import { cn } from "@/lib/utils";

const OPTS: [Answer, string][] = [["yes", "Yes"], ["no", "No"], ["unknown", "Not sure"]];

export function Checklist({ type, answers = {} }: { type: string; answers?: Record<string, Answer> }) {
  const def = DECISION_TYPES[type];
  if (!def) return null;
  return (
    <ol className="space-y-3">
      {def.criteria.map((c, i) => (
        <li key={c.id} className="rounded-xl border border-line p-4">
          <fieldset>
            <legend className="text-sm">
              <span className="mr-2 text-fg-3">{i + 1}.</span>{c.question}
              {c.critical && <span className="ml-2 rounded bg-critical/10 px-1.5 py-0.5 text-[11px] text-critical">critical</span>}
            </legend>
            <div className="mt-3 flex flex-wrap gap-2">
              {OPTS.map(([v, label]) => (
                <label key={v} className="cursor-pointer">
                  <input type="radio" name={`q_${c.id}`} value={v} defaultChecked={(answers[c.id] ?? "unknown") === v} className="peer sr-only" />
                  <span className={cn("inline-block rounded-lg border border-line px-3 py-1.5 text-xs text-fg-2 transition-colors peer-checked:text-fg peer-focus-visible:ring-2 peer-focus-visible:ring-indigo",
                    v === "yes" ? "peer-checked:border-success/50 peer-checked:bg-success/10" : v === "no" ? "peer-checked:border-critical/50 peer-checked:bg-critical/10" : "peer-checked:border-warning/50 peer-checked:bg-warning/10")}>{label}</span>
                </label>
              ))}
            </div>
          </fieldset>
        </li>
      ))}
    </ol>
  );
}

export function NewDecisionForm({ businesses, defaultBusiness }: { businesses: { id: string; brand_name: string; is_demo: boolean }[]; defaultBusiness?: string }) {
  const [state, action] = useActionState(createDecision, undefined as DState);
  const [type, setType] = useState("increase_ad_budget");
  return (
    <form action={action} className="space-y-6">
      <div className="grid gap-4 md:grid-cols-2">
        <Field label="Decision type" htmlFor="decision_type">
          <Select id="decision_type" name="decision_type" value={type} onChange={(e) => setType(e.target.value)}>
            {Object.entries(DECISION_TYPES).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
          </Select>
        </Field>
        <Field label="Business" htmlFor="business_id">
          <Select id="business_id" name="business_id" defaultValue={defaultBusiness ?? ""}>
            <option value="">No specific business</option>
            {businesses.map((b) => <option key={b.id} value={b.id}>{b.brand_name}{b.is_demo ? " (demo)" : ""}</option>)}
          </Select>
        </Field>
        <Field label="Title" htmlFor="title" className="md:col-span-2"><Input id="title" name="title" required placeholder="e.g. Double Meta budget for the tea bundle" /></Field>
        <Field label="What are you deciding?" htmlFor="description" className="md:col-span-2"><Textarea id="description" name="description" dir="auto" /></Field>
        <Field label="Objective" htmlFor="objective"><Textarea id="objective" name="objective" dir="auto" className="min-h-20" /></Field>
        <Field label="Supporting data you have" htmlFor="supporting_data" hint="Numbers, test results, dates"><Textarea id="supporting_data" name="supporting_data" dir="auto" className="min-h-20" /></Field>
      </div>
      <div>
        <p className="mb-1 text-sm font-medium">Readiness checklist</p>
        <p className="mb-3 text-xs text-fg-3">General business checks by the platform team, not mentor teachings. Answer honestly; &quot;Not sure&quot; is a valid answer.</p>
        <Checklist key={type} type={type} />
      </div>
      <FormMessage state={state} />
      <SubmitButton pendingText="Assessing…">Assess decision</SubmitButton>
    </form>
  );
}

export function UpdateAnswersForm({ id, type, answers }: { id: string; type: string; answers: Record<string, Answer> }) {
  const [state, action] = useActionState(updateAnswers.bind(null, id), undefined as DState);
  return (
    <form action={action} className="space-y-4">
      <Checklist type={type} answers={answers} />
      <FormMessage state={state} />
      <SubmitButton variant="secondary" size="sm">Re-assess</SubmitButton>
    </form>
  );
}

export function AiReviewButton({ id }: { id: string }) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<DState>();
  return (
    <div className="space-y-2">
      <Button variant="secondary" size="sm" disabled={pending} onClick={() => start(async () => setMsg(await requestAiReview(id)))}>{pending ? "Reviewing…" : "Ask the AI mentor to review"}</Button>
      <FormMessage state={msg} />
    </div>
  );
}

export function RecordDecisionForm({ id, d }: { id: string; d: { final_decision?: string | null; reasoning?: string | null; expected_outcome?: string | null; review_date?: string | null } }) {
  const [state, action] = useActionState(recordDecision.bind(null, id), undefined as DState);
  return (
    <form action={action} className="grid gap-3 md:grid-cols-2">
      <Field label="Your decision" htmlFor="final_decision">
        <Select id="final_decision" name="final_decision" defaultValue={d.final_decision ?? "proceed_with_test"}>
          <option value="proceed">Proceed</option><option value="proceed_with_test">Proceed with a test first</option>
          <option value="postpone">Postpone</option><option value="reject">Reject</option>
        </Select>
      </Field>
      <Field label="Review date" htmlFor="review_date" hint="When will you check the result?"><Input id="review_date" name="review_date" type="date" defaultValue={d.review_date ?? ""} /></Field>
      <Field label="Reasoning" htmlFor="reasoning" className="md:col-span-2"><Textarea id="reasoning" name="reasoning" dir="auto" defaultValue={d.reasoning ?? ""} /></Field>
      <Field label="Expected outcome" htmlFor="expected_outcome" className="md:col-span-2"><Textarea id="expected_outcome" name="expected_outcome" dir="auto" className="min-h-20" defaultValue={d.expected_outcome ?? ""} /></Field>
      <div className="md:col-span-2"><FormMessage state={state} /></div>
      <div><SubmitButton size="sm">Save to journal</SubmitButton></div>
    </form>
  );
}

export function ReviewOutcomeForm({ id, d }: { id: string; d: { outcome_rating?: string | null; actual_outcome?: string | null; lessons?: string | null } }) {
  const [state, action] = useActionState(reviewOutcome.bind(null, id), undefined as DState);
  return (
    <form action={action} className="grid gap-3 md:grid-cols-2">
      <Field label="How did it turn out?" htmlFor="outcome_rating">
        <Select id="outcome_rating" name="outcome_rating" defaultValue={d.outcome_rating ?? "as_expected"}>
          <option value="better">Better than expected</option><option value="as_expected">As expected</option>
          <option value="mixed">Mixed</option><option value="worse">Worse than expected</option>
        </Select>
      </Field>
      <div />
      <Field label="What actually happened" htmlFor="actual_outcome" className="md:col-span-2"><Textarea id="actual_outcome" name="actual_outcome" dir="auto" required defaultValue={d.actual_outcome ?? ""} /></Field>
      <Field label="Lesson learned" htmlFor="lessons" className="md:col-span-2"><Textarea id="lessons" name="lessons" dir="auto" className="min-h-20" defaultValue={d.lessons ?? ""} /></Field>
      <div className="md:col-span-2"><FormMessage state={state} /></div>
      <div><SubmitButton size="sm">Record outcome</SubmitButton></div>
    </form>
  );
}
