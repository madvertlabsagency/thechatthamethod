"use client";
import { useActionState, useState, useTransition } from "react";
import { Check, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { SubmitButton } from "@/components/ui/submit-button";
import { FormMessage } from "@/components/app/auth-shell";
import { Badge } from "@/components/ui/primitives";
import { SOURCE_TYPES } from "@/lib/knowledge/upload-meta";
import { acceptExtractedItem, rejectExtractedItem, saveManualText, updateSourceMeta, type ActionState } from "../../actions";

export function SourceMetaForm({ id, d, canEdit }: { id: string; d: Record<string, string>; canEdit: boolean }) {
  const [state, action] = useActionState(updateSourceMeta.bind(null, id), undefined as ActionState);
  return (
    <form action={action} className="grid gap-3 sm:grid-cols-2">
      <fieldset disabled={!canEdit} className="contents">
        <Field label="Title" htmlFor="title" className="sm:col-span-2"><Input id="title" name="title" defaultValue={d.title} required /></Field>
        <Field label="Source type" htmlFor="source_type"><Select id="source_type" name="source_type" defaultValue={d.source_type}>{SOURCE_TYPES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select></Field>
        <Field label="Date" htmlFor="source_date"><Input id="source_date" name="source_date" type="date" defaultValue={d.source_date} /></Field>
        <Field label="Lecture #" htmlFor="lecture_number"><Input id="lecture_number" name="lecture_number" defaultValue={d.lecture_number} /></Field>
        <Field label="Ownership" htmlFor="ownership"><Input id="ownership" name="ownership" defaultValue={d.ownership} /></Field>
        <Field label="Rights status" htmlFor="rights_status">
          <Select id="rights_status" name="rights_status" defaultValue={d.rights_status}>
            <option value="unknown">Unknown</option><option value="owned">Owned</option><option value="licensed">Licensed</option><option value="permission_recorded">Permission recorded</option>
          </Select>
        </Field>
        <Field label="Visibility" htmlFor="visibility">
          <Select id="visibility" name="visibility" defaultValue={d.visibility}>
            <option value="internal">Internal</option><option value="restricted">Restricted</option><option value="members">Members</option><option value="public">Public</option>
          </Select>
        </Field>
        <Field label="Permissions note" htmlFor="permissions_note" className="sm:col-span-2"><Input id="permissions_note" name="permissions_note" defaultValue={d.permissions_note} /></Field>
        <Field label="Description" htmlFor="description" className="sm:col-span-2"><Textarea id="description" name="description" defaultValue={d.description} /></Field>
        <div className="sm:col-span-2"><FormMessage state={state} /></div>
        {canEdit && <div><SubmitButton size="sm" pendingText="Saving…">Save metadata</SubmitButton></div>}
      </fieldset>
    </form>
  );
}

export function ManualTextForm({ sourceId, initial }: { sourceId: string; initial: string }) {
  const [state, action] = useActionState(saveManualText.bind(null, sourceId), undefined as ActionState);
  return (
    <form action={action} className="space-y-3">
      <label htmlFor="manual-text" className="sr-only">Extracted text</label>
      <Textarea id="manual-text" name="text" defaultValue={initial} dir="auto" className="min-h-[50vh] font-mono text-[12.5px]" />
      <p className="text-xs text-fg-3">Keep <code>[page N]</code> markers to preserve page references. Saving re-chunks the source{" "}and re-runs AI analysis when configured.</p>
      <FormMessage state={state} />
      <SubmitButton size="sm" pendingText="Saving…">Save corrected text</SubmitButton>
    </form>
  );
}

type Item = { id: string; item_type: string; payload: Record<string, unknown>; status: string; source_reference: string | null; duplicate_of_principle_id: string | null };

export function ExtractedItemCard({ item, canEdit }: { item: Item; canEdit: boolean }) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  const p = item.payload;
  const title = (p.title ?? p.name ?? p.question ?? p.mistake ?? p.description) as string;
  const body = (p.core_understanding ?? p.definition ?? p.answer ?? p.consequence ?? p.summary ?? p.situation ?? "") as string;
  const lists = (["applies_when", "may_not_apply_when", "warning_signs", "common_mistakes", "relevant_metrics", "steps"] as const).filter((k) => Array.isArray(p[k]) && (p[k] as string[]).length);
  return (
    <div className="rounded-lg border border-line p-4">
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone="violet">{item.item_type.replace("_", " ")}</Badge>
        {item.source_reference && <span className="text-xs text-fg-3">{item.source_reference}</span>}
        {item.duplicate_of_principle_id && <Badge tone="warning">Possible duplicate of existing principle</Badge>}
        {item.status !== "pending" && <Badge tone={item.status === "accepted" ? "success" : "neutral"}>{item.status}</Badge>}
      </div>
      <p className="mt-2 text-sm font-medium" dir="auto">{title}</p>
      {body && <p className="mt-1 text-sm text-fg-2" dir="auto">{body}</p>}
      {typeof p.source_excerpt === "string" && p.source_excerpt && <blockquote className="mt-2 border-l-2 border-line-strong pl-3 text-xs italic text-fg-2" dir="auto">{p.source_excerpt}</blockquote>}
      {lists.map((k) => (
        <div key={k} className="mt-2">
          <p className="text-[11px] uppercase tracking-wider text-fg-3">{k.replace(/_/g, " ")}</p>
          <ul className="list-disc pl-5 text-xs text-fg-2">{(p[k] as string[]).map((x, i) => <li key={i}>{x}</li>)}</ul>
        </div>
      ))}
      {Array.isArray(p.ai_diagnostic_questions) && (p.ai_diagnostic_questions as string[]).length > 0 && (
        <div className="mt-2">
          <p className="text-[11px] uppercase tracking-wider text-violet">AI-generated diagnostic extensions (kept separate)</p>
          <ul className="list-disc pl-5 text-xs text-fg-2">{(p.ai_diagnostic_questions as string[]).map((x, i) => <li key={i}>{x}</li>)}</ul>
        </div>
      )}
      {canEdit && item.status === "pending" && (
        <div className="mt-3 flex gap-2">
          <Button size="sm" disabled={pending} onClick={() => start(async () => { const r = await acceptExtractedItem(item.id); setMsg(r?.error ?? r?.ok ?? null); })}>
            <Check /> {item.item_type === "principle" ? "Create principle draft" : "Accept"}
          </Button>
          <Button size="sm" variant="ghost" disabled={pending} onClick={() => start(async () => { await rejectExtractedItem(item.id); })}><X /> Reject</Button>
        </div>
      )}
      {msg && <p className="mt-2 text-xs text-fg-2">{msg}</p>}
    </div>
  );
}
