"use client";
import Link from "next/link";
import { useActionState } from "react";
import { AuthShell, FormMessage } from "@/components/app/auth-shell";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { SubmitButton } from "@/components/ui/submit-button";
import { joinWaitlist } from "../actions";

export default function WaitlistPage() {
  const [state, action] = useActionState(joinWaitlist, undefined);
  return (
    <AuthShell title="Join the waitlist" subtitle="Private beta mein jagah khulne par hum aap ko invite karenge." footer={<Link className="hover:text-fg" href="/login">Already invited? Sign in</Link>}>
      <form action={action} className="space-y-4">
        <Field label="Name" htmlFor="name"><Input id="name" name="name" autoComplete="name" /></Field>
        <Field label="Email" htmlFor="email"><Input id="email" name="email" type="email" autoComplete="email" required /></Field>
        <Field label="Business stage" htmlFor="stage">
          <Select id="stage" name="stage" defaultValue="">
            <option value="">Select…</option>
            <option value="idea">Idea / learning</option>
            <option value="pre_launch">Pre-launch</option>
            <option value="launched">Launched</option>
            <option value="scaling">Scaling</option>
          </Select>
        </Field>
        <Field label="What do you want help with?" htmlFor="note"><Textarea id="note" name="note" maxLength={500} /></Field>
        <FormMessage state={state} />
        <SubmitButton className="w-full" pendingText="Joining…">Join waitlist</SubmitButton>
      </form>
    </AuthShell>
  );
}
