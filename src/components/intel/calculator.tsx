"use client";
import { useState, useTransition } from "react";
import { Field, Input } from "@/components/ui/form";
import { Button } from "@/components/ui/button";
import { Surface } from "@/components/ui/primitives";
import { getTool } from "@/lib/business/tools";
import { saveCalculation, type IState } from "@/app/(app)/app/intel-actions";

export function Calculator({ toolKey, currency, businessId, initial }: { toolKey: string; currency: string; businessId: string | null; initial?: Record<string, number> }) {
  const tool = getTool(toolKey)!;
  const [vals, setVals] = useState<Record<string, string>>(() => Object.fromEntries(tool.fields.map((f) => [f.key, initial?.[f.key] != null ? String(initial[f.key]) : f.default != null ? String(f.default) : ""])));
  const [title, setTitle] = useState("");
  const [msg, setMsg] = useState<IState>();
  const [pending, start] = useTransition();
  const nums: Record<string, number> = Object.fromEntries(Object.entries(vals).filter(([, v]) => v.trim() !== "").map(([k, v]) => [k, Number(v)]));
  const result = compute(tool, nums);
  const fmt = (v: number | string | null, kind?: string) => v == null ? "—" : typeof v === "string" ? v : kind === "money" ? `${currency} ${v.toLocaleString(undefined, { maximumFractionDigits: 2 })}` : kind === "pct" ? `${v}%` : v.toLocaleString(undefined, { maximumFractionDigits: 2 });

  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <Surface className="p-5">
        <p className="mb-3 text-xs text-fg-3">Pre-filled numbers are examples. Replace them with your own.</p>
        <div className="grid gap-3 sm:grid-cols-2">
          {tool.fields.map((f) => (
            <Field key={f.key} label={`${f.label}${f.kind === "money" ? ` (${currency})` : ""}${f.optional ? " (optional)" : ""}`} htmlFor={`c-${f.key}`} hint={f.hint}>
              <Input id={`c-${f.key}`} inputMode="decimal" value={vals[f.key]} onChange={(e) => setVals((s) => ({ ...s, [f.key]: e.target.value }))} />
            </Field>
          ))}
        </div>
      </Surface>
      <Surface className="p-5" aria-live="polite">
        {"error" in result ? <p role="alert" className="text-sm text-critical">{result.error}</p> : (
          <>
            <dl className="space-y-2">
              {result.ok.outputs.map((o) => <div key={o.label} className="flex justify-between gap-3 border-b border-line pb-2"><dt className="text-sm text-fg-2">{o.label}</dt><dd className="font-display text-lg font-semibold tabular-nums">{fmt(o.value, o.kind)}</dd></div>)}
            </dl>
            <p className="mt-3 text-xs text-fg-3">Formula: {result.ok.formula}</p>
            {result.ok.notes?.filter(Boolean).map((n) => <p key={n} className="mt-1 text-xs text-fg-3">{n}</p>)}
          </>
        )}
        {businessId && (
          <div className="mt-5 flex flex-wrap items-end gap-2">
            <Field label="Scenario name" htmlFor="c-title" className="flex-1"><Input id="c-title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder={tool.title} /></Field>
            <Button size="sm" variant="secondary" disabled={pending || "error" in result} onClick={() => start(async () => setMsg(await saveCalculation(businessId, tool.key, title, currency, nums)))}>{pending ? "Saving…" : "Save scenario"}</Button>
          </div>
        )}
        {msg?.error && <p role="alert" className="mt-2 text-xs text-critical">{msg.error}</p>}
        {msg?.ok && <p role="status" className="mt-2 text-xs text-success">{msg.ok}</p>}
      </Surface>
    </div>
  );
}

function compute(tool: NonNullable<ReturnType<typeof getTool>>, nums: Record<string, number>): { ok: ReturnType<typeof tool.run> } | { error: string } {
  try {
    for (const f of tool.fields) if (!f.optional && !Number.isFinite(nums[f.key])) return { error: `${f.label} is required` };
    return { ok: tool.run(nums) };
  } catch (e) { return { error: (e as Error).message }; }
}
