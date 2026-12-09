"use client";
import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/form";

/** A question the learner can copy for a live session. Nothing is sent anywhere. */
export function QuestionDraft({ initial }: { initial: string }) {
  const [text, setText] = useState(initial);
  const [copied, setCopied] = useState(false);
  return (
    <div className="space-y-2">
      <label htmlFor="q-draft" className="text-sm font-medium">Prepare a question for a live session</label>
      <Textarea id="q-draft" value={text} onChange={(e) => { setText(e.target.value); setCopied(false); }} dir="auto" className="min-h-24" />
      <div className="flex items-center gap-3">
        <Button type="button" size="sm" variant="secondary" onClick={async () => { await navigator.clipboard.writeText(text); setCopied(true); }}>{copied ? <Check /> : <Copy />}{copied ? "Copied" : "Copy"}</Button>
        <p className="text-xs text-fg-3">This is a draft for you to keep. The platform does not send it to anyone.</p>
      </div>
    </div>
  );
}
