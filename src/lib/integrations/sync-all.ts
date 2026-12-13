import "server-only";
import { createServiceClient } from "@/lib/supabase/server";
import { syncShopify } from "./shopify";
import { syncMeta } from "./meta";
import { syncKlaviyo } from "./klaviyo";

/** Daily backup sync for every connected integration (Shopify also receives webhooks in real time). */
export async function syncAllIntegrations(budgetMs: number) {
  const started = Date.now();
  const { data } = await createServiceClient().from("integrations").select("business_id, provider").in("status", ["connected", "error"]).limit(300);
  const out: { business_id: string; provider: string; result: unknown }[] = [];
  for (const i of data ?? []) {
    if (Date.now() - started > budgetMs) break;
    const fn = i.provider === "shopify" ? syncShopify : i.provider === "meta" ? syncMeta : syncKlaviyo;
    out.push({ ...i, result: await fn(i.business_id) });
  }
  return out;
}
