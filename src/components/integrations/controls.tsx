"use client";
import { useActionState, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/form";
import { SubmitButton } from "@/components/ui/submit-button";
import { FormMessage } from "@/components/app/auth-shell";
import { chooseMetaAccount, connectKlaviyo, disconnect, syncNow, type GState } from "@/app/(app)/app/integrations/actions";

type P = "shopify" | "meta" | "klaviyo";

export function SyncControls({ businessId, provider }: { businessId: string; provider: P }) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<GState>();
  const [confirm, setConfirm] = useState(false);
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="secondary" disabled={pending} onClick={() => start(async () => setMsg(await syncNow(businessId, provider)))}>{pending ? "Working…" : "Sync now"}</Button>
        {!confirm ? <Button size="sm" variant="outline" onClick={() => setConfirm(true)}>Disconnect</Button>
          : <Button size="sm" variant="outline" disabled={pending} onClick={() => start(async () => { setMsg(await disconnect(businessId, provider)); setConfirm(false); })}>Confirm disconnect</Button>}
      </div>
      {msg?.error && <p role="alert" className="text-xs text-critical">{msg.error}</p>}
      {msg?.ok && <p role="status" className="text-xs text-success">{msg.ok}</p>}
    </div>
  );
}

export function ShopifyConnectForm({ businessId }: { businessId: string }) {
  return (
    <form action="/api/integrations/shopify/start" method="get" className="flex flex-wrap items-end gap-2">
      <input type="hidden" name="business" value={businessId} />
      <Field label="Store address" htmlFor="shop" className="min-w-56 flex-1"><Input id="shop" name="shop" placeholder="yourstore.myshopify.com" required /></Field>
      <Button type="submit" size="sm">Connect Shopify</Button>
    </form>
  );
}

export function MetaAccountForm({ businessId, accounts }: { businessId: string; accounts: { id: string; name: string; currency: string; active: boolean }[] }) {
  const [state, action] = useActionState(chooseMetaAccount.bind(null, businessId), undefined as GState);
  return (
    <form action={action} className="flex flex-wrap items-end gap-2">
      <Field label="Ad account" htmlFor="acct" className="min-w-56 flex-1">
        <Select id="acct" name="account">{accounts.map((a) => <option key={a.id} value={a.id}>{a.name} ({a.currency}){a.active ? "" : " (inactive)"}</option>)}</Select>
      </Field>
      <SubmitButton size="sm">Use this account</SubmitButton>
      <FormMessage state={state} />
    </form>
  );
}

export function KlaviyoForm({ businessId }: { businessId: string }) {
  const [state, action] = useActionState(connectKlaviyo.bind(null, businessId), undefined as GState);
  return (
    <form action={action} className="space-y-2">
      <Field label="Klaviyo private API key (read-only, flows:read)" htmlFor="kkey"><Input id="kkey" name="key" type="password" autoComplete="off" placeholder="pk_…" required /></Field>
      <FormMessage state={state} />
      <SubmitButton size="sm">Connect Klaviyo</SubmitButton>
    </form>
  );
}
