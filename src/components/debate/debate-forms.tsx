"use client";
import { useActionState } from "react";
import { Field, Select, Textarea } from "@/components/ui/form";
import { SubmitButton } from "@/components/ui/submit-button";
import { FormMessage } from "@/components/app/auth-shell";
import { continueDebate, proposeCorrection, startDebate, type DebState } from "@/app/(app)/app/debate/actions";

export function StartDebateForm({ principleCode, businesses }: { principleCode?: string; businesses: { id: string; brand_name: string; is_demo: boolean }[] }) {
  const [state, action] = useActionState(startDebate, undefined as DebState);
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="principle_code" value={principleCode ?? ""} />
      <Field label={principleCode ? `Your argument against ${principleCode}` : "What do you disagree with?"} htmlFor="argument">
        <Textarea id="argument" name="argument" required minLength={10} dir="auto" className="min-h-28" placeholder="e.g. I disagree that I need a large audience. My small targeted audience has much better ROAS." />
      </Field>
      <Field label="Business (optional)" htmlFor="business_id">
        <Select id="business_id" name="business_id" defaultValue="">
          <option value="">No specific business</option>
          {businesses.map((b) => <option key={b.id} value={b.id}>{b.brand_name}{b.is_demo ? " (demo)" : ""}</option>)}
        </Select>
      </Field>
      <FormMessage state={state} />
      <SubmitButton pendingText="Thinking…">Start the debate</SubmitButton>
    </form>
  );
}

export function ContinueForm({ id }: { id: string }) {
  const [state, action] = useActionState(continueDebate.bind(null, id), undefined as DebState);
  return (
    <form action={action} className="space-y-3">
      <label htmlFor="argument" className="sr-only">Your response</label>
      <Textarea id="argument" name="argument" required dir="auto" placeholder="Respond, add data, or push back…" />
      <FormMessage state={state} />
      <SubmitButton size="sm" pendingText="Thinking…">Continue debating</SubmitButton>
    </form>
  );
}

export function CorrectionForm({ id }: { id: string }) {
  const [state, action] = useActionState(proposeCorrection.bind(null, id), undefined as DebState);
  return (
    <form action={action} className="space-y-3">
      <label htmlFor="evidence" className="text-sm">Evidence that contradicts the principle</label>
      <Textarea id="evidence" name="evidence" required minLength={20} dir="auto" placeholder="What you did, the numbers, the period, and the result." />
      <FormMessage state={state} />
      <SubmitButton size="sm" variant="secondary">Propose a correction for mentor review</SubmitButton>
    </form>
  );
}
