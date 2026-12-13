import "server-only";
import { createHmac } from "node:crypto";
import { env } from "@/lib/env";
import { createServiceClient } from "@/lib/supabase/server";
import { log } from "@/lib/log";
import { mapMetaAdSet, type MetaAdSet, type MetaAudience } from "./meta-core";
import { loadIntegration, saveIntegration } from "./store";

export const META_SCOPES = ["ads_read", "business_management"];
export function metaConfigured() {
  const e = env();
  return !!(e.META_APP_ID && e.META_APP_SECRET);
}
const v = () => env().META_API_VERSION;
const appUrl = () => env().NEXT_PUBLIC_APP_URL.replace(/\/$/, "");
export const metaRedirectUri = () => `${appUrl()}/api/integrations/meta/callback`;

export function metaAuthorizeUrl(state: string) {
  const q = new URLSearchParams({ client_id: env().META_APP_ID!, redirect_uri: metaRedirectUri(), state, scope: META_SCOPES.join(","), response_type: "code" });
  return `https://www.facebook.com/${v()}/dialog/oauth?${q}`;
}

async function graph<T>(path: string, token: string | null, params: Record<string, string> = {}): Promise<T> {
  const q = new URLSearchParams(params);
  if (token) {
    q.set("access_token", token);
    q.set("appsecret_proof", createHmac("sha256", env().META_APP_SECRET!).update(token).digest("hex"));
  }
  const url = path.startsWith("https://") ? path : `https://graph.facebook.com/${v()}/${path.replace(/^\//, "")}?${q}`;
  const r = await fetch(url);
  const j = (await r.json()) as T & { error?: { message: string; code: number } };
  if (!r.ok || j.error) {
    const code = j.error?.code;
    throw new Error(code === 190 ? "Meta access expired or was revoked. Reconnect Meta." : `Meta API: ${j.error?.message ?? r.status}`.slice(0, 300));
  }
  return j;
}

async function all<T>(path: string, token: string, params: Record<string, string>, maxPages = 10) {
  const out: T[] = [];
  let page = await graph<{ data: T[]; paging?: { next?: string } }>(path, token, params);
  out.push(...page.data);
  for (let i = 1; i < maxPages && page.paging?.next; i++) {
    page = await graph<{ data: T[]; paging?: { next?: string } }>(page.paging.next, null);
    out.push(...page.data);
  }
  return out;
}

export async function exchangeMetaCode(code: string) {
  const e = env();
  const short = await graph<{ access_token: string }>("oauth/access_token", null, { client_id: e.META_APP_ID!, client_secret: e.META_APP_SECRET!, redirect_uri: metaRedirectUri(), code });
  const long = await graph<{ access_token: string; expires_in?: number }>("oauth/access_token", null, { grant_type: "fb_exchange_token", client_id: e.META_APP_ID!, client_secret: e.META_APP_SECRET!, fb_exchange_token: short.access_token });
  return { token: long.access_token, expiresAt: long.expires_in ? new Date(Date.now() + long.expires_in * 1000).toISOString() : null };
}

export async function listAdAccounts(token: string) {
  const rows = await all<{ id: string; name: string; currency: string; account_status: number }>("me/adaccounts", token, { fields: "id,name,currency,account_status", limit: "100" }, 3);
  return rows.map((r) => ({ id: r.id, name: r.name, currency: r.currency, active: r.account_status === 1 }));
}

/** Pulls ad sets, audiences, 7-day frequency/spend and post IDs into meta_ad_sets (source 'meta'). Read-only on Meta. */
export async function syncMeta(businessId: string) {
  const integ = await loadIntegration(businessId, "meta");
  if (!integ || !integ.secret) return { skipped: "not connected" };
  if (!integ.account_ref) return { skipped: "choose an ad account" };
  const act = integ.account_ref, token = integ.secret, currency = integ.account_currency ?? "USD";
  const started = new Date().toISOString();
  try {
    const [audiences, adsets, insights, ads] = await Promise.all([
      all<MetaAudience>(`${act}/customaudiences`, token, { fields: "id,name,subtype,rule,approximate_count_lower_bound,lookalike_spec", limit: "500" }),
      all<MetaAdSet>(`${act}/adsets`, token, { fields: "id,name,effective_status,daily_budget,start_time,targeting,campaign{name,objective}", limit: "200", effective_status: JSON.stringify(["ACTIVE", "PAUSED", "CAMPAIGN_PAUSED", "ADSET_PAUSED", "WITH_ISSUES", "IN_PROCESS"]) }),
      all<{ adset_id: string; frequency?: string; spend?: string }>(`${act}/insights`, token, { level: "adset", date_preset: "last_7d", fields: "adset_id,frequency,spend", limit: "500" }),
      all<{ adset_id: string; effective_status: string; creative?: { effective_object_story_id?: string } }>(`${act}/ads`, token, { fields: "adset_id,effective_status,creative{effective_object_story_id}", limit: "500" }),
    ]);
    const svc = createServiceClient();
    const { data: stored } = await svc.from("meta_ad_sets").select("external_id, daily_budget, previous_daily_budget, budget_changed_on").eq("business_id", businessId).eq("source", "meta");
    const storedMap = new Map((stored ?? []).map((s) => [s.external_id, { daily_budget: s.daily_budget == null ? null : Number(s.daily_budget), previous_daily_budget: s.previous_daily_budget == null ? null : Number(s.previous_daily_budget), budget_changed_on: s.budget_changed_on }]));
    const audMap = new Map(audiences.map((a) => [a.id, a]));
    const insMap = new Map(insights.map((i) => [i.adset_id, i]));
    const postMap = new Map<string, string>();
    for (const a of ads) if (a.creative?.effective_object_story_id && (!postMap.has(a.adset_id) || a.effective_status === "ACTIVE")) postMap.set(a.adset_id, a.creative.effective_object_story_id);
    const today = started.slice(0, 10);
    const rows = adsets.flatMap((s) => {
      const m = mapMetaAdSet(s, { audiences: audMap, currency, insights: insMap.get(s.id), postId: postMap.get(s.id), stored: storedMap.get(s.id), today });
      return m ? [{ ...m, business_id: businessId, source: "meta", synced_at: started }] : [];
    });
    if (rows.length) {
      const { error } = await svc.from("meta_ad_sets").upsert(rows, { onConflict: "business_id,external_id" });
      if (error) throw new Error(error.message);
    }
    // Ad sets that disappeared from Meta (deleted/archived) are removed from the check.
    const seen = new Set(rows.map((r) => r.external_id));
    const gone = (stored ?? []).map((s) => s.external_id).filter((id) => id && !seen.has(id));
    if (gone.length) await svc.from("meta_ad_sets").delete().eq("business_id", businessId).eq("source", "meta").in("external_id", gone);
    const summary = { ad_sets: rows.length, audiences: audiences.length, removed: gone.length };
    await saveIntegration(businessId, "meta", { status: "connected", last_sync_at: started, last_sync_summary: summary, last_error: null });
    return summary;
  } catch (e) {
    const msg = (e as Error).message;
    log("error", "meta.sync_failed", { businessId, error: msg });
    await saveIntegration(businessId, "meta", { status: "error", last_error: msg.slice(0, 500) });
    return { error: msg };
  }
}
