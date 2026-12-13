/** Pure mapping from Meta Marketing API objects to the Meta Funnel Check structure. Unit-tested. */
import type { AdSet } from "@/lib/meta/audit";

export type MetaAudience = {
  id: string; name: string; subtype: string; rule?: string | null; approximate_count_lower_bound?: number | null;
  lookalike_spec?: { ratio?: number; starting_ratio?: number; origin?: { id: string }[] } | null;
};
export type MetaAdSet = {
  id: string; name: string; effective_status: string; daily_budget?: string | null; start_time?: string | null;
  campaign?: { name: string; objective: string } | null;
  targeting?: { custom_audiences?: { id: string }[]; excluded_custom_audiences?: { id: string }[]; flexible_spec?: Record<string, unknown>[]; interests?: unknown[] } | null;
};
type Class = "view_content" | "add_to_cart" | "purchasers" | "engagers" | "customer_list" | "lookalike" | "other";

const ZERO_DECIMAL = ["JPY", "KRW", "VND", "CLP", "ISK", "UGX", "XAF", "XOF", "TWD", "HUF", "COP", "IDR"];
export const metaMoney = (minor: string | null | undefined, currency: string) => (minor == null || minor === "" ? null : Number(minor) / (ZERO_DECIMAL.includes(currency) ? 1 : 100));

export function classifyAudience(a: MetaAudience | undefined): Class {
  if (!a) return "other";
  const st = a.subtype.toUpperCase();
  if (st === "LOOKALIKE") return "lookalike";
  if (st === "CUSTOM") return "customer_list";
  if (["ENGAGEMENT", "VIDEO", "IG_BUSINESS", "PAGE", "LEAD_GENERATION"].includes(st)) return "engagers";
  const text = `${a.rule ?? ""} ${a.name}`.toLowerCase();
  if (/purchase/.test(text)) return "purchasers";
  if (/addtocart|add_to_cart|add to cart|initiatecheckout/.test(text)) return "add_to_cart";
  if (/viewcontent|view_content|view content|pageview|visitors/.test(text)) return "view_content";
  return "other";
}

const LAL_SOURCE: Partial<Record<Class, AdSet["lookalike_source"]>> = { view_content: "view_content", add_to_cart: "add_to_cart", purchasers: "purchase", engagers: "engagers", customer_list: "customer_list" };
const RT: Partial<Record<Class, AdSet["audience_type"]>> = { purchasers: "rt_purchasers", add_to_cart: "rt_add_to_cart", view_content: "rt_view_content", engagers: "rt_engagers", customer_list: "customer_list" };
const OBJ: Record<string, AdSet["objective"]> = {
  OUTCOME_SALES: "sales", CONVERSIONS: "sales", PRODUCT_CATALOG_SALES: "sales", OUTCOME_ENGAGEMENT: "engagement", POST_ENGAGEMENT: "engagement",
  OUTCOME_TRAFFIC: "traffic", LINK_CLICKS: "traffic", OUTCOME_LEADS: "leads", LEAD_GENERATION: "leads", OUTCOME_AWARENESS: "awareness", REACH: "awareness", BRAND_AWARENESS: "awareness",
  OUTCOME_APP_PROMOTION: "traffic",
};

export type MappedAdSet = Omit<AdSet, "id"> & { external_id: string; spend_7d: number | null; budget_changed_on: string | null };

export function mapMetaAdSet(
  s: MetaAdSet, ctx: { audiences: Map<string, MetaAudience>; currency: string; insights?: { frequency?: string; spend?: string }; postId?: string | null; stored?: { daily_budget: number | null; previous_daily_budget: number | null; budget_changed_on: string | null } | null; today: string },
): MappedAdSet | null {
  if (!["ACTIVE", "PAUSED", "CAMPAIGN_PAUSED", "ADSET_PAUSED", "IN_PROCESS", "WITH_ISSUES"].includes(s.effective_status)) return null;
  const inc = (s.targeting?.custom_audiences ?? []).map((x) => ctx.audiences.get(x.id));
  const exc = (s.targeting?.excluded_custom_audiences ?? []).map((x) => classifyAudience(ctx.audiences.get(x.id)));
  const lal = inc.find((a) => a && classifyAudience(a) === "lookalike");
  const rtClass = inc.map(classifyAudience).find((c) => RT[c]);
  let audience_type: AdSet["audience_type"] = "broad";
  let lookalike: Pick<AdSet, "lookalike_source" | "lookalike_min_pct" | "lookalike_max_pct" | "lookalike_source_size"> = { lookalike_source: null, lookalike_min_pct: null, lookalike_max_pct: null, lookalike_source_size: null };
  if (lal) {
    audience_type = "lookalike";
    const origin = ctx.audiences.get(lal.lookalike_spec?.origin?.[0]?.id ?? "");
    const spec = lal.lookalike_spec ?? {};
    lookalike = {
      lookalike_source: LAL_SOURCE[classifyAudience(origin)] ?? null,
      lookalike_min_pct: spec.starting_ratio != null ? Math.round(spec.starting_ratio * 1000) / 10 : 0,
      lookalike_max_pct: spec.ratio != null ? Math.round(spec.ratio * 1000) / 10 : null,
      lookalike_source_size: origin?.approximate_count_lower_bound ?? null,
    };
  } else if (rtClass) audience_type = RT[rtClass]!;
  else if ((s.targeting?.flexible_spec ?? []).some((f) => Array.isArray(f.interests) && f.interests.length) || (s.targeting?.interests?.length ?? 0) > 0) audience_type = "interest";

  const funnel_stage: AdSet["funnel_stage"] = audience_type === "rt_purchasers" ? "bof" : audience_type.startsWith("rt_") ? "mof" : "tof";
  const budget = metaMoney(s.daily_budget, ctx.currency);
  const st = ctx.stored;
  const changed = st && st.daily_budget != null && budget != null && st.daily_budget !== budget;
  const excludes = [...new Set(exc.map((c) => (c === "lookalike" ? "other" : c)))];
  return {
    external_id: s.id,
    campaign_name: (s.campaign?.name ?? "Campaign").slice(0, 200),
    ad_set_name: s.name.slice(0, 200),
    objective: OBJ[s.campaign?.objective ?? ""] ?? "sales",
    funnel_stage, audience_type, ...lookalike,
    audience_size: null,
    excludes,
    daily_budget: budget,
    previous_daily_budget: changed ? st!.daily_budget : st?.previous_daily_budget ?? null,
    budget_changed_on: changed ? ctx.today : st?.budget_changed_on ?? null,
    post_id: ctx.postId ?? null,
    started_on: s.start_time ? s.start_time.slice(0, 10) : null,
    frequency: ctx.insights?.frequency != null ? Math.round(Number(ctx.insights.frequency) * 100) / 100 : null,
    spend_7d: ctx.insights?.spend != null ? Number(ctx.insights.spend) : null,
    status: s.effective_status === "ACTIVE" ? "active" : "paused",
  };
}
