import { after, NextResponse, type NextRequest } from "next/server";
import { env } from "@/lib/env";
import { getSessionUser } from "@/lib/auth/session";
import { isValidShop, verifyQueryHmac } from "@/lib/integrations/shopify-core";
import { exchangeShopifyCode, registerShopifyWebhooks, shopInfo, syncShopify } from "@/lib/integrations/shopify";
import { consumeOAuthState, saveIntegration } from "@/lib/integrations/store";
import { audit } from "@/lib/audit";
import { log } from "@/lib/log";

export const maxDuration = 60;

export async function GET(req: NextRequest) {
  const p = req.nextUrl.searchParams;
  const go = (business: string | null, q: Record<string, string>) => NextResponse.redirect(new URL(`/app/integrations?${new URLSearchParams({ ...(business ? { business } : {}), ...q })}`, req.url));
  const user = await getSessionUser();
  if (!user) return NextResponse.redirect(new URL("/login?next=/app/integrations", req.url));
  const shop = (p.get("shop") ?? "").toLowerCase();
  if (!env().SHOPIFY_CLIENT_SECRET || !verifyQueryHmac(p, env().SHOPIFY_CLIENT_SECRET!) || !isValidShop(shop)) return go(null, { error: "Shopify response could not be verified." });
  const st = await consumeOAuthState(p.get("state") ?? "", user.id, "shopify");
  if (!st || st.shop !== shop) return go(null, { error: "This connection link expired. Start again." });
  try {
    const { access_token, scope } = await exchangeShopifyCode(shop, p.get("code") ?? "");
    const info = await shopInfo(shop, access_token);
    await saveIntegration(st.business_id, "shopify", {
      status: "connected", account_ref: shop, account_label: info.name, account_currency: info.currencyCode, scopes: scope.split(","),
      secret: access_token, connected_by: user.id, last_error: null, last_sync_at: null,
    });
    const hooks = await registerShopifyWebhooks(shop, access_token);
    await audit({ actorId: user.id, action: "integration.shopify_connected", targetType: "business", targetId: st.business_id, metadata: { shop, hooks } });
    after(async () => { await syncShopify(st.business_id); });
    return go(st.business_id, { ok: `Connected ${info.name}. First sync is running.` });
  } catch (e) {
    log("error", "shopify.connect_failed", { error: (e as Error).message });
    return go(st.business_id, { error: `Could not connect: ${(e as Error).message}` });
  }
}
