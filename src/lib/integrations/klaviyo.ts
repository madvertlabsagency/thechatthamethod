import "server-only";
import { createServiceClient } from "@/lib/supabase/server";
import { log } from "@/lib/log";
import { loadIntegration, saveIntegration } from "./store";

const REVISION = "2026-07-15";

async function kv<T>(url: string, key: string): Promise<T> {
  const r = await fetch(url, { headers: { Authorization: `Klaviyo-API-Key ${key}`, revision: REVISION, accept: "application/vnd.api+json" } });
  if (r.status === 401 || r.status === 403) throw new Error("Klaviyo rejected the key. It needs read access to flows (flows:read).");
  if (!r.ok) throw new Error(`Klaviyo API error ${r.status}`);
  return (await r.json()) as T;
}

type FlowsPage = { data: { id: string; attributes: { name: string; status: string | null; archived: boolean; trigger_type: string | null; updated: string | null } }[]; links?: { next?: string | null } };

export async function testKlaviyoKey(key: string) {
  await kv<FlowsPage>("https://a.klaviyo.com/api/flows/?page[size]=1", key);
}

export async function syncKlaviyo(businessId: string) {
  const integ = await loadIntegration(businessId, "klaviyo");
  if (!integ?.secret) return { skipped: "not connected" };
  const started = new Date().toISOString();
  try {
    const flows: FlowsPage["data"] = [];
    let url: string | null = "https://a.klaviyo.com/api/flows/?page[size]=50";
    for (let i = 0; url && i < 20; i++) {
      const page: FlowsPage = await kv<FlowsPage>(url, integ.secret);
      flows.push(...page.data);
      url = page.links?.next ?? null;
    }
    const svc = createServiceClient();
    if (flows.length) {
      const { error } = await svc.from("email_flows").upsert(flows.map((f) => ({
        business_id: businessId, provider: "klaviyo", external_id: f.id, name: f.attributes.name.slice(0, 300), status: f.attributes.status,
        trigger_type: f.attributes.trigger_type, archived: !!f.attributes.archived, source_updated_at: f.attributes.updated, synced_at: started,
      })), { onConflict: "business_id,provider,external_id" });
      if (error) throw new Error(error.message);
    }
    await svc.from("email_flows").delete().eq("business_id", businessId).eq("provider", "klaviyo").lt("synced_at", started);
    await saveIntegration(businessId, "klaviyo", { status: "connected", last_sync_at: started, last_sync_summary: { flows: flows.length }, last_error: null });
    return { flows: flows.length };
  } catch (e) {
    const msg = (e as Error).message;
    log("error", "klaviyo.sync_failed", { businessId, error: msg });
    await saveIntegration(businessId, "klaviyo", { status: "error", last_error: msg.slice(0, 500) });
    return { error: msg };
  }
}
