"use client";
import { useActionState, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/form";
import { SubmitButton } from "@/components/ui/submit-button";
import { FormMessage } from "@/components/app/auth-shell";
import { addFlashcard, makeFlashcards, type ActionState } from "../../actions";

export function MakeFlashcardsButton({ sourceId }: { sourceId: string }) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<ActionState>();
  return (
    <div className="space-y-2">
      <Button size="sm" variant="secondary" disabled={pending} onClick={() => start(async () => setMsg(await makeFlashcards(sourceId)))}>{pending ? "Creating…" : "Create flashcards from extraction"}</Button>
      {msg?.error && <p role="alert" className="text-xs text-critical">{msg.error}</p>}
      {msg?.ok && <p role="status" className="text-xs text-success">{msg.ok}</p>}
    </div>
  );
}

export function AddFlashcardForm({ sourceId }: { sourceId: string }) {
  const [state, action] = useActionState(addFlashcard.bind(null, sourceId), undefined as ActionState);
  return (
    <form action={action} className="space-y-2">
      <Field label="Question (front)" htmlFor="fc-front"><Input id="fc-front" name="front" dir="auto" required /></Field>
      <Field label="Answer (back)" htmlFor="fc-back"><Textarea id="fc-back" name="back" dir="auto" required className="min-h-16" /></Field>
      <FormMessage state={state} />
      <SubmitButton size="sm" variant="secondary">Add card</SubmitButton>
    </form>
  );
}
