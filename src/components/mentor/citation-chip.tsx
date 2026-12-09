"use client";
import { useState } from "react";
import { cn } from "@/lib/utils";

export type UICitation = {
  marker: string;
  label: string;
  title: string;
  reference: string | null;
  excerpt: string;
};

const LABELS: Record<string, string> = {
  approved_principle: "Approved Chhatta Method Principle",
  source_excerpt: "Approved Source Excerpt",
  business_data: "Your Business Data",
  documented_experience: "Documented Mentor Experience",
  ai_interpretation: "AI Interpretation",
  external_research: "External Research",
  hypothetical_example: "Hypothetical Example",
};

export function labelText(label: string) {
  return LABELS[label] ?? label;
}

export function CitationChip({ citation }: { citation?: UICitation }) {
  const [open, setOpen] = useState(false);
  if (!citation) return null;
  const tone = citation.marker.startsWith("P") ? "border-indigo/35 bg-indigo/15 text-[#c7d2fe]" : citation.marker.startsWith("B") ? "border-cyan/30 bg-cyan/10 text-cyan" : "border-violet/30 bg-violet/10 text-[#ddd6fe]";
  return (
    <span className="relative inline-block align-baseline">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        onBlur={() => setOpen(false)}
        aria-expanded={open}
        aria-label={`Source ${citation.marker}: ${citation.title}`}
        className={cn("mx-0.5 rounded border px-1 font-mono text-[10.5px] leading-4 transition-colors hover:brightness-125", tone)}
      >
        {citation.marker}
      </button>
      {open && (
        <span role="tooltip" className="glass absolute bottom-full left-1/2 z-20 mb-2 block w-72 -translate-x-1/2 rounded-lg p-3 text-left text-xs shadow-xl">
          <span className="block text-[10.5px] font-medium uppercase tracking-wider text-fg-3">{labelText(citation.label)}</span>
          <span className="mt-1 block font-medium text-fg">{citation.title}</span>
          {citation.reference && <span className="mt-0.5 block text-fg-3">{citation.reference}</span>}
          {citation.excerpt && <span className="mt-1.5 line-clamp-5 block text-fg-2">{citation.excerpt}</span>}
        </span>
      )}
    </span>
  );
}

export function SourcesList({ citations, used }: { citations: UICitation[]; used?: string[] }) {
  if (!citations.length) return null;
  const usedSet = new Set(used ?? []);
  const sorted = [...citations].sort((a, b) => Number(usedSet.has(b.marker)) - Number(usedSet.has(a.marker)));
  return (
    <details className="group mt-3 rounded-lg border border-line bg-white/[0.015] text-xs">
      <summary className="flex cursor-pointer list-none items-center justify-between px-3 py-2 text-fg-2 hover:text-fg">
        <span>
          Sources · {citations.length} retrieved{used ? `, ${usedSet.size} cited` : ""}
        </span>
        <span className="text-fg-3 group-open:rotate-180">▾</span>
      </summary>
      <ul className="space-y-2 border-t border-line px-3 py-2.5">
        {sorted.map((c) => (
          <li key={c.marker} className={cn("flex gap-2", used && !usedSet.has(c.marker) && "opacity-60")}>
            <span className="mt-px font-mono text-[10.5px] text-fg-3">[{c.marker}]</span>
            <div className="min-w-0">
              <p className="text-fg">{c.title}</p>
              <p className="text-fg-3">
                {labelText(c.label)}
                {c.reference ? ` · ${c.reference}` : ""}
              </p>
            </div>
          </li>
        ))}
      </ul>
    </details>
  );
}
