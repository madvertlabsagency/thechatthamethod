"use client";
import { useActionState } from "react";
import { Input, Field } from "@/components/ui/form";
import { SubmitButton } from "@/components/ui/submit-button";
import { FormMessage } from "@/components/app/auth-shell";
import { signUp } from "../actions";

export function SignupForm({ invite, email }: { invite?: string; email?: string }) {
  const [state, action] = useActionState(signUp, undefined);
  return (
    <form action={action} className="space-y-4">
      {invite && <input type="hidden" name="invite" value={invite} />}
      <Field label="Full name" htmlFor="fullName"><Input id="fullName" name="fullName" autoComplete="name" required /></Field>
      <Field label="Email" htmlFor="email"><Input id="email" name="email" type="email" autoComplete="email" required defaultValue={email} /></Field>
      <Field label="Password" htmlFor="password" hint="Kam az kam 10 characters"><Input id="password" name="password" type="password" autoComplete="new-password" minLength={10} required /></Field>
      <FormMessage state={state} />
      <SubmitButton className="w-full" pendingText="Creating account…">Create account</SubmitButton>
      <p className="text-center text-xs text-fg-3">
        Register kar ke aap <a className="underline" href="/terms">Terms</a>, <a className="underline" href="/privacy">Privacy Policy</a> aur <a className="underline" href="/ai-disclosure">AI Disclosure</a> se agree karte hain.
      </p>
    </form>
  );
}
