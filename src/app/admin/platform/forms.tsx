"use client";
import { useActionState, useState } from "react";
import { Input, Select } from "@/components/ui/form";
import { SubmitButton } from "@/components/ui/submit-button";
import { Button } from "@/components/ui/button";
import { FormMessage } from "@/components/app/auth-shell";
import { createInvitation, setPlatformRole, updateBudget, updatePricing, type PState } from "./actions";

export function RoleForm({ userId, roles }: { userId: string; roles: string[] }) {
  const [state, action] = useActionState(setPlatformRole, undefined as PState);
  const [role, setRole] = useState("knowledge_editor");
  const has = roles.includes(role);
  return (
    <form action={action} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="user_id" value={userId} />
      <input type="hidden" name="op" value={has ? "revoke" : "grant"} />
      <label className="sr-only" htmlFor={`role-${userId}`}>Role</label>
      <Select id={`role-${userId}`} name="role" value={role} onChange={(e) => setRole(e.target.value)} className="h-8 w-44 text-xs">
        <option value="knowledge_editor">knowledge_editor</option><option value="mentor_reviewer">mentor_reviewer</option>
        <option value="platform_admin">platform_admin</option><option value="platform_owner">platform_owner</option>
      </Select>
      <SubmitButton size="sm" variant={has ? "danger" : "secondary"}>{has ? "Revoke" : "Grant"}</SubmitButton>
      <FormMessage state={state} />
    </form>
  );
}

export function InviteForm({ email = "", waitlistId = "", compact = false }: { email?: string; waitlistId?: string; compact?: boolean }) {
  const [state, action] = useActionState(createInvitation, undefined as PState);
  const [copied, setCopied] = useState(false);
  return (
    <form action={action} className="flex flex-col gap-2">
      <input type="hidden" name="waitlist_id" value={waitlistId} />
      {compact ? <input type="hidden" name="email" value={email} /> : (
        <div className="flex gap-2">
          <label className="sr-only" htmlFor="invite-email">Email</label>
          <Input id="invite-email" type="email" name="email" placeholder="founder@example.com" required defaultValue={email} />
          <SubmitButton size="sm">Create invite</SubmitButton>
        </div>
      )}
      {compact && <SubmitButton size="sm" variant="secondary">Invite</SubmitButton>}
      <FormMessage state={state} />
      {state?.link && (
        <div className="flex items-center gap-2">
          <code className="min-w-0 flex-1 truncate rounded bg-bg-2 px-2 py-1 text-[11px]">{state.link}</code>
          <Button type="button" size="sm" variant="ghost" onClick={() => { navigator.clipboard.writeText(state.link!); setCopied(true); }}>{copied ? "Copied" : "Copy"}</Button>
        </div>
      )}
    </form>
  );
}

export function BudgetForm({ scope, valueUsd }: { scope: string; valueUsd: number }) {
  const [state, action] = useActionState(updateBudget, undefined as PState);
  return (
    <form action={action} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="scope" value={scope} />
      <label className="sr-only" htmlFor={`b-${scope}`}>Limit in USD</label>
      <span className="text-fg-3">$</span>
      <Input id={`b-${scope}`} name="limit_usd" type="number" step="0.01" min="0" defaultValue={valueUsd} className="h-8 w-28" />
      <SubmitButton size="sm" variant="secondary">Save</SubmitButton>
      <FormMessage state={state} />
    </form>
  );
}

export function PricingForm({ p }: { p: { model: string; input_per_mtok_usd: number; output_per_mtok_usd: number; cache_read_per_mtok_usd: number } }) {
  const [state, action] = useActionState(updatePricing, undefined as PState);
  return (
    <form action={action} className="grid grid-cols-[1fr_auto_auto_auto_auto] items-center gap-2 text-sm">
      <input type="hidden" name="model" value={p.model} />
      <span className="truncate font-mono text-xs">{p.model}</span>
      {(["input_per_mtok_usd", "output_per_mtok_usd", "cache_read_per_mtok_usd"] as const).map((k) => (
        <Input key={k} aria-label={`${p.model} ${k}`} name={k} type="number" step="0.0001" min="0" defaultValue={p[k]} className="h-8 w-24" />
      ))}
      <SubmitButton size="sm" variant="secondary">Save</SubmitButton>
      <div className="col-span-5"><FormMessage state={state} /></div>
    </form>
  );
}
