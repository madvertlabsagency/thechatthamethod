"use client";
import { useState, useTransition } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Badge, Surface } from "@/components/ui/primitives";
import { Markdown } from "@/components/ui/markdown";
import { reviewCard } from "@/app/(app)/app/learning-actions";

export type SessionCard = { key: string; front: string; back: string; topic: string | null; isNew: boolean; originLabel: string; principleCode: string | null; applyHref: string };

const GRADES = [
  { g: 0, label: "Bhool gaya", hint: "10 min" },
  { g: 1, label: "Mushkil", hint: "jaldi" },
  { g: 2, label: "Theek", hint: "normal" },
  { g: 3, label: "Aasaan", hint: "der se" },
] as const;

export function FlashcardSession({ cards }: { cards: SessionCard[] }) {
  const [queue, setQueue] = useState(cards);
  const [shown, setShown] = useState(false);
  const [done, setDone] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const card = queue[0];

  function grade(g: number) {
    if (!card) return;
    start(async () => {
      const r = await reviewCard(card.key, g);
      if (r.error) { setError(r.error); return; }
      setError(null);
      setShown(false);
      setDone((d) => d + 1);
      // A forgotten card goes to the back of this session's queue.
      setQueue((q) => (g === 0 ? [...q.slice(1), q[0]] : q.slice(1)));
    });
  }

  if (!card) {
    return (
      <Surface className="p-6 text-center">
        <p className="font-medium">Session complete: {done} review(s).</p>
        <p className="mt-1 text-sm text-fg-2">Cards will come back on their next due date.</p>
      </Surface>
    );
  }
  return (
    <div className="space-y-3">
      <p className="text-xs text-fg-3" aria-live="polite">{queue.length} left in this session · {done} done</p>
      <Surface className="glass-strong p-6">
        <div className="mb-3 flex flex-wrap items-center gap-2 text-xs">
          {card.isNew && <Badge tone="indigo">New</Badge>}
          {card.topic && <Badge dir="auto">{card.topic}</Badge>}
          <span className="text-fg-3">{card.originLabel}</span>
        </div>
        <p className="font-display text-lg font-semibold" dir="auto">{card.front}</p>
        {shown ? (
          <div className="mt-4 border-t border-line pt-4 text-sm text-fg-2" dir="auto"><Markdown text={card.back} /></div>
        ) : (
          <p className="mt-4 text-sm text-fg-3">Pehle khud jawab sochein, phir dekhein.</p>
        )}
      </Surface>
      {!shown ? (
        <Button onClick={() => setShown(true)} className="w-full sm:w-auto">Jawab dikhao</Button>
      ) : (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" role="group" aria-label="How well did you remember?">
            {GRADES.map((x) => (
              <Button key={x.g} variant={x.g === 2 ? "primary" : "secondary"} disabled={pending} onClick={() => grade(x.g)}>
                {x.label} <span className="ml-1 text-[10px] opacity-70">{x.hint}</span>
              </Button>
            ))}
          </div>
          <div className="flex flex-wrap gap-3 text-sm">
            <Link href={card.applyHref} className="text-cyan-300 hover:underline">Apply to my business</Link>
            {card.principleCode && <Link href={`/app/principles/${encodeURIComponent(card.principleCode)}`} className="text-fg-2 hover:text-fg">Open principle</Link>}
          </div>
        </div>
      )}
      {error && <p role="alert" className="text-sm text-critical">{error}</p>}
    </div>
  );
}
