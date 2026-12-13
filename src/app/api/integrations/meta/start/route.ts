import { NextResponse, type NextRequest } from "next/server";
import { getSessionUser } from "@/lib/auth/session";
import { metaAuthorizeUrl, metaConfigured } from "@/lib/integrations/meta";
import { newOAuthState, userCanWrite } from "@/lib/integrations/store";
import { encryptionConfigured } from "@/lib/integrations/crypto";

export async function GET(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) return NextResponse.redirect(new URL("/login?next=/app/integrations", req.url));
  const business = req.nextUrl.searchParams.get("business");
  const back = (error: string) => NextResponse.redirect(new URL(`/app/integrations?${new URLSearchParams({ ...(business ? { business } : {}), error })}`, req.url));
  if (!metaConfigured() || !encryptionConfigured()) return back("Meta is not configured on the server yet.");
  if (!business || !(await userCanWrite(business))) return back("You can't connect integrations for this business.");
  return NextResponse.redirect(metaAuthorizeUrl(await newOAuthState(user.id, business, "meta")));
}
