/**
 * Deterministic audit of a Meta ad structure the user entered by hand.
 * Every finding says where its rule comes from, so a default check is never presented as an approved teaching.
 */
export type AdSet = {
  id: string;
  campaign_name: string;
  ad_set_name: string;
  objective: "awareness" | "engagement" | "traffic" | "leads" | "sales";
  funnel_stage: "tof" | "mof" | "bof";
  audience_type: "broad" | "interest" | "lookalike" | "rt_view_content" | "rt_add_to_cart" | "rt_engagers" | "rt_purchasers" | "customer_list";
  lookalike_source: "view_content" | "add_to_cart" | "purchase" | "engagers" | "customer_list" | null;
  lookalike_min_pct: number | null;
  lookalike_max_pct: number | null;
  lookalike_source_size: number | null;
  audience_size: number | null;
  excludes: string[];
  daily_budget: number | null;
  previous_daily_budget: number | null;
  post_id: string | null;
  started_on: string | null;
  frequency: number | null;
  status: "active" | "paused";
};

export type Basis = "lecture_notes" | "meta_platform" | "default_check";
export const BASIS_LABEL: Record<Basis, string> = {
  lecture_notes: "From your lecture notes (draft until a mentor reviewer approves the principle)",
  meta_platform: "Meta platform requirement or Meta's published guidance",
  default_check: "Default check with an adjustable threshold, not an approved teaching",
};

export type Finding = {
  key: string;
  severity: "critical" | "high" | "medium" | "info";
  title: string;
  detail: string;
  adSetIds: string[];
  basis: Basis;
  searchTerms: string;
};

export type AuditSettings = { maxBudgetStepPct: number; frequencyLimit: number; retargetingDelayDays: number; purchaseLalMinSource: number };
export const DEFAULT_SETTINGS: AuditSettings = { maxBudgetStepPct: 20, frequencyLimit: 3, retargetingDelayDays: 2, purchaseLalMinSource: 1000 };

const RT_TYPES = ["rt_view_content", "rt_add_to_cart", "rt_engagers", "rt_purchasers"] as const;
const RT_TO_EXCLUDE: Record<string, string> = { rt_view_content: "view_content", rt_add_to_cart: "add_to_cart", rt_engagers: "engagers", rt_purchasers: "purchasers" };
const AUDIENCE_LABEL: Record<string, string> = {
  view_content: "ViewContent", add_to_cart: "AddToCart", engagers: "Meta engagers", purchasers: "Purchasers", customer_list: "Customer list",
};
const isProspecting = (a: AdSet) => a.funnel_stage === "tof" && ["broad", "interest", "lookalike"].includes(a.audience_type);
const isRetargeting = (a: AdSet) => (RT_TYPES as readonly string[]).includes(a.audience_type);
const days = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000);
const name = (a: AdSet) => `${a.campaign_name} / ${a.ad_set_name}`;

export function auditAdSets(all: AdSet[], settings: AuditSettings = DEFAULT_SETTINGS): Finding[] {
  const sets = all.filter((a) => a.status === "active");
  const out: Finding[] = [];
  const prospecting = sets.filter(isProspecting);
  const retargeting = sets.filter(isRetargeting);

  // 1. TOF must exclude every audience that is being retargeted.
  const retargeted = [...new Set(retargeting.map((r) => RT_TO_EXCLUDE[r.audience_type]))];
  for (const p of prospecting) {
    const missing = retargeted.filter((x) => !p.excludes.includes(x));
    if (missing.length) {
      out.push({
        key: `tof_exclusions:${p.id}`, severity: "high", basis: "lecture_notes", searchTerms: "retargeting exclude top of funnel",
        title: "Top-of-funnel ad set doesn't exclude audiences you are retargeting",
        detail: `${name(p)} still reaches ${missing.map((m) => AUDIENCE_LABEL[m]).join(", ")}. Retargeting campaigns already target these people, so TOF budget overlaps and gets spent on them twice.`,
        adSetIds: [p.id],
      });
    }
  }

  // 2. Retargeting needs a prospecting source and a few days of traffic first.
  if (retargeting.length && !prospecting.length) {
    out.push({
      key: "rt_without_tof", severity: "medium", basis: "lecture_notes", searchTerms: "retargeting top of funnel view content",
      title: "Retargeting is running but no active top-of-funnel ad set feeds it",
      detail: "Without TOF traffic, the ViewContent and engager pools stop growing, so retargeting reaches the same shrinking group.",
      adSetIds: retargeting.map((r) => r.id),
    });
  }
  const tofStarts = prospecting.map((p) => p.started_on).filter((d): d is string => !!d).sort();
  if (tofStarts.length) {
    for (const r of retargeting.filter((x) => x.started_on && ["rt_view_content", "rt_add_to_cart"].includes(x.audience_type))) {
      const gap = days(tofStarts[0], r.started_on!);
      if (gap < settings.retargetingDelayDays) {
        out.push({
          key: `rt_early:${r.id}`, severity: "medium", basis: "lecture_notes", searchTerms: "view content retargeting days",
          title: "Retargeting started before the audience had time to build",
          detail: `${name(r)} started ${gap <= 0 ? "on the same day as" : `${gap} day(s) after`} TOF. Your notes say ViewContent retargeting starts 2 to 3 days after TOF (check uses ${settings.retargetingDelayDays} days).`,
          adSetIds: [r.id],
        });
      }
    }
  }

  // 3. Lookalikes: source size, missing range, overlapping tiers.
  const lals = sets.filter((a) => a.audience_type === "lookalike");
  for (const l of lals) {
    if (l.lookalike_source_size != null && l.lookalike_source_size < 100) {
      out.push({
        key: `lal_tiny:${l.id}`, severity: "critical", basis: "meta_platform", searchTerms: "lookalike source audience size",
        title: "Lookalike source is below Meta's minimum",
        detail: `${name(l)} uses a source of ${l.lookalike_source_size} people. Meta needs at least 100 people from one country to build a lookalike.`,
        adSetIds: [l.id],
      });
    } else if (l.lookalike_source === "purchase" && l.lookalike_source_size != null && l.lookalike_source_size < settings.purchaseLalMinSource) {
      out.push({
        key: `lal_purchase_small:${l.id}`, severity: "medium", basis: "lecture_notes", searchTerms: "purchase lookalike data",
        title: "Purchase lookalike built on a small purchase list",
        detail: `${name(l)} uses ${l.lookalike_source_size} purchasers. Your notes say purchase lookalikes need a lot of data, and ViewContent or AddToCart lookalikes are the usual choice (Meta suggests sources of 1,000 to 50,000 people; check uses ${settings.purchaseLalMinSource}).`,
        adSetIds: [l.id],
      });
    }
    if (l.lookalike_min_pct == null || l.lookalike_max_pct == null) {
      out.push({
        key: `lal_range:${l.id}`, severity: "info", basis: "default_check", searchTerms: "lookalike percentage",
        title: "Lookalike range not recorded",
        detail: `Add the % range for ${name(l)} (for example 0 to 1, or 1 to 2) so overlap between tiers can be checked.`,
        adSetIds: [l.id],
      });
    }
  }
  const ranged = lals.filter((l) => l.lookalike_min_pct != null && l.lookalike_max_pct != null);
  for (let i = 0; i < ranged.length; i++) {
    for (let j = i + 1; j < ranged.length; j++) {
      const a = ranged[i], b = ranged[j];
      if (a.lookalike_source !== b.lookalike_source) continue;
      if (a.lookalike_min_pct! < b.lookalike_max_pct! && b.lookalike_min_pct! < a.lookalike_max_pct!) {
        out.push({
          key: `lal_overlap:${a.id}:${b.id}`, severity: "high", basis: "lecture_notes", searchTerms: "lookalike tiers overlap",
          title: "Lookalike tiers overlap",
          detail: `${name(a)} (${a.lookalike_min_pct}–${a.lookalike_max_pct}%) and ${name(b)} (${b.lookalike_min_pct}–${b.lookalike_max_pct}%) share people from the same source. Your notes build separate, non-overlapping tiers (0–1, 1–2, 2–3%…).`,
          adSetIds: [a.id, b.id],
        });
      }
    }
  }

  // 4. Scaling: step size, and scaling into a saturated audience.
  for (const s of sets) {
    if (s.daily_budget == null || s.previous_daily_budget == null || s.previous_daily_budget <= 0 || s.daily_budget <= s.previous_daily_budget) continue;
    const step = ((s.daily_budget - s.previous_daily_budget) / s.previous_daily_budget) * 100;
    if (s.frequency != null && s.frequency > settings.frequencyLimit) {
      out.push({
        key: `scale_saturated:${s.id}`, severity: "high", basis: "default_check", searchTerms: "scaling audience size frequency",
        title: "Scaling into an audience that's already saturated",
        detail: `${name(s)}: budget went up ${Math.round(step)}% while frequency is ${s.frequency} (check limit ${settings.frequencyLimit}). More budget on the same people mostly raises frequency, not sales. Widen the audience or add a new tier before you scale.`,
        adSetIds: [s.id],
      });
    } else if (step > settings.maxBudgetStepPct) {
      out.push({
        key: `scale_step:${s.id}`, severity: "medium", basis: "default_check", searchTerms: "scaling budget increase",
        title: "Large single budget jump",
        detail: `${name(s)}: budget went up ${Math.round(step)}% in one step (check limit ${settings.maxBudgetStepPct}%). Large jumps can push the ad set back into learning.`,
        adSetIds: [s.id],
      });
    }
    if (isRetargeting(s) && s.audience_size != null && s.audience_size < 1000) {
      out.push({
        key: `scale_small_rt:${s.id}`, severity: "high", basis: "default_check", searchTerms: "retargeting audience small scaling",
        title: "Scaling retargeting on a very small audience",
        detail: `${name(s)} targets about ${s.audience_size} people. A bigger retargeting budget can't find new people here; grow TOF first.`,
        adSetIds: [s.id],
      });
    }
  }

  // 5. Creative flow: same post ID for social proof, different message for retargeting.
  const engagementPosts = sets.filter((a) => a.objective === "engagement" && a.post_id).map((a) => a.post_id!);
  for (const s of sets.filter((a) => a.objective === "sales" && a.funnel_stage === "tof")) {
    if (engagementPosts.length && (!s.post_id || !engagementPosts.includes(s.post_id))) {
      out.push({
        key: `same_post:${s.id}`, severity: "info", basis: "lecture_notes", searchTerms: "post id social proof engagement scaling",
        title: "Sales ad set isn't using the engagement post ID",
        detail: `${name(s)} doesn't reuse an engagement post ID. Your notes describe scaling the same post ID from engagement into sales so the likes and comments (social proof) carry over.`,
        adSetIds: [s.id],
      });
    }
  }
  const tofPosts = new Set(prospecting.map((p) => p.post_id).filter(Boolean));
  for (const r of retargeting.filter((x) => x.post_id && tofPosts.has(x.post_id))) {
    out.push({
      key: `rt_same_message:${r.id}`, severity: "medium", basis: "lecture_notes", searchTerms: "retargeting messaging convince",
      title: "Retargeting shows the same ad as top of funnel",
      detail: `${name(r)} reuses a TOF post. Your notes say retargeting messaging changes: it convinces (proof, objections, offer) rather than introducing the product again.`,
      adSetIds: [r.id],
    });
  }

  const order = { critical: 0, high: 1, medium: 2, info: 3 };
  return out.sort((a, b) => order[a.severity] - order[b.severity]);
}
