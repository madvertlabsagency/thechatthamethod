import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createServiceClient } from "@/lib/supabase/server";
import { log } from "@/lib/log";
import { buildBriefing, type BriefingInsight } from "./briefing";
import { generateOpportunities, rankScore } from "./opportunities";
import { evaluateRules, type Candidate, type ProductState, type RuleConfig } from "./rules";
import { addDays, buildSeries, CurrencyMismatchError, dayInZone, type MetricRow, type OrderRow } from "./series";

export const DEFAULT_TZ = "Asia/Karachi";
const HISTORY_DAYS = 70;

/** Loads a business's daily series. Works with the user's RLS client or the service client. */
export async function loadSeries(db: SupabaseClient, businessId: string, timeZone = DEFAULT_TZ, days = HISTORY_DAYS) {
  const { data: biz } = await db.from("businesses").select("id, currency").eq("id", businessId).single();
  if (!biz) throw new Error("Business not found");
  const today = dayInZone(new Date(), timeZone);
  const since = addDays(today, -days);
  const [{ data: metrics }, { data: orders }] = await Promise.all([
    db.from("business_metrics_daily").select("day, source, currency, revenue_minor, orders, units, ad_spend_minor, refunds_minor, refund_count, cogs_minor, shipping_cost_minor, sessions, new_customers").eq("business_id", businessId).gte("day", since),
    db.from("orders").select("ordered_at, source, currency, total_minor, refunded_minor, cancelled_at, fulfillment_status").eq("business_id", businessId).gte("ordered_at", `${since}T00:00:00Z`).limit(50_000),
  ]);
  const series = buildSeries({ currency: biz.currency, timeZone, metrics: (metrics ?? []) as MetricRow[], orders: (orders ?? []) as OrderRow[] });
  return { series, currency: biz.currency as string, today };
}

/** Finds the best matching published principle (public or members visibility) for a rule. */
async function principleFor(svc: SupabaseClient, query: string | undefined, cache: Map<string, string | null>) {
  if (!query) return null;
  if (cache.has(query)) return cache.get(query)!;
  const { data: live } = await svc.from("principles").select("published_version_id").eq("status", "published").in("visibility", ["public", "members"]).not("published_version_id", "is", null);
  const ids = (live ?? []).map((l) => l.published_version_id as string);
  let id: string | null = null;
  if (ids.length) {
    const { data: res } = await svc.from("principle_versions").select("id").in("id", ids).textSearch("fts", query.split(/\s+/).join(" or "), { type: "websearch", config: "simple" }).limit(1);
    id = res?.[0]?.id ?? null;
  }
  cache.set(query, id);
  return id;
}

export type RunResult = { businessId: string; created: number; refreshed: number; skipped?: string };

/**
 * Evaluates monitoring rules and opportunity generators for one business and stores insights.
 * Deduplicated by fingerprint; an insight the user dismissed or resolved is not reopened, a snoozed
 * one stays snoozed until its time passes, and rules respect their cooldown.
 */
export async function runMonitoring(businessId: string, opts: { timeZone?: string } = {}): Promise<RunResult> {
  const svc = createServiceClient();
  const tz = opts.timeZone ?? DEFAULT_TZ;
  let loaded;
  try {
    loaded = await loadSeries(svc, businessId, tz);
  } catch (e) {
    if (e instanceof CurrencyMismatchError) return { businessId, created: 0, refreshed: 0, skipped: e.message };
    throw e;
  }
  const { series, currency, today } = loaded;
  const [{ data: biz }, { data: products }, { data: rules }, { data: exps }, unfulfilled, repeat] = await Promise.all([
    svc.from("businesses").select("organization_id, average_order_value_minor, avg_product_cost_minor, avg_shipping_cost_minor, payment_processing_pct, return_rate_pct, monthly_revenue_target_minor, monthly_marketing_budget_minor, marketing_channels").eq("id", businessId).single(),
    svc.from("products").select("id, name, inventory_quantity, low_stock_threshold").eq("business_id", businessId).eq("is_active", true),
    svc.from("monitoring_rules").select("rule_key, enabled, params, cooldown_hours").eq("business_id", businessId),
    svc.from("experiments").select("id, title, end_date").eq("business_id", businessId).eq("status", "running").lt("end_date", today),
    svc.from("orders").select("id", { count: "exact", head: true }).eq("business_id", businessId).is("cancelled_at", null).neq("fulfillment_status", "fulfilled").lt("ordered_at", new Date(Date.now() - 3 * 86_400_000).toISOString()),
    svc.from("orders").select("is_repeat_customer").eq("business_id", businessId).not("is_repeat_customer", "is", null).gte("ordered_at", `${addDays(today, -90)}T00:00:00Z`).limit(20_000),
  ]);
  if (!biz) return { businessId, created: 0, refreshed: 0, skipped: "business not found" };

  // Units per product for the last two weeks.
  const { data: lines } = await svc.from("order_lines").select("product_id, quantity, orders!inner(ordered_at, cancelled_at)").eq("business_id", businessId).not("product_id", "is", null).gte("orders.ordered_at", `${addDays(today, -30)}T00:00:00Z`);
  const units = new Map<string, { l7: number; p7: number; l30: number }>();
  const d7 = addDays(today, -7), d14 = addDays(today, -14);
  for (const l of (lines ?? []) as unknown as { product_id: string; quantity: number; orders: { ordered_at: string; cancelled_at: string | null } }[]) {
    if (l.orders.cancelled_at) continue;
    const d = dayInZone(l.orders.ordered_at, tz);
    const u = units.get(l.product_id) ?? { l7: 0, p7: 0, l30: 0 };
    u.l30 += l.quantity;
    if (d >= d7 && d < today) u.l7 += l.quantity;
    else if (d >= d14 && d < d7) u.p7 += l.quantity;
    units.set(l.product_id, u);
  }
  const hasLineData = (lines ?? []).length > 0;
  const productStates: ProductState[] = (products ?? []).map((p) => ({
    id: p.id, name: p.name, inventory: p.inventory_quantity, threshold: p.low_stock_threshold,
    unitsLast7: units.get(p.id)?.l7 ?? 0, unitsPrev7: units.get(p.id)?.p7 ?? 0,
  }));

  const config: RuleConfig = {};
  const cooldown = new Map<string, number>();
  for (const r of rules ?? []) {
    (config as Record<string, unknown>)[r.rule_key] = { enabled: r.enabled, params: r.params };
    cooldown.set(r.rule_key, r.cooldown_hours);
  }

  const candidates: Candidate[] = [
    ...evaluateRules({
      today, currency, series, products: productStates, unfulfilledOldCount: unfulfilled.count ?? 0,
      experimentsOverdue: (exps ?? []) as { id: string; title: string; end_date: string }[],
      monthlyAdBudgetMinor: biz.monthly_marketing_budget_minor, config,
    }),
    ...generateOpportunities({
      today,
      profile: { currency, ...biz, payment_processing_pct: biz.payment_processing_pct === null ? null : Number(biz.payment_processing_pct), return_rate_pct: biz.return_rate_pct === null ? null : Number(biz.return_rate_pct), marketing_channels: biz.marketing_channels ?? [] },
      series,
      repeatShare: repeat.data?.length ? { repeat: repeat.data.filter((r) => r.is_repeat_customer).length, known: repeat.data.length } : null,
      deadStock: hasLineData ? productStates.filter((p) => (p.inventory ?? 0) > 0 && (units.get(p.id)?.l30 ?? 0) === 0).map((p) => ({ id: p.id, name: p.name, inventory: p.inventory! })) : [],
    }),
  ];

  const { data: existing } = await svc.from("insights").select("id, fingerprint, rule_key, status, snoozed_until, created_at").eq("business_id", businessId);
  const byFp = new Map((existing ?? []).map((e) => [e.fingerprint, e]));
  const lastByRule = new Map<string, number>();
  for (const e of existing ?? []) lastByRule.set(e.rule_key, Math.max(lastByRule.get(e.rule_key) ?? 0, Date.parse(e.created_at)));

  const pCache = new Map<string, string | null>();
  const latestDay = series.at(-1)?.day ?? null;
  let created = 0, refreshed = 0;
  const newUrgent: Candidate[] = [];
  for (const c of candidates) {
    const prev = byFp.get(c.fingerprint);
    if (prev) {
      // Same finding: refresh evidence; never reopen what the user closed.
      await svc.from("insights").update({ evidence: c.evidence, what_happened: c.whatHappened, last_seen_at: new Date().toISOString(), data_as_of: latestDay ? `${latestDay}T23:59:59Z` : null }).eq("id", prev.id);
      if (prev.status === "snoozed" && prev.snoozed_until && Date.parse(prev.snoozed_until) < Date.now()) await svc.from("insights").update({ status: "open", snoozed_until: null }).eq("id", prev.id);
      refreshed++;
      continue;
    }
    const cd = (cooldown.get(c.ruleKey) ?? 24) * 3_600_000;
    const last = lastByRule.get(c.ruleKey);
    if (last && Date.now() - last < cd && !c.ruleKey.startsWith("opp_")) continue;
    const principleId = await principleFor(svc, c.principleQuery, pCache);
    const { error } = await svc.from("insights").insert({
      business_id: businessId, kind: c.kind, rule_key: c.ruleKey, category: c.category ?? null, title: c.title,
      what_happened: c.whatHappened, occurred_on: c.occurredOn, evidence: c.evidence, why_it_matters: c.why,
      principle_version_id: principleId, investigation: c.investigation ?? null, recommended_action: c.action ?? null,
      urgency: c.urgency, effort: c.effort ?? null, potential_impact: c.potentialImpact ?? null, evidence_quality: c.evidenceQuality ?? null,
      suggested_experiment: c.suggestedExperiment ?? null, success_metrics: c.successMetrics ?? [], fingerprint: c.fingerprint,
      data_as_of: latestDay ? `${latestDay}T23:59:59Z` : null,
    });
    if (!error) {
      created++;
      lastByRule.set(c.ruleKey, Date.now());
      if (c.kind === "alert" && (c.urgency === "high" || c.urgency === "critical")) newUrgent.push(c);
    } else if (error.code !== "23505") log("warn", "insight.insert_failed", { businessId, rule: c.ruleKey, error: error.message });
  }

  if (newUrgent.length) {
    const { data: members } = await svc.from("organization_members").select("user_id").eq("organization_id", biz.organization_id);
    const rows = (members ?? []).flatMap((m) => newUrgent.map((c) => ({
      user_id: m.user_id, kind: "alert", title: c.title, body: c.whatHappened, link: `/app/war-room?business=${businessId}`, dedupe_key: `insight:${businessId}:${c.fingerprint}`,
    })));
    if (rows.length) await svc.from("notifications").upsert(rows, { onConflict: "user_id,dedupe_key", ignoreDuplicates: true });
  }
  return { businessId, created, refreshed };
}

/** Generates (or regenerates) today's briefing for a business. Deterministic. */
export async function generateBriefing(businessId: string, timeZone = DEFAULT_TZ) {
  const svc = createServiceClient();
  const { series, currency, today } = await loadSeries(svc, businessId, timeZone);
  const [{ data: ins }, { data: tasks }] = await Promise.all([
    svc.from("insights").select("id, kind, title, urgency, recommended_action, principle_versions(code, title)").eq("business_id", businessId).eq("status", "open").order("created_at", { ascending: false }).limit(30),
    svc.from("action_items").select("id, title, due_date").eq("business_id", businessId).eq("status", "open").order("due_date", { ascending: true, nullsFirst: false }).limit(10),
  ]);
  const insights: BriefingInsight[] = (ins ?? []).map((i) => ({ ...i, kind: i.kind as "alert" | "opportunity", principle: (i.principle_versions as unknown as { code: string; title: string } | null) ?? null }));
  insights.sort((a, b) => (a.kind === b.kind ? 0 : a.kind === "alert" ? -1 : 1));
  const content = buildBriefing({ today, currency, series, insights, tasks: tasks ?? [] });
  const { data, error } = await svc.from("briefings").upsert({ business_id: businessId, for_date: today, timezone: timeZone, content, generation: "deterministic", created_at: new Date().toISOString() }, { onConflict: "business_id,for_date" }).select("id").single();
  if (error) throw error;
  return data.id as string;
}

/** Cron entry point: monitoring + briefing for every non-archived business that has data. */
export async function runAllBusinesses(budgetMs = 40_000) {
  const svc = createServiceClient();
  const started = Date.now();
  const { data: withData } = await svc.from("businesses").select("id").is("archived_at", null).limit(500);
  const results: (RunResult & { briefing?: string; error?: string })[] = [];
  for (const b of withData ?? []) {
    if (Date.now() - started > budgetMs) break;
    try {
      const r = await runMonitoring(b.id);
      const briefing = await generateBriefing(b.id);
      results.push({ ...r, briefing });
    } catch (e) {
      results.push({ businessId: b.id, created: 0, refreshed: 0, error: (e as Error).message });
    }
  }
  return results;
}

export { rankScore };
