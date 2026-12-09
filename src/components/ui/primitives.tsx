import * as React from "react";
import { cn } from "@/lib/utils";

export function Surface({ className, ...p }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("rounded-xl border border-line bg-surface/70", className)} {...p} />;
}

const tones = {
  neutral: "bg-white/[0.04] text-fg-2 border-line",
  indigo: "bg-indigo/12 text-[#a5b4fc] border-indigo/25",
  violet: "bg-violet/12 text-[#c4b5fd] border-violet/25",
  cyan: "bg-cyan/10 text-cyan border-cyan/25",
  success: "bg-success/10 text-success border-success/25",
  warning: "bg-warning/10 text-warning border-warning/25",
  critical: "bg-critical/10 text-critical border-critical/25",
} as const;
export type Tone = keyof typeof tones;

export function Badge({ tone = "neutral", className, ...p }: React.HTMLAttributes<HTMLSpanElement> & { tone?: Tone }) {
  return <span className={cn("inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[11px] font-medium leading-4", tones[tone], className)} {...p} />;
}

export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cn("skeleton rounded-md", className)} />;
}

export function PageHeader({ title, description, actions, eyebrow }: { title: string; description?: React.ReactNode; actions?: React.ReactNode; eyebrow?: string }) {
  return (
    <div className="mb-8 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
      <div>
        {eyebrow && <p className="mb-1.5 text-xs font-medium uppercase tracking-[0.14em] text-fg-3">{eyebrow}</p>}
        <h1 className="text-2xl font-semibold tracking-tight text-fg">{title}</h1>
        {description && <div className="mt-1.5 max-w-2xl text-sm text-fg-2">{description}</div>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function EmptyState({ icon, title, children, action }: { icon?: React.ReactNode; title: string; children?: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-line px-6 py-12 text-center">
      {icon && <div className="mb-4 grid size-11 place-items-center rounded-xl border border-line bg-surface-2 text-fg-2 [&_svg]:size-5">{icon}</div>}
      <p className="text-sm font-medium text-fg">{title}</p>
      {children && <div className="mt-1.5 max-w-md text-sm text-fg-2">{children}</div>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function SectionTitle({ children, aside }: { children: React.ReactNode; aside?: React.ReactNode }) {
  return (
    <div className="mb-3 flex items-center justify-between">
      <h2 className="text-[13px] font-medium uppercase tracking-[0.12em] text-fg-3">{children}</h2>
      {aside}
    </div>
  );
}

export function Notice({ tone = "neutral", title, children, className }: { tone?: "neutral" | "warning" | "critical" | "success" | "indigo"; title?: string; children: React.ReactNode; className?: string }) {
  const map = {
    neutral: "border-line bg-white/[0.02]",
    indigo: "border-indigo/25 bg-indigo/[0.06]",
    warning: "border-warning/25 bg-warning/[0.06]",
    critical: "border-critical/25 bg-critical/[0.06]",
    success: "border-success/25 bg-success/[0.06]",
  };
  return (
    <div role={tone === "critical" ? "alert" : "note"} className={cn("rounded-lg border px-4 py-3 text-sm text-fg-2", map[tone], className)}>
      {title && <p className="mb-0.5 font-medium text-fg">{title}</p>}
      {children}
    </div>
  );
}

export function Stat({ label, value, hint }: { label: string; value: React.ReactNode; hint?: string }) {
  return (
    <div>
      <p className="text-xs text-fg-3">{label}</p>
      <p className="mt-1 text-xl font-semibold tabular-nums tracking-tight">{value}</p>
      {hint && <p className="mt-0.5 text-xs text-fg-3">{hint}</p>}
    </div>
  );
}
