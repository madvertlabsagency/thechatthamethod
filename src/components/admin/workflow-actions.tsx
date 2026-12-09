"use client";
import { useState, useTransition } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/form";
import { TRANSITION_LABEL, type KnowledgeStatus } from "@/lib/knowledge/workflow";
import { transitionItem } from "@/app/admin/knowledge/actions";

const DESTRUCTIVE = new Set<KnowledgeStatus>(["rejected", "withdrawn", "retired"]);

export function WorkflowActions({ itemType, id, allowed, helper }: { itemType: "source" | "principle" | "case_study" | "framework" | "experience" | "example"; id: string; allowed: KnowledgeStatus[]; helper?: string }) {
  const [note, setNote] = useState("");
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ error?: string; ok?: string } | null>(null);
  const feedback = (
    <>
      {msg?.error && <p role="alert" className="text-sm text-critical">{msg.error}</p>}
      {msg?.ok && <p role="status" className="text-sm text-success">{msg.ok}</p>}
    </>
  );
  if (!allowed.length) return <div className="space-y-2"><p className="text-sm text-fg-3">{helper ?? "No workflow actions available for your role at this status."}</p>{feedback}</div>;
  return (
    <div className="space-y-3">
      <label htmlFor={`note-${id}`} className="sr-only">Review note</label>
      <Textarea id={`note-${id}`} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Note / correction for the record (optional)" className="min-h-16" />
      <div className="flex flex-wrap gap-2">
        {allowed.map((to) => (
          <Button
            key={to}
            size="sm"
            variant={DESTRUCTIVE.has(to) ? "danger" : to === "published" || to === "approved" ? "primary" : "secondary"}
            disabled={pending}
            onClick={() => start(async () => { setMsg(await transitionItem(itemType, id, to, note || undefined) ?? null); setNote(""); })}
          >
            {pending && <Loader2 className="animate-spin" />}
            {TRANSITION_LABEL[to] ?? to}
          </Button>
        ))}
      </div>
      {feedback}
    </div>
  );
}
