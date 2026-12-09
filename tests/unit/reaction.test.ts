import { describe, expect, it } from "vitest";
import { reactionFor } from "@/lib/mentor/reaction";
import { speakableText } from "@/lib/voice/speech";

const base = { userMessage: "kya karun?", mode: "auto", generation: "ai" };

describe("reactionFor", () => {
  it("shows warning when the reply raises a risk", () => {
    expect(reactionFor({ ...base, reply: "Pehle numbers dekhein.\n\n**Risk:** CPA break-even se upar hai." })).toBe("warning");
    expect(reactionFor({ ...base, reply: "## Khatra\nAbhi scale mat karein." })).toBe("warning");
  });
  it("uses the mode when there is no warning", () => {
    expect(reactionFor({ ...base, mode: "strict", reply: "Data lao." })).toBe("serious");
    expect(reactionFor({ ...base, mode: "partner", reply: "Chalo plan banate hain." })).toBe("business_partner");
  });
  it("appreciates only when the user reports progress or thanks", () => {
    expect(reactionFor({ ...base, userMessage: "Shukriya, pehli sale hui!", reply: "Mubarak ho." })).toBe("appreciation");
    expect(reactionFor({ ...base, reply: "Mubarak ho." })).toBe("teaching");
  });
  it("does not react to retrieval-only answers", () => {
    expect(reactionFor({ ...base, generation: "retrieval_only", reply: "**Risk:** x" })).toBe("teaching");
  });
  it("does not treat the word 'risk' mid-sentence as a warning heading", () => {
    expect(reactionFor({ ...base, reply: "Is test mein risk kam hai aur aap seekhenge." })).toBe("teaching");
  });
});

describe("speakableText", () => {
  it("strips markdown, citation markers and links", () => {
    expect(speakableText("## Jawab\n**CPA** zyada hai [S1].\n\n- Pehle [yeh](https://x.y) dekhein")).toBe("Jawab CPA zyada hai. Pehle yeh dekhein");
  });
});
