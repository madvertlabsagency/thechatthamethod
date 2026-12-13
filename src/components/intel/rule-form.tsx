"use client";
import { useActionState } from "react";
import { Input } from "@/components/ui/form";
import { SubmitButton } from "@/components/ui/submit-button";
import { saveRule, type IState } from "@/app/(app)/app/intel-actions";

const PARAM_LABEL: Record<string, string> = {
  dropPct: "Drop %", minOrders: "Min. orders", risePoints: "Rise (points)", minRatePct: "Min. rate %", dropPoints: "Drop (points)",
  minChangePct: "Min. change %", limitMinor: "Monthly limit", defaultThreshold: "Default threshold", risePct: "Sales rise %",
  minCoverDays: "Min. days of cover", olderThanDays: "Older than (days)", maxAgeDays: "Max data age (days)",
};

export function RuleForm({ businessId, ruleKey, label, defaults, current, enabled, cooldown }: {
  businessId: string; ruleKey: string; label: string; defaults: Record<string, number>; current: Record<string, number>; enabled: boolean; cooldown: number;
}) {
  const [state, action] = useActionState(saveRule.bind(null, businessId, ruleKey), undefined as IState);
  return (
    <form action={action} className="flex flex-wrap items-end gap-3 border-b border-line py-3 last:border-0">
      <label className="flex min-w-52 flex-1 items-center gap-2 text-sm"><input type="checkbox" name="enabled" defaultChecked={enabled} className="accent-cyan-400" />{label}</label>
      {Object.entries(defaults).map(([k, d]) => (
        <label key={k} className="text-xs text-fg-3">{PARAM_LABEL[k] ?? k}
          <Input name={k} inputMode="decimal" defaultValue={current[k] ?? ""} placeholder={String(d)} className="mt-1 h-8 w-24" />
        </label>
      ))}
      <label className="text-xs text-fg-3">Repeat after (h)<Input name="cooldown_hours" inputMode="numeric" defaultValue={cooldown} className="mt-1 h-8 w-20" /></label>
      <SubmitButton size="sm" variant="secondary">Save</SubmitButton>
      {state?.error && <span role="alert" className="text-xs text-critical">{state.error}</span>}
      {state?.ok && <span role="status" className="text-xs text-success">{state.ok}</span>}
    </form>
  );
}
