import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { createHmac, randomUUID } from "node:crypto";
import { FOUNDER, login, service } from "./helpers";

const tag = randomUUID().slice(0, 6);
const shop = `e2e-${tag}.myshopify.com`;
let bizId = "";
const secret = process.env.SHOPIFY_CLIENT_SECRET ?? process.env.SHOPIFY_API_SECRET ?? "";

test.beforeAll(async () => {
  const svc = service();
  const { data: users } = await svc.auth.admin.listUsers();
  const founder = users.users.find((u) => u.email?.toLowerCase() === FOUNDER.email.toLowerCase())!;
  const { data: prof } = await svc.from("profiles").select("active_organization_id").eq("id", founder.id).single();
  const { data: biz } = await svc.from("businesses").insert({ organization_id: prof!.active_organization_id, brand_name: `Webhook Store ${tag}`, currency: "PKR", created_by: founder.id }).select("id").single();
  bizId = biz!.id;
  await svc.from("integrations").insert({ business_id: bizId, provider: "shopify", status: "connected", account_ref: shop, account_label: "E2E shop", account_currency: "PKR" });
});
test.afterAll(async () => { await service().from("businesses").delete().eq("id", bizId); });

const order = { id: 9001, name: "#9001", created_at: "2026-12-12T10:00:00Z", updated_at: "2026-12-12T10:05:00Z", cancelled_at: null, currency: "PKR", financial_status: "paid", fulfillment_status: null,
  subtotal_price: "4000.00", total_discounts: "0.00", total_tax: "0.00", total_price: "4250.00", total_shipping_price_set: { shop_money: { amount: "250.00" } }, refunds: [],
  line_items: [{ id: 1, title: "Shilajit 20g", sku: "SH20", quantity: 2, price: "2000.00", product_id: null }], customer: { email: "buyer@example.com", first_name: "Private" } };

test("shopify webhook: verified, stored without customer data, deduplicated; bad signature rejected", async ({ request }) => {
  test.skip(!secret, "SHOPIFY_CLIENT_SECRET not set for the local server");
  const body = JSON.stringify(order);
  const sig = createHmac("sha256", secret).update(body).digest("base64");
  const headers = { "content-type": "application/json", "x-shopify-topic": "orders/create", "x-shopify-shop-domain": shop, "x-shopify-event-id": `evt-${tag}`, "x-shopify-hmac-sha256": sig };
  expect((await request.post("/api/webhooks/shopify", { data: body, headers: { ...headers, "x-shopify-hmac-sha256": "bad" } })).status()).toBe(401);
  expect((await request.post("/api/webhooks/shopify", { data: body, headers })).status()).toBe(200);
  expect((await request.post("/api/webhooks/shopify", { data: body, headers })).status()).toBe(200);
  const svc = service();
  const { data: rows } = await svc.from("orders").select("*").eq("business_id", bizId).eq("source", "shopify");
  expect(rows).toHaveLength(1);
  expect(rows![0].total_minor).toBe(425000);
  expect(JSON.stringify(rows)).not.toContain("buyer@example.com");
  const { data: ev } = await svc.from("webhook_events").select("status").eq("delivery_id", `evt-${tag}`);
  expect(ev).toEqual([{ status: "processed" }]);
});

test("integrations page shows status and honest setup notes", async ({ page }) => {
  await login(page);
  await page.goto(`/app/integrations?business=${bizId}`);
  await expect(page.getByRole("heading", { name: "Integrations" })).toBeVisible();
  await expect(page.getByText("Account: E2E shop")).toBeVisible();
  await expect(page.getByText(/Not configured on the server/).first()).toBeVisible(); // Meta keys are not set locally
  expect((await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze()).violations).toEqual([]);
  await page.screenshot({ path: "test-results/integrations.png", fullPage: true });
});
