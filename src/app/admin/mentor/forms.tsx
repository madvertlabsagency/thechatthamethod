"use client";
import { useActionState } from "react";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { SubmitButton } from "@/components/ui/submit-button";
import { FormMessage } from "@/components/app/auth-shell";
import { recordConsent, saveMentorProfile, uploadAsset, type MState } from "./actions";

export function MentorProfileForm({ d }: { d: { id?: string; display_name?: string; public_title?: string | null; short_bio?: string | null } }) {
  const [state, action] = useActionState(saveMentorProfile, undefined as MState);
  return (
    <form action={action} className="grid gap-3 md:grid-cols-2">
      <input type="hidden" name="id" value={d.id ?? ""} />
      <Field label="Display name" htmlFor="display_name"><Input id="display_name" name="display_name" defaultValue={d.display_name} required /></Field>
      <Field label="Public title" htmlFor="public_title"><Input id="public_title" name="public_title" defaultValue={d.public_title ?? ""} /></Field>
      <Field label="Short bio (approved copy only)" htmlFor="short_bio" className="md:col-span-2"><Textarea id="short_bio" name="short_bio" defaultValue={d.short_bio ?? ""} /></Field>
      <div className="md:col-span-2"><FormMessage state={state} /></div>
      <div><SubmitButton size="sm">Save profile</SubmitButton></div>
    </form>
  );
}

export function ConsentForm({ profileId }: { profileId: string }) {
  const [state, action] = useActionState(recordConsent, undefined as MState);
  return (
    <form action={action} className="grid gap-3 md:grid-cols-2">
      <input type="hidden" name="mentor_profile_id" value={profileId} />
      <Field label="Consent type" htmlFor="consent_type">
        <Select id="consent_type" name="consent_type">
          <option value="name">Use of name</option><option value="likeness">Use of likeness (portraits)</option><option value="voice">Voice replication</option>
          <option value="course_material">Course material usage</option><option value="public_copy">Public-facing copy</option><option value="public_launch">Public launch</option>
        </Select>
      </Field>
      <Field label="Decision" htmlFor="status">
        <Select id="status" name="status"><option value="granted">Granted</option><option value="withdrawn">Withdrawn</option><option value="pending">Pending</option></Select>
      </Field>
      <Field label="Scope" htmlFor="scope" className="md:col-span-2" hint="e.g. private beta only; marketing site after approval"><Input id="scope" name="scope" /></Field>
      <Field label="Evidence" htmlFor="evidence_note" className="md:col-span-2" hint="Required: what document or conversation records this decision, and when"><Textarea id="evidence_note" name="evidence_note" required minLength={10} /></Field>
      <div className="md:col-span-2"><FormMessage state={state} /></div>
      <div><SubmitButton size="sm">Record decision</SubmitButton></div>
    </form>
  );
}

export function AssetUploadForm({ profileId, state: s }: { profileId: string; state: string }) {
  const [state, action] = useActionState(uploadAsset, undefined as MState);
  return (
    <form action={action} className="flex flex-col gap-2">
      <input type="hidden" name="mentor_profile_id" value={profileId} />
      <input type="hidden" name="state" value={s} />
      <label className="sr-only" htmlFor={`file-${s}`}>Portrait for {s}</label>
      <input id={`file-${s}`} type="file" name="file" accept="image/png,image/webp" required className="text-xs text-fg-2 file:mr-2 file:rounded-md file:border file:border-line file:bg-surface-2 file:px-2 file:py-1 file:text-xs file:text-fg" />
      <SubmitButton size="sm" variant="secondary" pendingText="Uploading…">Upload / replace</SubmitButton>
      <FormMessage state={state} />
    </form>
  );
}
