import { describe, expect, it } from "vitest";
import { NEW_CARD, schedule } from "@/lib/learning/srs";
import { applyPrompt, cardFromExtracted, principleCards } from "@/lib/learning/cards";
import { auditAdSets, type AdSet } from "@/lib/meta/audit";

const now = new Date("2026-12-13T10:00:00Z");

describe("spaced repetition", () => {
  it("forgotten card returns within the session and records a lapse", () => {
    const s = schedule(NEW_CARD, 0, now);
    expect(s.lapses).toBe(1);
    expect(s.dueAt.getTime() - now.getTime()).toBe(10 * 60_000);
  });
  it("intervals grow with good answers and easy grows faster", () => {
    const a = schedule(NEW_CARD, 2, now);
    const b = schedule(a, 2, now);
    const c = schedule(b, 2, now);
    expect([a.intervalDays, b.intervalDays, c.intervalDays]).toEqual([1, 4, 10]);
    expect(schedule(b, 3, now).intervalDays).toBeGreaterThan(c.intervalDays);
  });
  it("ease never drops below 1.3", () => {
    let s = { ...NEW_CARD };
    for (let i = 0; i < 20; i++) s = schedule(s, 0, now);
    expect(s.ease).toBe(1.3);
  });
});

describe("cards", () => {
  it("only makes cards for facets the principle actually has", () => {
    const cards = principleCards({ principle_id: "11111111-1111-1111-1111-111111111111", code: "META-001", title: "Exclude retargeting from TOF", category: "Meta Ads", content: { simplified_explanation: "TOF se retargeting audiences exclude karo.", applies_when: ["Retargeting chal rahi ho"], common_mistakes: [] } });
    expect(cards.map((c) => c.key.split(":")[2])).toEqual(["core", "applies"]);
  });
  it("converts concept and Q&A extraction deterministically", () => {
    expect(cardFromExtracted("concept", { name: "Lookalike", definition: "Similar people" })).toEqual({ front: '"Lookalike" kya hai?', back: "Similar people" });
    expect(cardFromExtracted("principle", { title: "x" })).toBeNull();
  });
  it("apply prompt names the learner's business", () => {
    const p = applyPrompt({ front: "Q", back: "A" }, { brand_name: "PeakShilajit", product_category: "Shilajit", products_summary: null, business_stage: "scaling", country: "PK" });
    expect(p).toContain("PeakShilajit (Shilajit)");
    expect(p).toContain("AI Interpretation");
  });
});

const base: AdSet = {
  id: "a", campaign_name: "C", ad_set_name: "A", objective: "sales", funnel_stage: "tof", audience_type: "interest",
  lookalike_source: null, lookalike_min_pct: null, lookalike_max_pct: null, lookalike_source_size: null, audience_size: null,
  excludes: [], daily_budget: null, previous_daily_budget: null, post_id: null, started_on: "2026-12-01", frequency: null, status: "active",
};

describe("meta audit", () => {
  it("flags TOF that doesn't exclude retargeted audiences, and early retargeting", () => {
    const f = auditAdSets([base, { ...base, id: "r", funnel_stage: "mof", audience_type: "rt_view_content", started_on: "2026-12-01" }]);
    expect(f.map((x) => x.key)).toEqual(expect.arrayContaining(["tof_exclusions:a", "rt_early:r"]));
    const ok = auditAdSets([{ ...base, excludes: ["view_content"] }, { ...base, id: "r", funnel_stage: "mof", audience_type: "rt_view_content", started_on: "2026-12-04" }]);
    expect(ok.filter((x) => x.severity !== "info")).toEqual([]);
  });
  it("flags overlapping lookalike tiers from the same source only", () => {
    const lal = { ...base, audience_type: "lookalike" as const, lookalike_source: "view_content" as const, lookalike_source_size: 5000 };
    const f = auditAdSets([{ ...lal, id: "x", lookalike_min_pct: 0, lookalike_max_pct: 1 }, { ...lal, id: "y", lookalike_min_pct: 0.5, lookalike_max_pct: 2 }, { ...lal, id: "z", lookalike_min_pct: 2, lookalike_max_pct: 3 }]);
    expect(f.filter((x) => x.key.startsWith("lal_overlap")).map((x) => x.adSetIds)).toEqual([["x", "y"]]);
  });
  it("flags tiny and small purchase lookalike sources", () => {
    const lal = { ...base, audience_type: "lookalike" as const, lookalike_min_pct: 0, lookalike_max_pct: 1 };
    expect(auditAdSets([{ ...lal, lookalike_source: "view_content", lookalike_source_size: 50 }])[0].severity).toBe("critical");
    expect(auditAdSets([{ ...lal, lookalike_source: "purchase", lookalike_source_size: 300 }])[0].key).toBe("lal_purchase_small:a");
  });
  it("flags scaling into a saturated audience before a plain big step", () => {
    const f = auditAdSets([{ ...base, excludes: [], daily_budget: 200, previous_daily_budget: 100, frequency: 4.2 }]);
    expect(f.map((x) => x.key)).toContain("scale_saturated:a");
    expect(f.map((x) => x.key)).not.toContain("scale_step:a");
  });
  it("ignores paused ad sets and suggests reusing the engagement post", () => {
    const f = auditAdSets([{ ...base, id: "e", objective: "engagement", post_id: "123" }, { ...base, id: "s", post_id: "999" }, { ...base, id: "p", status: "paused", daily_budget: 500, previous_daily_budget: 10 }]);
    expect(f.map((x) => x.key)).toEqual(["same_post:s"]);
  });
});
