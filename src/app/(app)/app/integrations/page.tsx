import { Badge, Notice, SectionTitle, Surface } from "@/components/ui/primitives";
import { IntelShell } from "@/components/intel/shell";
import { KlaviyoForm, MetaAccountForm, ShopifyConnectForm, SyncControls } from "@/components/integrations/controls";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/lib/auth/session";
import { selectBusiness } from "@/lib/intel/selection";
import { shopifyConfigured } from "@/lib/integrations/shopify";
import { metaConfigured } from "@/lib/integrations/meta";
import { encryptionConfigured } from "@/lib/integrations/crypto";
import { BRIEFING_METRIC, emailConfigured, emailProvider } from "@/lib/email/send";
import { flowCoverage } from "@/lib/integrations/klaviyo-core";
import { formatDateTime } from "@/lib/utils";

export const metadata = { title: "Integrations" };

type Row = { provider: string; status: string; account_ref: string | null; account_label: string | null; account_currency: string | null; accounts: { id: string; name: string; currency: string; active: boolean }[]; last_sync_at: string | null; last_sync_summary: Record<string, number> | null; last_error: string | null; token_expires_at: string | null };
const TONE: Record<string, "success" | "warning" | "critical" | "neutral"> = { connected: "success", needs_account: "warning", error: "critical", disconnected: "neutral" };

function Status({ r }: { r?: Row }) {
  if (!r || r.status === "disconnected") return <Badge>Not connected</Badge>;
  return <Badge tone={TONE[r.status]}>{r.status.replace("_", " ")}</Badge>;
}
function Meta({ r }: { r?: Row }) {
  if (!r || r.status === "disconnected") return null;
  return (
    <div className="mb-3 space-y-1 text-xs text-fg-2">
      {r.account_label && <p>Account: {r.account_label}{r.account_ref ? ` (${r.account_ref})` : ""}{r.account_currency ? ` · ${r.account_currency}` : ""}</p>}
      <p>Last sync: {r.last_sync_at ? formatDateTime(r.last_sync_at) : "not yet"}{r.last_sync_summary ? ` · ${Object.entries(r.last_sync_summary).map(([k, v]) => `${v} ${k.replace(/_/g, " ")}`).join(", ")}` : ""}</p>
      {r.token_expires_at && <p>Access expires {formatDateTime(r.token_expires_at)}; reconnect before then.</p>}
      {r.last_error && <p className="text-critical">Last error: {r.last_error}</p>}
    </div>
  );
}
function Missing({ items }: { items: string[] }) {
  return <Notice tone="warning" title="Not configured on the server">Add {items.map((i) => <code key={i} className="mx-0.5">{i}</code>)} in Vercel environment variables, then redeploy.</Notice>;
}

export default async function Integrations({ searchParams }: { searchParams: Promise<{ business?: string; ok?: string; error?: string }> }) {
  const sp = await searchParams;
  await requireUser("/app/integrations");
  const supabase = await createClient();
  const { businesses, current } = await selectBusiness(supabase, sp.business);
  if (!current) return <IntelShell title="Integrations" businesses={businesses} current={null} />;
  const [{ data }, { data: flows }] = await Promise.all([
    supabase.from("integrations").select("provider, status, account_ref, account_label, account_currency, accounts, last_sync_at, last_sync_summary, last_error, token_expires_at").eq("business_id", current.id),
    supabase.from("email_flows").select("name, status, trigger_type, archived").eq("business_id", current.id),
  ]);
  const by = new Map(((data ?? []) as Row[]).map((r) => [r.provider, r]));
  const shop = by.get("shopify"), meta = by.get("meta"), kl = by.get("klaviyo");
  const live = (r?: Row) => !!r && r.status !== "disconnected";
  const enc = encryptionConfigured();
  const coverage = flowCoverage((flows ?? []) as Parameters<typeof flowCoverage>[0]);

  return (
    <IntelShell title="Integrations" description="Connect live data. Everything is read-only: the app never changes your store, ads or emails." businesses={businesses} current={current} width="max-w-5xl">
      {sp.ok && <Notice tone="success" className="mb-4" title="Done">{sp.ok}</Notice>}
      {sp.error && <Notice tone="critical" className="mb-4" title="Couldn't connect">{sp.error}</Notice>}
      {!enc && <Notice tone="warning" className="mb-4" title="Token encryption not set up">Add <code>CREDENTIAL_ENCRYPTION_KEY</code> (32 random bytes, base64) in Vercel before connecting anything. Tokens are stored only in encrypted form.</Notice>}
      <div className="grid gap-5 lg:grid-cols-2">
        <Surface className="p-5">
          <SectionTitle aside={<Status r={shop} />}>Shopify</SectionTitle>
          <p className="mb-3 text-sm text-fg-2">Orders, products and stock. New and changed orders arrive by webhook within seconds; a full check also runs daily. Customer names, emails and addresses are not requested or stored.</p>
          <Meta r={shop} />
          {shop?.account_currency && shop.account_currency !== current.currency && live(shop) && <Notice tone="warning" className="mb-3" title="Currency mismatch">The store uses {shop.account_currency} but this business is set to {current.currency}. Change the business currency so analytics can add up orders.</Notice>}
          {!shopifyConfigured() ? <Missing items={["SHOPIFY_API_KEY", "SHOPIFY_API_SECRET"]} /> : live(shop) ? <SyncControls businessId={current.id} provider="shopify" /> : <ShopifyConnectForm businessId={current.id} />}
        </Surface>

        <Surface className="p-5">
          <SectionTitle aside={<Status r={meta} />}>Meta Ads</SectionTitle>
          <p className="mb-3 text-sm text-fg-2">Campaigns, ad sets, audiences, exclusions, budgets, 7-day frequency and post IDs feed the Meta Funnel Check. Read-only (<code>ads_read</code>). Syncs daily and when you press Sync.</p>
          <Meta r={meta} />
          {!metaConfigured() ? <Missing items={["META_APP_ID", "META_APP_SECRET"]} />
            : meta?.status === "needs_account" ? <MetaAccountForm businessId={current.id} accounts={meta.accounts} />
            : live(meta) ? <><SyncControls businessId={current.id} provider="meta" /><a href={`/app/meta-audit?business=${current.id}`} className="mt-3 inline-block text-sm text-cyan-300 hover:underline">Open Meta Funnel Check</a></>
            : enc && <a href={`/api/integrations/meta/start?business=${current.id}`} className="inline-flex h-9 items-center rounded-lg bg-gradient-to-r from-cyan-300 to-violet-400 px-4 text-sm font-medium text-slate-950">Connect Meta</a>}
        </Surface>

        <Surface className="p-5">
          <SectionTitle aside={<Status r={kl} />}>Klaviyo email flows</SectionTitle>
          <p className="mb-3 text-sm text-fg-2">Reads your flow names and whether each is live, then checks coverage of the main flow types. The key is stored encrypted and never shown again.</p>
          <Meta r={kl} />
          {live(kl) ? <SyncControls businessId={current.id} provider="klaviyo" /> : enc && <KlaviyoForm businessId={current.id} />}
        </Surface>

        <Surface className="p-5">
          <SectionTitle aside={<Badge tone={emailConfigured() ? "success" : "neutral"}>{emailConfigured() ? "Ready" : "Not set up"}</Badge>}>Briefing emails</SectionTitle>
          <p className="mb-3 text-sm text-fg-2">Sends your daily briefing by email after the daily server run. Turn it on per person in Daily Briefing settings.</p>
          {emailProvider() === "klaviyo" || !emailConfigured() ? (
            <p className="mb-3 text-xs text-fg-3">Provider: Klaviyo. The app records a &quot;{BRIEFING_METRIC}&quot; event for you; in Klaviyo, create a flow triggered by that metric with one email that uses <code>{"{{ event.subject }}"}</code> and <code>{"{{ event.html|safe }}"}</code>.</p>
          ) : <p className="mb-3 text-xs text-fg-3">Provider: Resend.</p>}
          {!emailConfigured() && <Missing items={["KLAVIYO_PRIVATE_KEY"]} />}
        </Surface>
      </div>

      {live(kl) && (
        <Surface className="mt-6 p-5">
          <SectionTitle>Email flow coverage</SectionTitle>
          <p className="mb-3 text-xs text-fg-3">Matched by flow name. Basis: default check, not an approved teaching. A flow that exists under a different name may show as missing.</p>
          <ul className="space-y-2">
            {coverage.map((c) => (
              <li key={c.key} className="flex flex-wrap items-start justify-between gap-2 border-b border-line pb-2 text-sm last:border-0">
                <div><p className="font-medium">{c.label}</p><p className="text-xs text-fg-3">{c.why}</p>{!!c.flows.length && <p className="text-xs text-fg-2" dir="auto">{c.flows.join(", ")}</p>}</div>
                <Badge tone={c.state === "live" ? "success" : c.state === "not_live" ? "warning" : "critical"}>{c.state === "live" ? "Live" : c.state === "not_live" ? "Exists, not live" : "Missing"}</Badge>
              </li>
            ))}
          </ul>
        </Surface>
      )}
    </IntelShell>
  );
}
