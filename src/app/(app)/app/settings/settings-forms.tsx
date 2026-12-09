"use client";
import { useActionState } from "react";
import { Field, Input, Select } from "@/components/ui/form";
import { SubmitButton } from "@/components/ui/submit-button";
import { FormMessage } from "@/components/app/auth-shell";
import { MENTOR_MODES } from "@/lib/mentor/modes";
import { deleteAccount, updateProfile } from "./actions";

export function ProfileForm({ d, timezones }: { d: { full_name: string; timezone: string; preferred_language: string; mentor_mode: string; reduced_motion: boolean }; timezones: string[] }) {
  const [state, action] = useActionState(updateProfile, undefined);
  return (
    <form action={action} className="grid gap-4 md:grid-cols-2">
      <Field label="Full name" htmlFor="full_name"><Input id="full_name" name="full_name" defaultValue={d.full_name} required /></Field>
      <Field label="Timezone" htmlFor="timezone" hint="Briefings and dates use this timezone">
        <Select id="timezone" name="timezone" defaultValue={d.timezone}>{timezones.map((t) => <option key={t}>{t}</option>)}</Select>
      </Field>
      <Field label="Mentor language" htmlFor="preferred_language">
        <Select id="preferred_language" name="preferred_language" defaultValue={d.preferred_language}>
          <option value="roman_ur">Roman Urdu + English</option>
          <option value="ur">Urdu (اردو)</option>
          <option value="en">English</option>
        </Select>
      </Field>
      <Field label="Default mentor mode" htmlFor="mentor_mode">
        <Select id="mentor_mode" name="mentor_mode" defaultValue={d.mentor_mode}>{MENTOR_MODES.map((m) => <option key={m.key} value={m.key}>{m.label}</option>)}</Select>
      </Field>
      <label className="flex items-center gap-2 text-sm text-fg-2 md:col-span-2">
        <input type="checkbox" name="reduced_motion" defaultChecked={d.reduced_motion} className="size-4 accent-indigo" /> Reduce motion in the interface
      </label>
      <div className="md:col-span-2"><FormMessage state={state} /></div>
      <div className="md:col-span-2"><SubmitButton pendingText="Saving…">Save settings</SubmitButton></div>
    </form>
  );
}

export function DeleteAccountForm() {
  const [state, action] = useActionState(deleteAccount, undefined);
  return (
    <form action={action} className="space-y-3">
      <Field label='Type "DELETE" to permanently delete your account, personal workspace, businesses and conversations' htmlFor="confirm">
        <Input id="confirm" name="confirm" autoComplete="off" />
      </Field>
      <FormMessage state={state} />
      <SubmitButton variant="danger" pendingText="Deleting…">Delete my account</SubmitButton>
    </form>
  );
}
