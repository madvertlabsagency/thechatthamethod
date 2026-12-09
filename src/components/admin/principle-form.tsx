"use client";
import { useActionState } from "react";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { SubmitButton } from "@/components/ui/submit-button";
import { FormMessage } from "@/components/app/auth-shell";
import { Surface } from "@/components/ui/primitives";
import { LIST_FIELDS, PRINCIPLE_KINDS } from "@/lib/knowledge/principle-schema";
import type { PState } from "@/app/admin/principles/actions";

type D = Record<string, string | string[] | boolean | null | undefined>;

export function PrincipleForm({ action, d, sources, isNew, readOnly }: {
  action: (s: PState, f: FormData) => Promise<PState>; d: D; sources: { id: string; title: string }[]; isNew?: boolean; readOnly?: boolean;
}) {
  const [state, formAction] = useActionState(action, undefined);
  const s = (k: string) => (d[k] as string | null | undefined) ?? "";
  const l = (k: string) => ((d[k] as string[] | undefined) ?? []).join("\n");
  return (
    <form action={formAction} className="space-y-5">
      <fieldset disabled={readOnly} className="space-y-5">
        <Surface className="grid gap-4 p-5 md:grid-cols-2">
          {isNew && <Field label="Principle ID" htmlFor="code" hint="Leave blank to auto-generate, e.g. META-SCALE-001"><Input id="code" name="code" placeholder="META-SCALE-001" /></Field>}
          <Field label="Title" htmlFor="title" className={isNew ? "" : "md:col-span-2"}><Input id="title" name="title" defaultValue={s("title")} required /></Field>
          <Field label="Category" htmlFor="category"><Input id="category" name="category" defaultValue={s("category")} required placeholder="e.g. Meta Ads" /></Field>
          <Field label="Subcategory" htmlFor="subcategory"><Input id="subcategory" name="subcategory" defaultValue={s("subcategory")} placeholder="e.g. Scaling" /></Field>
          <Field label="Knowledge type" htmlFor="kind">
            <Select id="kind" name="kind" defaultValue={s("kind") || "conditional_rule"}>{PRINCIPLE_KINDS.map(([k, label]) => <option key={k} value={k}>{label}</option>)}</Select>
          </Field>
          <Field label="Visibility" htmlFor="visibility">
            <Select id="visibility" name="visibility" defaultValue={s("visibility") || "members"}>
              <option value="members">Members</option><option value="public">Public</option><option value="restricted">Restricted</option><option value="internal">Internal</option>
            </Select>
          </Field>
          <Field label="Valid until" htmlFor="valid_until" hint="For time-sensitive recommendations"><Input id="valid_until" name="valid_until" type="date" defaultValue={s("valid_until")} /></Field>
        </Surface>
        <Surface className="grid gap-4 p-5 md:grid-cols-2">
          <Field label="Original source" htmlFor="original_source_id">
            <Select id="original_source_id" name="original_source_id" defaultValue={s("original_source_id")}>
              <option value="">None / founder recollection</option>
              {sources.map((x) => <option key={x.id} value={x.id}>{x.title}</option>)}
            </Select>
          </Field>
          <Field label="Source description" htmlFor="source_description" hint='e.g. "Founder-provided recollection of an advanced lecture"'><Input id="source_description" name="source_description" defaultValue={s("source_description")} /></Field>
          <Field label="Page number or timestamp" htmlFor="source_reference"><Input id="source_reference" name="source_reference" defaultValue={s("source_reference")} /></Field>
          <label className="flex items-center gap-2 self-end pb-2 text-sm text-fg-2"><input type="checkbox" name="quote_authorized" defaultChecked={Boolean(d.quote_authorized)} className="size-4 accent-indigo" /> Quotation authorized for display</label>
          <Field label="Source quotation / transcript excerpt" htmlFor="source_quote" className="md:col-span-2"><Textarea id="source_quote" name="source_quote" defaultValue={s("source_quote")} dir="auto" /></Field>
        </Surface>
        <Surface className="grid gap-4 p-5">
          <Field label="Simplified explanation (core understanding)" htmlFor="simplified_explanation"><Textarea id="simplified_explanation" name="simplified_explanation" defaultValue={s("simplified_explanation")} dir="auto" required /></Field>
          <Field label="Detailed explanation" htmlFor="detailed_explanation"><Textarea id="detailed_explanation" name="detailed_explanation" defaultValue={s("detailed_explanation")} className="min-h-32" dir="auto" /></Field>
          <Field label="Business reasoning" htmlFor="business_reasoning"><Textarea id="business_reasoning" name="business_reasoning" defaultValue={s("business_reasoning")} dir="auto" /></Field>
        </Surface>
        <Surface className="grid gap-4 p-5 md:grid-cols-2">
          {LIST_FIELDS.map(([k, label]) => (
            <Field key={k} label={label} htmlFor={k} hint="One per line">
              <Textarea id={k} name={k} defaultValue={l(k)} dir="auto" className={k === "ai_diagnostic_extensions" ? "border-violet/30" : undefined} />
            </Field>
          ))}
        </Surface>
      </fieldset>
      <FormMessage state={state} />
      {!readOnly && <div className="flex justify-end"><SubmitButton pendingText="Saving…">{isNew ? "Create draft" : "Save changes"}</SubmitButton></div>}
    </form>
  );
}
