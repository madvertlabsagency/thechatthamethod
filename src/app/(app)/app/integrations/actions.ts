"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/auth/session";
import { loadIntegration, saveIntegration, userCanWrite, type Provider } from "@/lib/integrations/store";
import { syncShopify } from "@/lib/integrations/shopify";
import { syncMeta } from "@/lib/integrations/meta";
import { syncKlaviyo, testKlaviyoKey } from "@/lib/integrations/klaviyo";
import { encryptionConfigured } from "@/lib/integrations/crypto";
import { runMonitoring } from "@/lib/intel/engine";
import { audit } from "@/lib/audit";

export type GState = { error?: string; ok?: string } | undefined;
const uuid = z.string().uuid();
const provider = z.enum(["shopify", "meta", "klaviyo"]);

async function guard(businessId: string) {
  const user = await requireUser();
  const id = uuid.parse(businessId);
  if (!(await userCanWrite(id))) throw new Error("You can't change integrations for this business.");
  return { user, id };
}

export async function syncNow(businessId: string, p: Provider): Promise<GState> {
  try {
    const { id } = await guard(businessId);
    const r = await ({ shopify: syncShopify, meta: syncMeta, klaviyo: syncKlaviyo })[provider.parse(p)](id);
    if (p === "shopify") await runMonitoring(id).catch(() => null);
    revalidatePath("/app", "layout");
    if ("error" in r) return { error: String(r.error) };
    if ("skipped" in r) return { error: `Not synced: ${r.skipped}` };
    return { ok: `Synced: ${Object.entries(r).map(([k, v]) => `${v} ${k.replace(/_/g, " ")}`).join(", ")}` };
  } catch (e) { return { error: (e as Error).message }; }
}

export async function disconnect(businessId: string, p: Provider): Promise<GState> {
  try {
    const { user, id } = await guard(businessId);
    await saveIntegration(id, provider.parse(p), { status: "disconnected", secret: null, accounts: [], last_error: null });
    await audit({ actorId: user.id, action: `integration.${p}_disconnected`, targetType: "business", targetId: id });
    revalidatePath("/app/integrations");
    return { ok: p === "shopify" ? "Disconnected. Synced orders stay; uninstall the app in Shopify to revoke access fully." : p === "meta" ? "Disconnected. You can also remove the app in Facebook settings." : "Disconnected. You can delete the key in Klaviyo." };
  } catch (e) { return { error: (e as Error).message }; }
}

export async function chooseMetaAccount(businessId: string, _: GState, form: FormData): Promise<GState> {
  try {
    const { id } = await guard(businessId);
    const integ = await loadIntegration(id, "meta");
    const acc = ((integ?.accounts as { id: string; name: string; currency: string }[]) ?? []).find((a) => a.id === form.get("account"));
    if (!integ || !acc) return { error: "Choose one of your ad accounts" };
    await saveIntegration(id, "meta", { status: "connected", account_ref: acc.id, account_label: acc.name, account_currency: acc.currency });
    const r = await syncMeta(id);
    revalidatePath("/app", "layout");
    return "error" in r ? { error: String(r.error) } : { ok: `Using ${acc.name}. Synced.` };
  } catch (e) { return { error: (e as Error).message }; }
}

export async function connectKlaviyo(businessId: string, _: GState, form: FormData): Promise<GState> {
  try {
    const { user, id } = await guard(businessId);
    if (!encryptionConfigured()) return { error: "Token encryption is not set up on the server (CREDENTIAL_ENCRYPTION_KEY)." };
    const key = String(form.get("key") ?? "").trim();
    if (!/^pk_[A-Za-z0-9]{10,}$/.test(key)) return { error: "That doesn't look like a Klaviyo private key (it starts with pk_)." };
    await testKlaviyoKey(key);
    await saveIntegration(id, "klaviyo", { status: "connected", account_label: "Klaviyo", scopes: ["flows:read"], secret: key, connected_by: user.id, last_error: null });
    await audit({ actorId: user.id, action: "integration.klaviyo_connected", targetType: "business", targetId: id });
    const r = await syncKlaviyo(id);
    revalidatePath("/app/integrations");
    return "error" in r ? { error: String(r.error) } : { ok: "Klaviyo connected and flows synced." };
  } catch (e) { return { error: (e as Error).message }; }
}

