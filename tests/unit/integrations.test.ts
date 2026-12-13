import { createHmac, randomBytes } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import { isNewer, mapGqlOrder, mapRestOrder, normaliseShop, verifyQueryHmac, verifyWebhookHmac } from "@/lib/integrations/shopify-core";
import { classifyAudience, mapMetaAdSet, metaMoney, type MetaAudience } from "@/lib/integrations/meta-core";
import { flowCoverage } from "@/lib/integrations/klaviyo-core";
import { auditAdSets } from "@/lib/meta/audit";

describe("shopify core", () => {
  it("normalises shop domains and rejects others", () => {
    expect(normaliseShop("MyStore")).toBe("mystore.myshopify.com");
    expect(normaliseShop("https://mystore.myshopify.com/admin")).toBe("mystore.myshopify.com");
    expect(normaliseShop("evil.com/x.myshopify.com")).toBeNull();
    expect(normaliseShop("bad_shop!")).toBeNull();
  });
  it("verifies OAuth query and webhook HMACs", () => {
    const secret = "s3cret";
    const q = new URLSearchParams({ code: "abc", shop: "a.myshopify.com", state: "x", timestamp: "1" });
    const msg = [...q.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => `${k}=${v}`).join("&");
    q.set("hmac", createHmac("sha256", secret).update(msg).digest("hex"));
    expect(verifyQueryHmac(q, secret)).toBe(true);
    q.set("shop", "b.myshopify.com");
    expect(verifyQueryHmac(q, secret)).toBe(false);
    const body = JSON.stringify({ id: 1 });
    expect(verifyWebhookHmac(body, createHmac("sha256", secret).update(body).digest("base64"), secret)).toBe(true);
    expect(verifyWebhookHmac(body + " ", createHmac("sha256", secret).update(body).digest("base64"), secret)).toBe(false);
    expect(verifyWebhookHmac(body, null, secret)).toBe(false);
  });
  it("maps webhook orders without customer data and sums successful refunds", () => {
    const m = mapRestOrder({
      id: 5, name: "#1005", created_at: "2026-12-01T10:00:00Z", updated_at: "2026-12-02T10:00:00Z", cancelled_at: null, currency: "PKR",
      financial_status: "partially_refunded", fulfillment_status: null, subtotal_price: "5000.00", total_discounts: "0.00", total_tax: "0.00", total_price: "5250.00",
      total_shipping_price_set: { shop_money: { amount: "250.00" } },
      refunds: [{ transactions: [{ amount: "1000.00", kind: "refund", status: "success" }, { amount: "50.00", kind: "refund", status: "failure" }] }],
      line_items: [{ id: 9, title: "Shilajit 30g", sku: "SH30", quantity: 2, price: "2500.00", product_id: 77 }],
      // @ts-expect-error customer data present in real payloads must be ignored
      customer: { email: "x@y.z" },
    });
    expect(m.order.total_minor).toBe(525000);
    expect(m.order.refunded_minor).toBe(100000);
    expect(m.order.fulfillment_status).toBe("unfulfilled");
    expect(JSON.stringify(m)).not.toContain("x@y.z");
    expect(m.lines[0]).toMatchObject({ product_external_id: "77", quantity: 2, unit_price_minor: 250000 });
  });
  it("maps GraphQL orders", () => {
    const money = (a: string) => ({ shopMoney: { amount: a, currencyCode: "USD" } });
    const m = mapGqlOrder({ id: "gid://shopify/Order/42", name: "#42", createdAt: "2026-12-01T00:00:00Z", updatedAt: "2026-12-01T01:00:00Z", cancelledAt: null, currencyCode: "USD",
      displayFinancialStatus: "PAID", displayFulfillmentStatus: "FULFILLED", subtotalPriceSet: money("40"), totalDiscountsSet: money("0"), totalShippingPriceSet: money("5"),
      totalTaxSet: money("0"), totalPriceSet: money("45"), totalRefundedSet: money("0"),
      lineItems: { nodes: [{ id: "gid://shopify/LineItem/1", title: "A", sku: null, quantity: 1, originalUnitPriceSet: money("40"), product: { id: "gid://shopify/Product/3" } }] } });
    expect(m.order).toMatchObject({ external_id: "42", total_minor: 4500, fulfillment_status: "fulfilled", financial_status: "paid" });
    expect(m.lines[0].product_external_id).toBe("3");
  });
  it("ignores older updates", () => {
    expect(isNewer("2026-12-01T00:00:00Z", "2026-12-02T00:00:00Z")).toBe(false);
    expect(isNewer("2026-12-03T00:00:00Z", "2026-12-02T00:00:00Z")).toBe(true);
    expect(isNewer("2026-12-03T00:00:00Z", null)).toBe(true);
  });
});

describe("meta core", () => {
  const auds: MetaAudience[] = [
    { id: "vc", name: "VC 30d", subtype: "WEBSITE", rule: '{"event":{"eq":"ViewContent"}}', approximate_count_lower_bound: 4200 },
    { id: "atc", name: "ATC 14d", subtype: "WEBSITE", rule: '{"event":{"eq":"AddToCart"}}' },
    { id: "eng", name: "IG engagers", subtype: "ENGAGEMENT" },
    { id: "lal1", name: "LAL VC 0-1", subtype: "LOOKALIKE", lookalike_spec: { ratio: 0.01, starting_ratio: 0, origin: [{ id: "vc" }] } },
  ];
  const map = new Map(auds.map((a) => [a.id, a]));
  const base = { id: "1", name: "AS", effective_status: "ACTIVE", daily_budget: "500000", start_time: "2026-12-01T00:00:00+0500", campaign: { name: "TOF", objective: "OUTCOME_SALES" } };
  it("classifies audiences", () => {
    expect(auds.map(classifyAudience)).toEqual(["view_content", "add_to_cart", "engagers", "lookalike"]);
    expect(metaMoney("500000", "PKR")).toBe(5000);
  });
  it("maps lookalike tiers, retargeting, exclusions and budget changes", () => {
    const lal = mapMetaAdSet({ ...base, targeting: { custom_audiences: [{ id: "lal1" }], excluded_custom_audiences: [{ id: "vc" }, { id: "eng" }] } }, { audiences: map, currency: "PKR", today: "2026-12-13", stored: { daily_budget: 4000, previous_daily_budget: null, budget_changed_on: null }, insights: { frequency: "1.84", spend: "31000" } })!;
    expect(lal).toMatchObject({ audience_type: "lookalike", lookalike_source: "view_content", lookalike_min_pct: 0, lookalike_max_pct: 1, lookalike_source_size: 4200, excludes: ["view_content", "engagers"], funnel_stage: "tof", daily_budget: 5000, previous_daily_budget: 4000, budget_changed_on: "2026-12-13", frequency: 1.84 });
    const rt = mapMetaAdSet({ ...base, id: "2", targeting: { custom_audiences: [{ id: "atc" }] } }, { audiences: map, currency: "PKR", today: "2026-12-13" })!;
    expect(rt).toMatchObject({ audience_type: "rt_add_to_cart", funnel_stage: "mof" });
    const interest = mapMetaAdSet({ ...base, id: "3", targeting: { flexible_spec: [{ interests: [{ id: "6003", name: "Fitness" }] }] } }, { audiences: map, currency: "PKR", today: "2026-12-13" })!;
    expect(interest.audience_type).toBe("interest");
    expect(mapMetaAdSet({ ...base, effective_status: "DELETED" }, { audiences: map, currency: "PKR", today: "2026-12-13" })).toBeNull();
    // Synced rows flow straight into the audit: TOF excludes VC but not ATC, which is retargeted.
    const f = auditAdSets([{ ...interest, id: "i" }, { ...rt, id: "r" }]);
    expect(f.some((x) => x.key === "tof_exclusions:i")).toBe(true);
  });
});

describe("email flow coverage", () => {
  it("marks live, not-live and missing flow types", () => {
    const c = flowCoverage([
      { name: "Welcome Series", status: "live", trigger_type: "Added to List", archived: false },
      { name: "Abandoned Checkout v2", status: "draft", trigger_type: "Metric", archived: false },
      { name: "Old Winback", status: "live", trigger_type: "Metric", archived: true },
    ]);
    const s = Object.fromEntries(c.map((x) => [x.key, x.state]));
    expect(s).toMatchObject({ welcome: "live", abandoned_checkout: "not_live", winback: "missing", post_purchase: "missing" });
  });
});

describe("token encryption", () => {
  beforeAll(() => {
    Object.assign(process.env, { CREDENTIAL_ENCRYPTION_KEY: randomBytes(32).toString("base64"), NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL ?? "http://127.0.0.1:54321", NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "test-publishable", SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY ?? "test-service-role" });
  });
  it("round-trips and detects tampering", async () => {
    const { encryptSecret, decryptSecret } = await import("@/lib/integrations/crypto");
    const blob = encryptSecret("shpat_123");
    expect(blob).not.toContain("shpat_123");
    expect(decryptSecret(blob)).toBe("shpat_123");
    const parts = blob.split(".");
    parts[3] = Buffer.from("tampered").toString("base64url");
    expect(() => decryptSecret(parts.join("."))).toThrow();
  });
});
