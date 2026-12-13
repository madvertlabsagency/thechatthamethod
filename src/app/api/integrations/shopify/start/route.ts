import { NextResponse, type NextRequest } from "next/server";
import { getSessionUser } from "@/lib/auth/session";
import { normaliseShop } from "@/lib/integrations/shopify-core";
import { shopifyAuthorizeUrl, shopifyConfigured } from "@/lib/integrations/shopify";
import { newOAuthState, userCanWrite } from "@/lib/integrations/store";
import { encryptionConfigured } from "@/lib/integrations/crypto";

export async function GET(req: NextRequest) {
  const back = (msg: string, business?: string | null) => NextResponse.redirect(new URL(`/app/integrations?${new URLSearchParams({ ...(business ? { business } : {}), error: msg })}`, req.url));
  const user = await getSessionUser();
  if (!user) return NextResponse.redirect(new URL("/login?next=/app/integrations", req.url));
  const business = req.nextUrl.searchParams.get("business");
  const shop = normaliseShop(req.nextUrl.searchParams.get("shop") ?? "");
  if (!shopifyConfigured() || !encryptionConfigured()) return back("Shopify is not configured on the server yet.", business);
  if (!business || !(await userCanWrite(business))) return back("You can't connect integrations for this business.", business);
  if (!shop) return back("Enter your store's myshopify.com address.", business);
  const state = await newOAuthState(user.id, business, "shopify", shop);
  return NextResponse.redirect(shopifyAuthorizeUrl(shop, state));
}
