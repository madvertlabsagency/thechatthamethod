import { after, NextResponse, type NextRequest } from "next/server";
import { getSessionUser } from "@/lib/auth/session";
import { exchangeMetaCode, listAdAccounts, META_SCOPES, syncMeta } from "@/lib/integrations/meta";
import { consumeOAuthState, saveIntegration } from "@/lib/integrations/store";
import { audit } from "@/lib/audit";
import { log } from "@/lib/log";

export const maxDuration = 60;

export async function GET(req: NextRequest) {
  const p = req.nextUrl.searchParams;
  const go = (business: string | null, q: Record<string, string>) => NextResponse.redirect(new URL(`/app/integrations?${new URLSearchParams({ ...(business ? { business } : {}), ...q })}`, req.url));
  const user = await getSessionUser();
  if (!user) return NextResponse.redirect(new URL("/login?next=/app/integrations", req.url));
  const st = await consumeOAuthState(p.get("state") ?? "", user.id, "meta");
  if (!st) return go(null, { error: "This connection link expired. Start again." });
  if (p.get("error")) return go(st.business_id, { error: "Meta connection was cancelled." });
  try {
    const { token, expiresAt } = await exchangeMetaCode(p.get("code") ?? "");
    const accounts = await listAdAccounts(token);
    const only = accounts.length === 1 ? accounts[0] : null;
    await saveIntegration(st.business_id, "meta", {
      status: only ? "connected" : "needs_account", account_ref: only?.id ?? null, account_label: only?.name ?? null, account_currency: only?.currency ?? null,
      accounts, scopes: META_SCOPES, secret: token, token_expires_at: expiresAt, connected_by: user.id, last_error: null, last_sync_at: null,
    });
    await audit({ actorId: user.id, action: "integration.meta_connected", targetType: "business", targetId: st.business_id, metadata: { accounts: accounts.length } });
    if (only) after(async () => { await syncMeta(st.business_id); });
    return go(st.business_id, { ok: only ? `Connected ${only.name}. Sync is running.` : `Connected. Choose which of your ${accounts.length} ad accounts to use.` });
  } catch (e) {
    log("error", "meta.connect_failed", { error: (e as Error).message });
    return go(st.business_id, { error: `Could not connect Meta: ${(e as Error).message}` });
  }
}
