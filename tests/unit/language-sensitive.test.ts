import { describe, expect, it } from "vitest";
import { detectLanguage, isRtl } from "@/lib/knowledge/language";
import { detectSensitive } from "@/lib/knowledge/sensitive";

describe("detectLanguage", () => {
  it("detects English", () => expect(detectLanguage("How should I calculate my break even ROAS for this product?")).toBe("en"));
  it("detects Roman Urdu", () => expect(detectLanguage("Mujhe samajh nahi aa raha ke budget kab barhana chahiye aur kya pehle test karna hai")).toBe("roman_ur"));
  it("detects Urdu script and RTL", () => {
    expect(detectLanguage("میں اپنے کاروبار کو کیسے بڑھاؤں؟")).toBe("ur");
    expect(isRtl("میں اپنے کاروبار کو کیسے بڑھاؤں؟")).toBe(true);
  });
  it("returns unknown for empty input", () => expect(detectLanguage("  ")).toBe("unknown"));
});

describe("detectSensitive", () => {
  it("finds emails, CNICs, valid cards and API keys, masked", () => {
    const f = detectSensitive("Contact a.b@example.com, CNIC 35202-1234567-1, card 4242 4242 4242 4242, key sk-ant-abcdefghijklmnopqrstuv");
    const types = f.map((x) => x.type);
    expect(types).toEqual(expect.arrayContaining(["email", "pk_cnic", "payment_card", "api_key"]));
    for (const x of f) expect(x.sample).toContain("*");
  });
  it("ignores numbers that fail the Luhn check", () => {
    expect(detectSensitive("order 1234 5678 9012 3456").filter((x) => x.type === "payment_card")).toHaveLength(0);
  });
});
