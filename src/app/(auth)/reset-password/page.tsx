"use client";
import { useActionState } from "react";
import { AuthShell, FormMessage } from "@/components/app/auth-shell";
import { Field, Input } from "@/components/ui/form";
import { SubmitButton } from "@/components/ui/submit-button";
import { updatePassword } from "../actions";

export default function ResetPasswordPage() {
  const [state, action] = useActionState(updatePassword, undefined);
  return (
    <AuthShell title="Choose a new password">
      <form action={action} className="space-y-4">
        <Field label="New password" htmlFor="password" hint="Kam az kam 10 characters"><Input id="password" name="password" type="password" autoComplete="new-password" minLength={10} required /></Field>
        <FormMessage state={state} />
        <SubmitButton className="w-full" pendingText="Saving…">Update password</SubmitButton>
      </form>
    </AuthShell>
  );
}
