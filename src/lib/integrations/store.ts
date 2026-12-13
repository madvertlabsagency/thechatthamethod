import "server-only";
import { randomBytes } from "node:crypto";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { decryptSecret, encryptSecret } from "./crypto";

export type Provider = "shopify" | "meta" | "klaviyo";

/** True if the signed-in user may change this business (RLS-checked by calling can_write_business as the user). */
export async function userCanWrite(businessId: string) {
  const supabase = await createClient();
  const { data } = await supabase.rpc("can_write_business", { b: businessId });
  return data === true;
}

export async function saveIntegration(businessId: string, provider: Provider, fields: Record<string, unknown> & { secret?: string | null }) {
  const { secret, ...rest } = fields;
  const row: Record<string, unknown> = { business_id: businessId, provider, ...rest };
  if (secret !== undefined) row.secret_ciphertext = secret === null ? null : encryptSecret(secret);
  const { error } = await createServiceClient().from("integrations").upsert(row, { onConflict: "business_id,provider" });
  if (error) throw new Error(error.message);
}

export async function loadIntegration(businessId: string, provider: Provider) {
  const { data } = await createServiceClient().from("integrations").select("*").eq("business_id", businessId).eq("provider", provider).maybeSingle();
  if (!data) return null;
  return { ...data, secret: data.secret_ciphertext ? decryptSecret(data.secret_ciphertext) : null } as Record<string, unknown> & {
    id: string; business_id: string; status: string; account_ref: string | null; account_currency: string | null; secret: string | null; token_expires_at: string | null;
  };
}

export async function newOAuthState(userId: string, businessId: string, provider: "shopify" | "meta", shop?: string) {
  const state = randomBytes(24).toString("base64url");
  const svc = createServiceClient();
  await svc.from("oauth_states").delete().lt("created_at", new Date(Date.now() - 3600_000).toISOString());
  await svc.from("oauth_states").insert({ state, user_id: userId, business_id: businessId, provider, shop: shop ?? null });
  return state;
}

/** Single use, 15 minutes, bound to the same signed-in user. */
export async function consumeOAuthState(state: string, userId: string, provider: "shopify" | "meta") {
  const svc = createServiceClient();
  const { data } = await svc.from("oauth_states").delete().eq("state", state).eq("provider", provider).select("*").maybeSingle();
  if (!data || data.user_id !== userId || Date.parse(data.created_at) < Date.now() - 15 * 60_000) return null;
  return data as { business_id: string; shop: string | null };
}
