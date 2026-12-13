"use client";
import { useActionState, useState } from "react";
import { Field, Input, Select } from "@/components/ui/form";
import { SubmitButton } from "@/components/ui/submit-button";
import { FormMessage } from "@/components/app/auth-shell";
import { saveAdSet, type LState } from "@/app/(app)/app/learning-actions";

const AUDIENCES: [string, string][] = [
  ["interest", "Interest-based"], ["broad", "Broad"], ["lookalike", "Lookalike"],
  ["rt_view_content", "Retargeting: ViewContent"], ["rt_add_to_cart", "Retargeting: AddToCart"],
  ["rt_engagers", "Retargeting: FB/IG engagers"], ["rt_purchasers", "Retargeting: purchasers"], ["customer_list", "Customer list"],
];
const EXCLUDES: [string, string][] = [["view_content", "ViewContent"], ["add_to_cart", "AddToCart"], ["engagers", "Engagers"], ["purchasers", "Purchasers"], ["customer_list", "Customer list"]];

export function AdSetForm({ businessId, currency }: { businessId: string; currency: string }) {
  const [state, action] = useActionState(saveAdSet.bind(null, businessId, null), undefined as LState);
  const [aud, setAud] = useState("interest");
  return (
    <form action={action} className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <Field label="Campaign name" htmlFor="as-c"><Input id="as-c" name="campaign_name" required dir="auto" /></Field>
        <Field label="Ad set name" htmlFor="as-a"><Input id="as-a" name="ad_set_name" required dir="auto" /></Field>
        <Field label="Objective" htmlFor="as-o"><Select id="as-o" name="objective" defaultValue="sales">{["awareness", "engagement", "traffic", "leads", "sales"].map((o) => <option key={o}>{o}</option>)}</Select></Field>
        <Field label="Funnel stage" htmlFor="as-f"><Select id="as-f" name="funnel_stage" defaultValue="tof"><option value="tof">Top (TOF)</option><option value="mof">Middle / retargeting (MOF)</option><option value="bof">Bottom (BOF)</option></Select></Field>
        <Field label="Audience" htmlFor="as-t"><Select id="as-t" name="audience_type" value={aud} onChange={(e) => setAud(e.target.value)}>{AUDIENCES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select></Field>
        <Field label="Approx. audience size" htmlFor="as-s" hint="From Ads Manager, if known"><Input id="as-s" name="audience_size" inputMode="numeric" /></Field>
      </div>
      {aud === "lookalike" && (
        <div className="grid gap-3 rounded-xl border border-line p-3 sm:grid-cols-4">
          <Field label="Lookalike source" htmlFor="as-ls"><Select id="as-ls" name="lookalike_source" defaultValue="view_content"><option value="view_content">ViewContent</option><option value="add_to_cart">AddToCart</option><option value="purchase">Purchase</option><option value="engagers">Engagers</option><option value="customer_list">Customer list</option></Select></Field>
          <Field label="From %" htmlFor="as-l1"><Input id="as-l1" name="lookalike_min_pct" inputMode="decimal" placeholder="0" /></Field>
          <Field label="To %" htmlFor="as-l2"><Input id="as-l2" name="lookalike_max_pct" inputMode="decimal" placeholder="1" /></Field>
          <Field label="Source size (people)" htmlFor="as-l3"><Input id="as-l3" name="lookalike_source_size" inputMode="numeric" /></Field>
        </div>
      )}
      <fieldset>
        <legend className="mb-1 text-sm text-fg-2">Excluded audiences</legend>
        <div className="flex flex-wrap gap-3 text-sm">
          {EXCLUDES.map(([k, l]) => <label key={k} className="flex items-center gap-1.5"><input type="checkbox" name="excludes" value={k} className="accent-cyan-400" />{l}</label>)}
        </div>
      </fieldset>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Field label={`Daily budget now (${currency})`} htmlFor="as-b"><Input id="as-b" name="daily_budget" inputMode="decimal" /></Field>
        <Field label={`Budget before last change (${currency})`} htmlFor="as-pb"><Input id="as-pb" name="previous_daily_budget" inputMode="decimal" /></Field>
        <Field label="Frequency" htmlFor="as-fr"><Input id="as-fr" name="frequency" inputMode="decimal" /></Field>
        <Field label="Started on" htmlFor="as-d"><Input id="as-d" name="started_on" type="date" /></Field>
        <Field label="Post ID (if using an existing post)" htmlFor="as-p" className="sm:col-span-2"><Input id="as-p" name="post_id" /></Field>
        <Field label="Status" htmlFor="as-st"><Select id="as-st" name="status" defaultValue="active"><option value="active">active</option><option value="paused">paused</option></Select></Field>
      </div>
      <FormMessage state={state} />
      <SubmitButton size="sm">Add ad set</SubmitButton>
    </form>
  );
}
