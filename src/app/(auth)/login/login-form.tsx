"use client";
import { useActionState, useState } from "react";
import { Input, Field } from "@/components/ui/form";
import { SubmitButton } from "@/components/ui/submit-button";
import { FormMessage } from "@/components/app/auth-shell";
import { signInWithMagicLink, signInWithPassword } from "../actions";
import Link from "next/link";

export function LoginForm({ next }: { next: string }) {
  const [mode, setMode] = useState<"password" | "magic">("password");
  const [pwState, pwAction] = useActionState(signInWithPassword, undefined);
  const [mlState, mlAction] = useActionState(signInWithMagicLink, undefined);
  return (
    <div className="space-y-5">
      <div role="tablist" aria-label="Sign-in method" className="grid grid-cols-2 rounded-lg border border-line bg-bg-2 p-1 text-sm">
        {(["password", "magic"] as const).map((m) => (
          <button key={m} role="tab" aria-selected={mode === m} onClick={() => setMode(m)} className={`h-8 rounded-md transition-colors ${mode === m ? "bg-surface-2 text-fg" : "text-fg-2 hover:text-fg"}`}>
            {m === "password" ? "Password" : "Magic link"}
          </button>
        ))}
      </div>
      {mode === "password" ? (
        <form action={pwAction} className="space-y-4">
          <input type="hidden" name="next" value={next} />
          <Field label="Email" htmlFor="email"><Input id="email" name="email" type="email" autoComplete="email" required /></Field>
          <Field label="Password" htmlFor="password"><Input id="password" name="password" type="password" autoComplete="current-password" required /></Field>
          <FormMessage state={pwState} />
          <SubmitButton className="w-full" pendingText="Signing in…">Sign in</SubmitButton>
          <Link href="/forgot-password" className="block text-center text-xs text-fg-2 hover:text-fg">Password bhool gaye?</Link>
        </form>
      ) : (
        <form action={mlAction} className="space-y-4">
          <input type="hidden" name="next" value={next} />
          <Field label="Email" htmlFor="ml-email"><Input id="ml-email" name="email" type="email" autoComplete="email" required /></Field>
          <FormMessage state={mlState} />
          <SubmitButton className="w-full" pendingText="Sending…">Email me a sign-in link</SubmitButton>
        </form>
      )}
    </div>
  );
}
