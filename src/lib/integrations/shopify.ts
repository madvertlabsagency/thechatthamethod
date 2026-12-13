import "server-only";
import { env } from "@/lib/env";
import { createServiceClient } from "@/lib/supabase/server";
import { log } from "@/lib/log";
import { isNewer, mapGqlOrder, SHOPIFY_SCOPES, toMinorUnits, type MappedOrder } from "./shopify-core";
import { loadIntegration, saveIntegration } from "./store";

export function shopifyConfigured() {
  const e = env();
  return !!(e.SHOPIFY_CLIENT_ID && e.SHOPIFY_CLIENT_SECRET);
}
const version = () => env().SHOPIFY_API_VERSION || "2026-10";
const appUrl = () => env().NEXT_PUBLIC_APP_URL.replace(/\/$/, "");
export const shopifyRedirectUri = () => `${appUrl()}/api/integrations/shopify/callback`;

export function shopifyAuthorizeUrl(shop: string, state: string) {
  const q = new URLSearchParams({ client_id: env().SHOPIFY_CLIENT_ID!, scope: SHOPIFY_SCOPES.join(","), redirect_uri: shopifyRedirectUri(), state });
  return `https://${shop}/admin/oauth/authorize?${q}`;
}

export async function exchangeShopifyCode(shop: string, code: string) {
  const r = await fetch(`https://${shop}/admin/oauth/access_token`, {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ client_id: env().SHOPIFY_CLIENT_ID, client_secret: env().SHOPIFY_CLIENT_SECRET, code }),
  });
  if (!r.ok) throw new Error(`Shopify token exchange failed (${r.status})`);
  return (await r.json()) as { access_token: string; scope: string };
}

async function gql<T>(shop: string, token: string, query: string, variables: Record<string, unknown> = {}): Promise<T> {
  const r = await fetch(`https://${shop}/admin/api/${version()}/graphql.json`, {
    method: "POST", headers: { "content-type": "application/json", "X-Shopify-Access-Token": token }, body: JSON.stringify({ query, variables }),
  });
  if (r.status === 401 || r.status === 403) throw new Error("Shopify access was revoked or lacks a scope. Reconnect the store.");
  if (!r.ok) throw new Error(`Shopify API error ${r.status}`);
  const j = (await r.json()) as { data?: T; errors?: { message: string }[] };
  if (j.errors?.length) throw new Error(`Shopify: ${j.errors.map((e) => e.message).join("; ").slice(0, 300)}`);
  return j.data as T;
}

const TOPICS = ["ORDERS_CREATE", "ORDERS_UPDATED", "PRODUCTS_CREATE", "PRODUCTS_UPDATE", "APP_UNINSTALLED"];

export async function registerShopifyWebhooks(shop: string, token: string) {
  const uri = `${appUrl()}/api/webhooks/shopify`;
  const out: string[] = [];
  for (const topic of TOPICS) {
    const d = await gql<{ webhookSubscriptionCreate: { userErrors: { message: string }[] } }>(shop, token,
      `mutation($topic: WebhookSubscriptionTopic!, $sub: WebhookSubscriptionInput!) { webhookSubscriptionCreate(topic: $topic, webhookSubscription: $sub) { webhookSubscription { id } userErrors { message } } }`,
      { topic, sub: { uri, format: "JSON" } });
    const errs = d.webhookSubscriptionCreate.userErrors.map((e) => e.message);
    // "already taken" means the subscription exists, which is fine.
    out.push(errs.length && !errs.some((m) => /taken|exists/i.test(m)) ? `${topic}: ${errs.join(", ")}` : `${topic}: ok`);
  }
  return out;
}

export async function shopInfo(shop: string, token: string) {
  const d = await gql<{ shop: { name: string; currencyCode: string } }>(shop, token, `{ shop { name currencyCode } }`);
  return d.shop;
}

const MONEY = `shopMoney { amount currencyCode }`;
const ORDER_FIELDS = `id name createdAt updatedAt cancelledAt currencyCode displayFinancialStatus displayFulfillmentStatus
  subtotalPriceSet { ${MONEY} } totalDiscountsSet { ${MONEY} } totalShippingPriceSet { ${MONEY} } totalTaxSet { ${MONEY} }
  totalPriceSet { ${MONEY} } totalRefundedSet { ${MONEY} }
  lineItems(first: 100) { nodes { id title sku quantity originalUnitPriceSet { ${MONEY} } product { id } } }`;

/** Upserts one order and its lines; ignores updates older than what is stored. */
export async function upsertShopifyOrder(businessId: string, m: MappedOrder) {
  const svc = createServiceClient();
  const { data: prev } = await svc.from("orders").select("id, source_updated_at").eq("business_id", businessId).eq("source", "shopify").eq("external_id", m.order.external_id).maybeSingle();
  if (prev && !isNewer(m.order.source_updated_at, prev.source_updated_at)) return "stale";
  const { data: row, error } = await svc.from("orders").upsert({ business_id: businessId, source: "shopify", ...m.order }, { onConflict: "business_id,source,external_id" }).select("id").single();
  if (error) throw new Error(error.message);
  const pids = [...new Set(m.lines.map((l) => l.product_external_id).filter((x): x is string => !!x))];
  const { data: prods } = pids.length ? await svc.from("products").select("id, external_id").eq("business_id", businessId).eq("source", "shopify").in("external_id", pids) : { data: [] };
  const pmap = new Map((prods ?? []).map((p) => [p.external_id, p.id]));
  await svc.from("order_lines").delete().eq("order_id", row.id);
  if (m.lines.length) {
    await svc.from("order_lines").insert(m.lines.map((l) => ({
      order_id: row.id, business_id: businessId, product_id: l.product_external_id ? pmap.get(l.product_external_id) ?? null : null,
      sku: l.sku, title: l.title.slice(0, 300), quantity: Math.max(1, l.quantity), unit_price_minor: l.unit_price_minor, external_id: l.external_id,
    })));
  }
  return prev ? "updated" : "created";
}

type GqlProduct = { id: string; title: string; status: string; variants: { nodes: { sku: string | null; price: string; inventoryQuantity: number | null }[] } };

export async function upsertShopifyProduct(businessId: string, currency: string, p: { external_id: string; title: string; active: boolean; sku: string | null; price: string | null; inventory: number | null }) {
  const svc = createServiceClient();
  const { error } = await svc.from("products").upsert({
    business_id: businessId, source: "shopify", external_id: p.external_id, name: p.title.slice(0, 200), sku: p.sku, currency,
    price_minor: p.price != null ? toMinorUnits(p.price, currency) : null, inventory_quantity: p.inventory, is_active: p.active, updated_at: new Date().toISOString(),
  }, { onConflict: "business_id,source,external_id" });
  if (error) throw new Error(error.message);
}

/** Pulls products, then orders updated since the last sync (first sync: last 60 days). */
export async function syncShopify(businessId: string) {
  const integ = await loadIntegration(businessId, "shopify");
  if (!integ || integ.status === "disconnected" || !integ.secret || !integ.account_ref) return { skipped: "not connected" };
  const shop = integ.account_ref, token = integ.secret, currency = integ.account_currency ?? "USD";
  const started = new Date().toISOString();
  const counts = { products: 0, created: 0, updated: 0, stale: 0 };
  try {
    let after: string | null = null;
    do {
      const d: { products: { nodes: GqlProduct[]; pageInfo: { hasNextPage: boolean; endCursor: string | null } } } = await gql(shop, token,
        `query($after: String) { products(first: 100, after: $after) { nodes { id title status variants(first: 100) { nodes { sku price inventoryQuantity } } } pageInfo { hasNextPage endCursor } } }`, { after });
      for (const p of d.products.nodes) {
        const qty = p.variants.nodes.map((v) => v.inventoryQuantity).filter((q): q is number => q != null);
        await upsertShopifyProduct(businessId, currency, { external_id: p.id.split("/").pop()!, title: p.title, active: p.status === "ACTIVE", sku: p.variants.nodes[0]?.sku ?? null, price: p.variants.nodes[0]?.price ?? null, inventory: qty.length ? qty.reduce((a, b) => a + b, 0) : null });
        counts.products++;
      }
      after = d.products.pageInfo.hasNextPage ? d.products.pageInfo.endCursor : null;
    } while (after);

    const since = (integ.last_sync_at as string | null) ?? new Date(Date.now() - 60 * 86_400_000).toISOString();
    let cursor: string | null = null;
    let pages = 0;
    do {
      const d: { orders: { nodes: Parameters<typeof mapGqlOrder>[0][]; pageInfo: { hasNextPage: boolean; endCursor: string | null } } } = await gql(shop, token,
        `query($after: String, $q: String) { orders(first: 100, after: $after, query: $q, sortKey: UPDATED_AT) { nodes { ${ORDER_FIELDS} } pageInfo { hasNextPage endCursor } } }`,
        { after: cursor, q: `updated_at:>='${since}'` });
      for (const o of d.orders.nodes) counts[(await upsertShopifyOrder(businessId, mapGqlOrder(o))) as "created" | "updated" | "stale"]++;
      cursor = d.orders.pageInfo.hasNextPage ? d.orders.pageInfo.endCursor : null;
    } while (cursor && ++pages < 50);
    await saveIntegration(businessId, "shopify", { status: "connected", last_sync_at: started, last_sync_summary: counts, last_error: null });
    return counts;
  } catch (e) {
    const msg = (e as Error).message;
    log("error", "shopify.sync_failed", { businessId, error: msg });
    await saveIntegration(businessId, "shopify", { status: "error", last_error: msg.slice(0, 500) });
    return { error: msg };
  }
}
