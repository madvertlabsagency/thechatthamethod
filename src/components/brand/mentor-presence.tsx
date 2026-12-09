"use client";
import { AnimatePresence, motion } from "motion/react";
import { cn } from "@/lib/utils";

export type PresenceState = "welcome" | "listening" | "thinking" | "teaching" | "warning" | "appreciation" | "serious" | "business_partner";

/**
 * Mentor representation. Shows an approved portrait for the current state when branding
 * and likeness consent are recorded; otherwise a neutral AI orb. Transitions are subtle
 * cross-fades — no simulated lip movement.
 */
export function MentorPresence({
  state,
  portraits,
  name,
  size = "lg",
  className,
}: {
  state: PresenceState;
  portraits: Partial<Record<PresenceState, string>>;
  name: string;
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  const src = portraits[state] ?? portraits.welcome ?? portraits.listening;
  const dims = size === "lg" ? "h-72 w-60 md:h-80 md:w-64" : size === "md" ? "h-44 w-36" : "size-10";
  if (!src) return <NeutralOrb state={state} size={size} className={className} />;
  return (
    <div className={cn("relative", dims, className)} role="img" aria-label={`${name} — AI representation (${state.replace("_", " ")})`}>
      <div aria-hidden className="absolute inset-x-6 bottom-0 h-2/3 rounded-full bg-indigo/25 blur-3xl" />
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.img
          key={src}
          src={src}
          alt=""
          initial={{ opacity: 0, y: 6, scale: 0.985 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -4, scale: 0.99 }}
          transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
          className="absolute inset-0 h-full w-full object-contain object-bottom [mask-image:linear-gradient(to_bottom,black_75%,transparent)]"
          draggable={false}
        />
      </AnimatePresence>
    </div>
  );
}

const ORB_TONE: Record<PresenceState, string> = {
  welcome: "from-indigo via-violet to-cyan",
  listening: "from-cyan via-indigo to-violet",
  thinking: "from-violet via-indigo to-violet",
  teaching: "from-indigo via-cyan to-indigo",
  warning: "from-warning via-violet to-indigo",
  appreciation: "from-success via-cyan to-indigo",
  serious: "from-slate-500 via-indigo to-violet",
  business_partner: "from-indigo via-violet to-cyan",
};

export function NeutralOrb({ state, size = "lg", className }: { state: PresenceState; size?: "sm" | "md" | "lg"; className?: string }) {
  const dims = size === "lg" ? "size-40 md:size-48" : size === "md" ? "size-24" : "size-9";
  const busy = state === "thinking" || state === "listening";
  return (
    <div className={cn("relative grid place-items-center", dims, className)} role="img" aria-label={`AI mentor (${state.replace("_", " ")})`}>
      <motion.div
        aria-hidden
        className={cn("absolute inset-0 rounded-full bg-gradient-to-br opacity-60 blur-2xl", ORB_TONE[state])}
        animate={busy ? { scale: [1, 1.08, 1], opacity: [0.45, 0.7, 0.45] } : { scale: 1, opacity: 0.5 }}
        transition={busy ? { duration: 2.4, repeat: Infinity, ease: "easeInOut" } : { duration: 0.6 }}
      />
      <motion.div
        aria-hidden
        className={cn("relative rounded-full bg-gradient-to-br shadow-[inset_0_0_30px_rgba(255,255,255,0.18)]", ORB_TONE[state], size === "sm" ? "size-7" : "size-3/4")}
        animate={{ rotate: busy ? 360 : 0 }}
        transition={busy ? { duration: 8, repeat: Infinity, ease: "linear" } : { duration: 0.8 }}
      />
      <div aria-hidden className={cn("absolute rounded-full bg-bg/40 backdrop-blur-sm", size === "sm" ? "size-4" : "size-1/2")} />
    </div>
  );
}
