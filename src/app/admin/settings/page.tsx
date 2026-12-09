import { Badge, Notice, PageHeader, SectionTitle, Surface } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/server";
import { hasRole, requireRole, PLATFORM_STAFF } from "@/lib/auth/session";
import { getFlags } from "@/lib/flags";
import { formatDateTime } from "@/lib/utils";
import { setFeatureFlag } from "../platform/actions";
import { PricingForm } from "../platform/forms";

export const metadata = { title: "System Settings" };

const ENV_FOR: Record<string, string> = { public_signup: "ENABLE_PUBLIC_SIGNUP", mentor_branding: "ENABLE_MENTOR_BRANDING", voice: "ENABLE_VOICE", shopify: "ENABLE_SHOPIFY" };

export default async function SettingsPage() {
  const me = await requireRole(PLATFORM_STAFF);
  const isOwner = hasRole(me, ["platform_owner"]);
  const supabase = await createClient();
  const [{ data: flags }, { data: settings }, { data: pricing }] = await Promise.all([
    supabase.from("feature_flags").select("*").order("key"),
    supabase.from("system_settings").select("*").order("key"),
    supabase.from("ai_model_pricing").select("*").order("provider"),
  ]);
  const f = await getFlags();
  return (
    <div className="mx-auto max-w-5xl px-4 py-8 md:px-8">
      <PageHeader eyebrow="Platform" title="System Settings" description="A feature is live only when its deployment variable AND its runtime flag are both on. Deployment variables are set in the hosting environment, not here." />
      <Surface className="p-5">
        <SectionTitle>Feature flags</SectionTitle>
        <ul className="divide-y divide-line text-sm">
          {(flags ?? []).map((flag) => {
            const envKey = ENV_FOR[flag.key];
            const envOn = envKey ? (f.env as Record<string, boolean>)[envKey] : true;
            return (
              <li key={flag.key} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div>
                  <p className="font-mono text-xs">{flag.key}</p>
                  <p className="text-xs text-fg-2">{flag.description}</p>
                  {envKey && <p className="mt-1 text-[11px] text-fg-3">{envKey}={String(envOn)}{!envOn && " (deployment flag off or required credentials missing)"}</p>}
                </div>
                <div className="flex items-center gap-2">
                  <Badge tone={flag.enabled && envOn ? "success" : "neutral"}>{flag.enabled && envOn ? "live" : flag.enabled ? "on, blocked by env" : "off"}</Badge>
                  {isOwner && (
                    <form action={setFeatureFlag}>
                      <input type="hidden" name="key" value={flag.key} />
                      <input type="hidden" name="enabled" value={String(!flag.enabled)} />
                      <Button size="sm" variant="secondary" type="submit">{flag.enabled ? "Turn off" : "Turn on"}</Button>
                    </form>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
        {!isOwner && <p className="mt-2 text-xs text-fg-3">Only the platform owner can change flags.</p>}
      </Surface>
      <Notice tone="neutral" className="my-5" title="Billing">Public billing is disabled in this phase by design. No payment provider is connected.</Notice>
      <Surface className="p-5">
        <SectionTitle>AI model pricing (USD per million tokens)</SectionTitle>
        <p className="mb-3 text-xs text-fg-2">Used to compute cost for budget enforcement. Keep in sync with the provider&apos;s published price list.</p>
        <div className="mb-2 grid grid-cols-[1fr_auto_auto_auto_auto] gap-2 text-[11px] text-fg-3"><span>Model</span><span className="w-24">Input</span><span className="w-24">Output</span><span className="w-24">Cache read</span><span className="w-[58px]" /></div>
        <div className="space-y-2">
          {(pricing ?? []).map((p) => isOwner ? <PricingForm key={p.model} p={{ model: p.model, input_per_mtok_usd: Number(p.input_per_mtok_usd), output_per_mtok_usd: Number(p.output_per_mtok_usd), cache_read_per_mtok_usd: Number(p.cache_read_per_mtok_usd) }} /> : (
            <p key={p.model} className="font-mono text-xs">{p.model}: {String(p.input_per_mtok_usd)} / {String(p.output_per_mtok_usd)} / {String(p.cache_read_per_mtok_usd)}</p>
          ))}
        </div>
      </Surface>
      <Surface className="mt-5 p-5">
        <SectionTitle>Limits and modes</SectionTitle>
        <ul className="space-y-2 text-sm">
          {(settings ?? []).map((s) => (
            <li key={s.key}><span className="font-mono text-xs">{s.key}</span> <code className="ml-2 text-xs text-fg-2">{JSON.stringify(s.value)}</code> <span className="text-[11px] text-fg-3">· {formatDateTime(s.updated_at)}</span></li>
          ))}
        </ul>
      </Surface>
    </div>
  );
}
