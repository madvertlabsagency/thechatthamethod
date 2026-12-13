import { env } from "@/lib/env";
import { createServiceClient } from "@/lib/supabase/server";
import { isValidShop, mapRestOrder, verifyWebhookHmac } from "@/lib/integrations/shopify-core";
import { upsertShopifyOrder, upsertShopifyProduct } from "@/lib/integrations/shopify";
import { log } from "@/lib/log";

export const maxDuration = 30;

/** Shopify webhooks. Verified with the app secret (HMAC of the raw body) and deduplicated by delivery id. */
export async function POST(request: Request) {
  const secret = env().SHOPIFY_CLIENT_SECRET;
  const raw = await request.text();
  if (!secret || !verifyWebhookHmac(raw, request.headers.get("x-shopify-hmac-sha256"), secret)) return new Response("Unauthorized", { status: 401 });
  const topic = request.headers.get("x-shopify-topic") ?? "";
  const shop = (request.headers.get("x-shopify-shop-domain") ?? "").toLowerCase();
  const delivery = request.headers.get("x-shopify-event-id") ?? request.headers.get("x-shopify-webhook-id") ?? "";
  if (!isValidShop(shop) || !delivery) return new Response("Bad request", { status: 400 });

  const svc = createServiceClient();
  const { error: dup } = await svc.from("webhook_events").insert({ provider: "shopify", delivery_id: delivery, topic, shop });
  if (dup) return new Response("ok"); // already received

  const finish = (status: "processed" | "ignored" | "failed", error?: string) =>
    svc.from("webhook_events").update({ status, error: error ?? null, processed_at: new Date().toISOString() }).eq("provider", "shopify").eq("delivery_id", delivery);

  try {
    // Compliance topics: no customer personal data is stored, so there is nothing to export or erase per customer.
    if (topic === "customers/data_request" || topic === "customers/redact") { await finish("ignored"); return new Response("ok"); }
    const { data: integs } = await svc.from("integrations").select("business_id, account_currency, status").eq("provider", "shopify").eq("account_ref", shop);
    if (topic === "shop/redact") {
      for (const i of integs ?? []) {
        await svc.from("orders").delete().eq("business_id", i.business_id).eq("source", "shopify");
        await svc.from("products").delete().eq("business_id", i.business_id).eq("source", "shopify");
        await svc.from("integrations").delete().eq("business_id", i.business_id).eq("provider", "shopify");
      }
      await finish("processed");
      return new Response("ok");
    }
    const live = (integs ?? []).filter((i) => i.status !== "disconnected");
    if (!live.length) { await finish("ignored", "no connected business"); return new Response("ok"); }
    const body = JSON.parse(raw);
    for (const i of live) {
      if (topic === "app/uninstalled") {
        await svc.from("integrations").update({ status: "disconnected", secret_ciphertext: null, last_error: "App uninstalled from the store" }).eq("business_id", i.business_id).eq("provider", "shopify");
      } else if (topic === "orders/create" || topic === "orders/updated") {
        await upsertShopifyOrder(i.business_id, mapRestOrder(body));
      } else if (topic === "products/create" || topic === "products/update") {
        const v = (body.variants ?? []) as { sku: string | null; price: string; inventory_quantity: number | null }[];
        const qty = v.map((x) => x.inventory_quantity).filter((q): q is number => q != null);
        await upsertShopifyProduct(i.business_id, i.account_currency ?? "USD", { external_id: String(body.id), title: String(body.title ?? "Product"), active: body.status === "active", sku: v[0]?.sku ?? null, price: v[0]?.price ?? null, inventory: qty.length ? qty.reduce((a, b) => a + b, 0) : null });
      }
    }
    await finish("processed");
    return new Response("ok");
  } catch (e) {
    log("error", "shopify.webhook_failed", { topic, shop, error: (e as Error).message });
    await finish("failed", (e as Error).message.slice(0, 500));
    // Delete the delivery record so Shopify's retry is processed again.
    await svc.from("webhook_events").delete().eq("provider", "shopify").eq("delivery_id", delivery);
    return new Response("error", { status: 500 });
  }
}
