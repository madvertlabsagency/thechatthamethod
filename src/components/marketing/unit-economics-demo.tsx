"use client";
import { useMemo, useState } from "react";
import { breakEvenRoas } from "@/lib/business/calculators";
import { Badge } from "@/components/ui/primitives";

const FIELDS = [
  { key: "price", label: "Selling price", step: 1 },
  { key: "productCost", label: "Product cost", step: 1 },
  { key: "shippingCost", label: "Shipping & fulfilment", step: 1 },
  { key: "paymentFeePct", label: "Payment fee %", step: 0.1 },
  { key: "returnRatePct", label: "Return rate %", step: 0.5 },
] as const;
type Key = (typeof FIELDS)[number]["key"];

/** Real, deterministic calculation running in the browser. No AI and no data leaves the page. */
export function UnitEconomicsDemo() {
  const [v, setV] = useState<Record<Key, number>>({ price: 45, productCost: 12, shippingCost: 6, paymentFeePct: 3, returnRatePct: 4 });
  const [roas, setRoas] = useState(2.2);
  const r = useMemo(() => {
    try { return breakEvenRoas(v); } catch { return null; }
  }, [v]);
  const verdict = !r ? null : r.breakEvenRoas === null ? "critical" : roas >= r.breakEvenRoas * 1.2 ? "success" : roas >= r.breakEvenRoas ? "warning" : "critical";
  return (
    <div className="grid gap-6 md:grid-cols-[1fr_1.1fr]">
      <form className="grid grid-cols-2 gap-3" onSubmit={(e) => e.preventDefault()} aria-label="Unit economics inputs (USD)">
        {FIELDS.map((f) => (
          <label key={f.key} className="flex flex-col gap-1 text-xs text-fg-2">
            {f.label}
            <input type="number" min={0} step={f.step} value={v[f.key]} onChange={(e) => setV({ ...v, [f.key]: Number(e.target.value) || 0 })}
              className="h-9 rounded-lg border border-line bg-bg-2 px-3 text-sm text-fg tabular-nums focus-visible:outline-2 focus-visible:outline-indigo" />
          </label>
        ))}
        <label className="flex flex-col gap-1 text-xs text-fg-2">
          Your current ROAS
          <input type="number" min={0} step={0.1} value={roas} onChange={(e) => setRoas(Number(e.target.value) || 0)}
            className="h-9 rounded-lg border border-line bg-bg-2 px-3 text-sm text-fg tabular-nums focus-visible:outline-2 focus-visible:outline-indigo" />
        </label>
      </form>
      <div className="rounded-xl border border-line bg-bg-2/60 p-5" aria-live="polite">
        {!r ? <p className="text-sm text-fg-2">Enter a selling price above zero.</p> : (
          <>
            <dl className="grid grid-cols-2 gap-4">
              <div><dt className="text-xs text-fg-3">Contribution margin / order</dt><dd className="text-2xl font-semibold tabular-nums">${r.contributionMarginPerOrder.toFixed(2)}</dd><dd className="text-xs text-fg-3">{r.contributionMarginPct}% of net price</dd></div>
              <div><dt className="text-xs text-fg-3">Break-even ROAS</dt><dd className="text-2xl font-semibold tabular-nums">{r.breakEvenRoas ?? "—"}</dd><dd className="text-xs text-fg-3">Max CPA ${r.maxCpa.toFixed(2)}</dd></div>
            </dl>
            <div className="mt-5 border-t border-line pt-4 text-sm leading-relaxed text-fg-2">
              {verdict === "critical" && r.breakEvenRoas === null && <p><Badge tone="critical">Stop</Badge> Every order loses money before ads. Fix price or costs before spending on traffic.</p>}
              {verdict === "critical" && r.breakEvenRoas !== null && <p><Badge tone="critical">Losing money</Badge> At ROAS {roas} you are below break-even ({r.breakEvenRoas}). Scaling now would scale losses.</p>}
              {verdict === "warning" && <p><Badge tone="warning">Thin</Badge> You are above break-even, but with little room for fixed costs, returns spikes or creative fatigue.</p>}
              {verdict === "success" && <p><Badge tone="success">Healthy margin</Badge> You have room above break-even. The next question is whether your audience and operations can absorb more spend.</p>}
              <p className="mt-3 text-xs text-fg-3">{r.formula}</p>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
