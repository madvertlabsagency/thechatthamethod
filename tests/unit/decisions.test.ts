import { describe, expect, it } from "vitest";
import { assessDecision, DECISION_TYPES, recurringMistakes, type Answer } from "@/lib/decisions/checklists";

const all = (type: string, v: Answer) => Object.fromEntries(DECISION_TYPES[type].criteria.map((c) => [c.id, v]));

describe("assessDecision", () => {
  it("covers the 13 supported decision types", () => {
    expect(Object.keys(DECISION_TYPES)).toHaveLength(13);
  });
  it("is ready only when every check is yes", () => {
    const r = assessDecision("increase_ad_budget", all("increase_ad_budget", "yes"));
    expect(r.readiness).toBe("ready");
    expect(r.recommendedTests).toEqual([]);
  });
  it("defaults unanswered critical checks to needing information", () => {
    expect(assessDecision("increase_ad_budget", {}).readiness).toBe("needs_information");
  });
  it("one critical no is high risk; two is not recommended", () => {
    const base = all("increase_ad_budget", "yes");
    expect(assessDecision("increase_ad_budget", { ...base, inventory: "no" }).readiness).toBe("high_risk");
    expect(assessDecision("increase_ad_budget", { ...base, inventory: "no", above_break_even: "no" }).readiness).toBe("not_recommended");
  });
  it("open testable assumptions require validation and produce tests", () => {
    const r = assessDecision("increase_ad_budget", { ...all("increase_ad_budget", "yes"), cac_stable: "unknown" });
    expect(r.readiness).toBe("needs_validation");
    expect(r.recommendedTests.length).toBe(1);
  });
  it("non-critical no means proceed cautiously", () => {
    expect(assessDecision("increase_ad_budget", { ...all("increase_ad_budget", "yes"), creative_depth: "no" }).readiness).toBe("proceed_cautiously");
  });
  it("rejects unknown types", () => {
    expect(() => assessDecision("nope", {})).toThrow();
  });
});

describe("recurringMistakes", () => {
  const past = [{ id: "d1", title: "Doubled budget in March", decision_type: "increase_ad_budget", created_at: "2026-03-01", answers: { inventory: "unknown" as Answer }, outcome_rating: "worse", lessons: "Check stock first" }];
  it("warns only from recorded poor outcomes", () => {
    const w = recurringMistakes("increase_ad_budget", { inventory: "no" }, past);
    expect(w).toHaveLength(1);
    expect(w[0].message).toContain("Doubled budget in March");
  });
  it("says nothing without a supporting record", () => {
    expect(recurringMistakes("increase_ad_budget", { inventory: "no" }, [])).toEqual([]);
    expect(recurringMistakes("increase_ad_budget", { inventory: "no" }, [{ ...past[0], outcome_rating: "better" }])).toEqual([]);
  });
});
