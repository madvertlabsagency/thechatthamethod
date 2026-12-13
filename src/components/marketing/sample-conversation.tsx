"use client";
import { useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Badge } from "@/components/ui/primitives";
import { cn } from "@/lib/utils";

/**
 * A SCRIPTED illustration of the interaction pattern. It is labelled as such in the UI.
 * The texts are written by the product team, are not AI output, and are not
 * statements by the mentor.
 */
const SAMPLES = [
  {
    tab: "Should I scale?",
    q: "Meri ROAS 2.4 hai, kya main budget double kar doon?",
    a: [
      "Pehle ek cheez confirm karein: aap ka break-even ROAS kya hai? Agar contribution margin $14 hai aur price $45, to break-even ROAS ~3.2 banta hai. Is hisaab se 2.4 par aap har order par paisa kho rahe hain.",
      "Budget double karne se pehle: (1) unit economics theek karein, (2) dekhein ke problem creative hai ya offer, (3) ek controlled test chalayein.",
    ],
    tags: ["Calculation", "Approved principle would be cited here", "Needs your data"],
  },
  {
    tab: "Pick a product",
    q: "I have two product ideas. How should I decide which one to test first?",
    a: [
      "Let's compare them on the same criteria rather than on excitement: margin after shipping, how easy the problem is to show in a 5-second video, competition depth, and whether a repeat purchase is likely.",
      "Tell me the price and landed cost of each and I will calculate the margin and the ad cost you can afford per sale.",
    ],
    tags: ["Framework", "Asks before assuming"],
  },
  {
    tab: "Challenge me",
    q: "Free shipping will fix my conversion rate. Agree?",
    a: [
      "Not automatically. Free shipping moves the cost into your margin, so first check whether shipping cost is actually where buyers drop off.",
      "If your checkout abandonment is high at the shipping step, test it. If people leave on the product page, the problem is elsewhere.",
    ],
    tags: ["Debate", "Evidence first"],
  },
] as const;

export function SampleConversation({ assistantName }: { assistantName: string }) {
  const [i, setI] = useState(0);
  const reduce = useReducedMotion();
  const s = SAMPLES[i];
  return (
    <div className="glass rounded-2xl border border-line p-4 md:p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div role="tablist" aria-label="Sample conversations" className="flex flex-wrap gap-1 rounded-lg bg-bg-2 p-1">
          {SAMPLES.map((x, idx) => (
            <button key={x.tab} role="tab" aria-selected={i === idx} onClick={() => setI(idx)}
              className={cn("rounded-md px-3 py-1.5 text-xs transition-colors", i === idx ? "bg-surface-2 text-fg" : "text-fg-2 hover:text-fg")}>{x.tab}</button>
          ))}
        </div>
        <Badge tone="warning">Scripted sample, not a live AI response</Badge>
      </div>
      <AnimatePresence mode="wait" initial={false}>
        <motion.div key={i} role="tabpanel" initial={reduce ? false : { opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={reduce ? undefined : { opacity: 0, y: -4 }} transition={{ duration: reduce ? 0 : 0.25 }} className="space-y-4">
          <div className="ml-auto max-w-[85%] rounded-2xl rounded-br-md bg-indigo/15 px-4 py-3 text-sm">{s.q}</div>
          <div className="max-w-[92%] space-y-2 rounded-2xl rounded-bl-md border border-line bg-surface px-4 py-3 text-sm leading-relaxed text-fg-2">
            <p className="text-xs font-medium text-fg">{assistantName}</p>
            {s.a.map((p) => <p key={p}>{p}</p>)}
            <div className="flex flex-wrap gap-1.5 pt-1">{s.tags.map((t) => <Badge key={t}>{t}</Badge>)}</div>
          </div>
        </motion.div>
      </AnimatePresence>
      <p className="mt-4 text-xs text-fg-3">In the product, answers are generated from approved knowledge and your own business data, with every source cited. When no approved teaching exists, the answer says so.</p>
    </div>
  );
}
