/** Pure Shopify helpers (no I/O), unit-tested. */
import { createHmac, timingSafeEqual } from "node:crypto";

export const SHOPIFY_SCOPES = ["read_orders", "read_products", "read_inventory"];

export function isValidShop(shop: string) {
  return /^[a-z0-9][a-z0-9-]*\.myshopify\.com$/.test(shop);
}

/** Normalises "mystore", "mystore.myshopify.com" or a full URL to "mystore.myshopify.com". */
export function normaliseShop(input: string) {
  const s = input.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "");
  const shop = s.endsWith(".myshopify.com") ? s : `${s}.myshopify.com`;
  return isValidShop(shop) ? shop : null;
}

function safeEq(a: string, b: string) {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/** OAuth redirect: HMAC-SHA256 (hex) of the sorted query string without `hmac`. */
export function verifyQueryHmac(params: URLSearchParams, secret: string) {
  const hmac = params.get("hmac");
  if (!hmac) return false;
  const msg = [...params.entries()].filter(([k]) => k !== "hmac" && k !== "signature").sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => `${k}=${v}`).join("&");
  return safeEq(createHmac("sha256", secret).update(msg).digest("hex"), hmac);
}

/** Webhooks: HMAC-SHA256 (base64) of the raw body. */
export function verifyWebhookHmac(rawBody: string, header: string | null, secret: string) {
  if (!header) return false;
  return safeEq(createHmac("sha256", secret).update(rawBody, "utf8").digest("base64"), header);
}

export function toMinorUnits(amount: string | number | null | undefined, currency: string) {
  if (amount == null || amount === "") return 0;
  const zero = ["JPY", "KRW", "VND", "CLP", "ISK", "UGX", "XAF", "XOF"].includes(currency);
  return Math.round(Number(amount) * (zero ? 1 : 100));
}

const gid = (s: string | null | undefined) => (s ? s.split("/").pop()! : null);

export type MappedOrder = {
  order: {
    external_id: string; order_number: string | null; ordered_at: string; currency: string; subtotal_minor: number; discount_minor: number;
    shipping_minor: number; tax_minor: number; total_minor: number; refunded_minor: number; financial_status: string | null;
    fulfillment_status: string | null; cancelled_at: string | null; source_updated_at: string | null;
  };
  lines: { external_id: string | null; product_external_id: string | null; sku: string | null; title: string; quantity: number; unit_price_minor: number }[];
};

const FULFIL: Record<string, string> = { FULFILLED: "fulfilled", PARTIALLY_FULFILLED: "partial", UNFULFILLED: "unfulfilled", fulfilled: "fulfilled", partial: "partial" };

type Money = { shopMoney: { amount: string; currencyCode: string } } | null | undefined;
type GqlOrder = {
  id: string; name: string; createdAt: string; updatedAt: string; cancelledAt: string | null; currencyCode: string;
  displayFinancialStatus: string | null; displayFulfillmentStatus: string | null;
  subtotalPriceSet: Money; totalDiscountsSet: Money; totalShippingPriceSet: Money; totalTaxSet: Money; totalPriceSet: Money; totalRefundedSet: Money;
  lineItems: { nodes: { id: string; title: string; sku: string | null; quantity: number; originalUnitPriceSet: Money; product: { id: string } | null }[] };
};

/** GraphQL Admin API order → our row. Customer details are not requested or stored. */
export function mapGqlOrder(o: GqlOrder): MappedOrder {
  const c = o.currencyCode;
  const m = (x: Money) => toMinorUnits(x?.shopMoney.amount, c);
  return {
    order: {
      external_id: gid(o.id)!, order_number: o.name, ordered_at: o.createdAt, currency: c, subtotal_minor: m(o.subtotalPriceSet),
      discount_minor: m(o.totalDiscountsSet), shipping_minor: m(o.totalShippingPriceSet), tax_minor: m(o.totalTaxSet), total_minor: m(o.totalPriceSet),
      refunded_minor: m(o.totalRefundedSet), financial_status: o.displayFinancialStatus?.toLowerCase() ?? null,
      fulfillment_status: o.displayFulfillmentStatus ? FULFIL[o.displayFulfillmentStatus] ?? o.displayFulfillmentStatus.toLowerCase() : null,
      cancelled_at: o.cancelledAt, source_updated_at: o.updatedAt,
    },
    lines: o.lineItems.nodes.map((l) => ({ external_id: gid(l.id), product_external_id: gid(l.product?.id), sku: l.sku, title: l.title, quantity: l.quantity, unit_price_minor: m(l.originalUnitPriceSet) })),
  };
}

type RestOrder = {
  id: number; name: string; created_at: string; updated_at: string; cancelled_at: string | null; currency: string;
  financial_status: string | null; fulfillment_status: string | null; subtotal_price: string; total_discounts: string; total_tax: string; total_price: string;
  total_shipping_price_set?: { shop_money: { amount: string } };
  refunds?: { transactions?: { amount: string; kind: string; status: string }[] }[];
  line_items: { id: number; title: string; sku: string | null; quantity: number; price: string; product_id: number | null }[];
};

/** Webhook (REST JSON) order → our row. Customer, address and contact fields are ignored. */
export function mapRestOrder(o: RestOrder): MappedOrder {
  const c = o.currency;
  const refunded = (o.refunds ?? []).flatMap((r) => r.transactions ?? []).filter((t) => t.kind === "refund" && t.status === "success").reduce((a, t) => a + toMinorUnits(t.amount, c), 0);
  return {
    order: {
      external_id: String(o.id), order_number: o.name, ordered_at: o.created_at, currency: c, subtotal_minor: toMinorUnits(o.subtotal_price, c),
      discount_minor: toMinorUnits(o.total_discounts, c), shipping_minor: toMinorUnits(o.total_shipping_price_set?.shop_money.amount, c),
      tax_minor: toMinorUnits(o.total_tax, c), total_minor: toMinorUnits(o.total_price, c), refunded_minor: refunded,
      financial_status: o.financial_status, fulfillment_status: o.fulfillment_status ? FULFIL[o.fulfillment_status] ?? o.fulfillment_status : "unfulfilled",
      cancelled_at: o.cancelled_at, source_updated_at: o.updated_at,
    },
    lines: o.line_items.map((l) => ({ external_id: String(l.id), product_external_id: l.product_id ? String(l.product_id) : null, sku: l.sku, title: l.title, quantity: l.quantity, unit_price_minor: toMinorUnits(l.price, c) })),
  };
}

/** Out-of-order protection: only apply an update that is not older than what we stored. */
export function isNewer(incoming: string | null, stored: string | null) {
  if (!stored || !incoming) return true;
  return Date.parse(incoming) >= Date.parse(stored);
}
