"use client";
import Link from "next/link";
import { useActionState } from "react";
import { AuthShell, FormMessage } from "@/components/app/auth-shell";
import { Field, Input } from "@/components/ui/form";
import { SubmitButton } from "@/components/ui/submit-button";
import { requestPasswordReset } from "../actions";

export default function ForgotPasswordPage() {
  const [state, action] = useActionState(requestPasswordReset, undefined);
  return (
    <AuthShell title="Reset password" subtitle="Apni email likhein, hum reset link bhej denge." footer={<Link className="hover:text-fg" href="/login">Back to sign in</Link>}>
      <form action={action} className="space-y-4">
        <Field label="Email" htmlFor="email"><Input id="email" name="email" type="email" autoComplete="email" required /></Field>
        <FormMessage state={state} />
        <SubmitButton className="w-full" pendingText="Sending…">Send reset link</SubmitButton>
      </form>
    </AuthShell>
  );
}
