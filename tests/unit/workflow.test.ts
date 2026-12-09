import { describe, expect, it } from "vitest";
import { allowedTransitions, isAuthoritative, KNOWLEDGE_STATUSES } from "@/lib/knowledge/workflow";
import { codePrefix, nextCode } from "@/lib/knowledge/codes";

const editor = { editor: true, mentor: false };
const mentor = { editor: false, mentor: true };

describe("knowledge workflow", () => {
  it("editors cannot approve", () => {
    expect(allowedTransitions("awaiting_mentor_approval", editor)).not.toContain("approved");
  });
  it("only mentors approve, and only from awaiting approval", () => {
    expect(allowedTransitions("awaiting_mentor_approval", mentor)).toContain("approved");
    for (const s of KNOWLEDGE_STATUSES.filter((x) => x !== "awaiting_mentor_approval")) {
      expect(allowedTransitions(s, { editor: true, mentor: true })).not.toContain("approved");
    }
  });
  it("nothing jumps straight to published without approval", () => {
    for (const s of KNOWLEDGE_STATUSES.filter((x) => x !== "approved")) {
      expect(allowedTransitions(s, { editor: true, mentor: true })).not.toContain("published");
    }
  });
  it("mentor can withdraw published knowledge", () => {
    expect(allowedTransitions("published", mentor)).toContain("withdrawn");
  });
  it("only published is authoritative", () => {
    expect(KNOWLEDGE_STATUSES.filter(isAuthoritative)).toEqual(["published"]);
  });
});

describe("principle codes", () => {
  it("builds prefixes and increments", () => {
    expect(codePrefix("Meta advertising", "Scaling")).toBe("META-SCALI");
    expect(nextCode("META-SCALE", ["META-SCALE-001", "META-SCALE-007", "OTHER-001"])).toBe("META-SCALE-008");
    expect(nextCode("NEW", [])).toBe("NEW-001");
  });
});

describe("live version withdrawal", () => {
  it("mentor can withdraw a live version while an edit is in review", () => {
    expect(allowedTransitions("editorial_review", mentor, { hasLiveVersion: true })).toContain("withdrawn");
    expect(allowedTransitions("editorial_review", mentor)).not.toContain("withdrawn");
    expect(allowedTransitions("editorial_review", editor, { hasLiveVersion: true })).not.toContain("withdrawn");
  });
});
