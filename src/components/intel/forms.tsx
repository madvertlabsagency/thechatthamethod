"use client";
import { useActionState, useState, useTransition } from "react";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { SubmitButton } from "@/components/ui/submit-button";
import { Button } from "@/components/ui/button";
import { FormMessage } from "@/components/app/auth-shell";
import {
  createExperiment, createTask, generateBriefingNow, importCsv, runChecksNow, saveMetrics, savePreferences, updateExperiment, updateInventory, type IState,
} from "@/app/(app)/app/intel-actions";

export function MetricsForm({ businessId, currency, today }: { businessId: string; currency: string; today: string }) {
  const [state, action] = useActionState(saveMetrics.bind(null, businessId), undefined as IState);
  const money = [["revenue", "Revenue"], ["ad_spend", "Ad spend"], ["refunds", "Refunds"], ["cogs", "Product cost (COGS)"], ["shipping_cost", "Shipping cost"]];
  const ints = [["orders", "Orders"], ["units", "Units"], ["refund_count", "Refunded orders"], ["sessions", "Sessions"], ["new_customers", "New customers"]];
  return (
    <form action={action} className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Date" htmlFor="m-day"><Input id="m-day" name="day" type="date" defaultValue={today} max={today} required /></Field>
        {money.map(([k, l]) => <Field key={k} label={`${l} (${currency})`} htmlFor={`m-${k}`}><Input id={`m-${k}`} name={k} inputMode="decimal" placeholder="—" /></Field>)}
        {ints.map(([k, l]) => <Field key={k} label={l} htmlFor={`m-${k}`}><Input id={`m-${k}`} name={k} inputMode="numeric" placeholder="—" /></Field>)}
      </div>
      <Field label="Notes (optional)" htmlFor="m-notes"><Input id="m-notes" name="notes" /></Field>
      <p className="text-xs text-fg-3">Leave a field empty if you don&apos;t know it. Empty is not zero, so calculations skip it instead of guessing.</p>
      <FormMessage state={state} />
      <SubmitButton size="sm">Save day</SubmitButton>
    </form>
  );
}

export function CsvImportForm({ businessId, kind }: { businessId: string; kind: "metrics" | "orders" }) {
  const [state, action] = useActionState(importCsv.bind(null, businessId, kind), undefined as IState);
  return (
    <form action={action} className="space-y-3">
      <Field label={kind === "orders" ? "Orders CSV (Shopify export or order_id, date, total…)" : "Daily metrics CSV (date, revenue, orders, ad_spend…)"} htmlFor={`csv-${kind}`}>
        <Input id={`csv-${kind}`} name="file" type="file" accept=".csv,text/csv" required className="file:mr-3 file:rounded-md file:border-0 file:bg-white/10 file:px-3 file:py-1 file:text-fg" />
      </Field>
      {kind === "orders" && <p className="text-xs text-fg-3">Email, names, addresses and phone numbers in the file are ignored and never stored.</p>}
      <FormMessage state={state} />
      <SubmitButton size="sm" variant="secondary" pendingText="Importing…">Import</SubmitButton>
    </form>
  );
}

export function InventoryForm({ productId, qty, threshold }: { productId: string; qty: number | null; threshold: number | null }) {
  const [state, action] = useActionState(updateInventory.bind(null, productId), undefined as IState);
  return (
    <form action={action} className="flex flex-wrap items-end gap-2">
      <Field label="In stock" htmlFor={`q-${productId}`}><Input id={`q-${productId}`} name="inventory_quantity" inputMode="numeric" defaultValue={qty ?? ""} className="h-8 w-24" /></Field>
      <Field label="Alert below" htmlFor={`t-${productId}`}><Input id={`t-${productId}`} name="low_stock_threshold" inputMode="numeric" defaultValue={threshold ?? ""} className="h-8 w-24" /></Field>
      <SubmitButton size="sm" variant="secondary">Save</SubmitButton>
      {state?.error && <span role="alert" className="text-xs text-critical">{state.error}</span>}
      {state?.ok && <span role="status" className="text-xs text-success">{state.ok}</span>}
    </form>
  );
}

export function ActionButton({ label, run, variant = "secondary" }: { label: string; run: () => Promise<IState>; variant?: "primary" | "secondary" }) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<IState>();
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button size="sm" variant={variant} disabled={pending} onClick={() => start(async () => setMsg(await run()))}>{pending ? "Working…" : label}</Button>
      {msg?.error && <span role="alert" className="text-xs text-critical">{msg.error}</span>}
      {msg?.ok && <span role="status" className="text-xs text-success">{msg.ok}</span>}
    </div>
  );
}

export function RunChecksButton({ businessId }: { businessId: string }) {
  return <ActionButton label="Run checks now" run={() => runChecksNow(businessId)} />;
}
export function BriefingButton({ businessId }: { businessId: string }) {
  return <ActionButton label="Generate today's briefing" variant="primary" run={() => generateBriefingNow(businessId)} />;
}

export function TaskForm({ businessId }: { businessId: string }) {
  const [state, action] = useActionState(createTask.bind(null, businessId), undefined as IState);
  return (
    <form action={action} className="flex flex-wrap items-end gap-2">
      <Field label="Task" htmlFor="t-title" className="min-w-64 flex-1"><Input id="t-title" name="title" required dir="auto" /></Field>
      <Field label="Due" htmlFor="t-due"><Input id="t-due" name="due_date" type="date" /></Field>
      <SubmitButton size="sm">Add</SubmitButton>
      <FormMessage state={state} />
    </form>
  );
}

export function ExperimentForm({ businessId }: { businessId: string }) {
  const [state, action] = useActionState(createExperiment.bind(null, businessId), undefined as IState);
  return (
    <form action={action} className="grid gap-3 md:grid-cols-2">
      <Field label="Title" htmlFor="e-title" className="md:col-span-2"><Input id="e-title" name="title" required dir="auto" /></Field>
      <Field label="Hypothesis" htmlFor="e-h" className="md:col-span-2" hint="If we change X, metric Y will move because Z."><Textarea id="e-h" name="hypothesis" dir="auto" className="min-h-16" /></Field>
      <Field label="Primary metric" htmlFor="e-m"><Input id="e-m" name="metric" /></Field>
      <Field label="Baseline" htmlFor="e-b"><Input id="e-b" name="baseline" /></Field>
      <Field label="Target" htmlFor="e-t"><Input id="e-t" name="target" /></Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Start" htmlFor="e-s"><Input id="e-s" name="start_date" type="date" /></Field>
        <Field label="End" htmlFor="e-e"><Input id="e-e" name="end_date" type="date" /></Field>
      </div>
      <div className="md:col-span-2"><FormMessage state={state} /></div>
      <div><SubmitButton size="sm">Plan experiment</SubmitButton></div>
    </form>
  );
}

export function ExperimentUpdateForm({ e }: { e: { id: string; status: string; outcome: string | null; result_notes: string | null; learnings: string | null } }) {
  const [state, action] = useActionState(updateExperiment.bind(null, e.id), undefined as IState);
  return (
    <form action={action} className="grid gap-3 md:grid-cols-2">
      <Field label="Status" htmlFor={`s-${e.id}`}><Select id={`s-${e.id}`} name="status" defaultValue={e.status}>{["planned", "running", "completed", "abandoned"].map((s) => <option key={s}>{s}</option>)}</Select></Field>
      <Field label="Outcome" htmlFor={`o-${e.id}`}><Select id={`o-${e.id}`} name="outcome" defaultValue={e.outcome ?? ""}><option value="">—</option><option value="win">win</option><option value="loss">loss</option><option value="inconclusive">inconclusive</option></Select></Field>
      <Field label="Result (numbers you observed)" htmlFor={`r-${e.id}`}><Textarea id={`r-${e.id}`} name="result_notes" defaultValue={e.result_notes ?? ""} dir="auto" className="min-h-16" /></Field>
      <Field label="What you learned" htmlFor={`l-${e.id}`}><Textarea id={`l-${e.id}`} name="learnings" defaultValue={e.learnings ?? ""} dir="auto" className="min-h-16" /></Field>
      <div className="md:col-span-2 flex items-center gap-3"><SubmitButton size="sm" variant="secondary">Update</SubmitButton><FormMessage state={state} /></div>
    </form>
  );
}

export function PreferencesForm({ timezone, hour, email = false, emailAvailable = false }: { timezone: string; hour: number; email?: boolean; emailAvailable?: boolean }) {
  const [state, action] = useActionState(savePreferences, undefined as IState);
  const zones = ["Asia/Karachi", "Asia/Dubai", "Asia/Riyadh", "Europe/London", "America/New_York", "America/Chicago", "America/Los_Angeles", "Australia/Sydney", "UTC"];
  return (
    <form action={action} className="flex flex-wrap items-end gap-3">
      <Field label="Time zone" htmlFor="tz"><Select id="tz" name="timezone" defaultValue={timezone}>{[...new Set([timezone, ...zones])].map((z) => <option key={z}>{z}</option>)}</Select></Field>
      <Field label="Preferred briefing hour" htmlFor="bh"><Select id="bh" name="briefing_hour" defaultValue={String(hour)}>{Array.from({ length: 24 }, (_, h) => <option key={h} value={h}>{String(h).padStart(2, "0")}:00</option>)}</Select></Field>
      <label className="flex items-center gap-2 pb-2 text-sm"><input type="checkbox" name="briefing_email" defaultChecked={email} disabled={!emailAvailable} className="accent-cyan-400" />Email me the daily briefing{!emailAvailable && <span className="text-xs text-fg-3">(email not set up on the server)</span>}</label>
      <SubmitButton size="sm" variant="secondary">Save</SubmitButton>
      <FormMessage state={state} />
    </form>
  );
}
