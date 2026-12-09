import { describe, expect, it } from "vitest";
import { addMoney, formatMoney, fromMinor, toMinor } from "@/lib/business/money";

describe("money", () => {
  it("converts to integer minor units without float drift", () => {
    expect(toMinor(19.99, "USD")).toBe(1999);
    expect(toMinor("1,250.50", "PKR")).toBe(125050);
    expect(toMinor(500, "JPY")).toBe(500);
    expect(toMinor("", "USD")).toBeNull();
    expect(fromMinor(1999, "USD")).toBe(19.99);
  });
  it("rejects invalid input", () => {
    expect(() => toMinor("abc", "USD")).toThrow();
  });
  it("formats with currency", () => {
    expect(formatMoney(123456, "USD")).toBe("$1,234.56");
    expect(formatMoney(null, "USD")).toBe("—");
  });
  it("refuses to add different currencies", () => {
    expect(addMoney({ minor: 100, currency: "USD" }, { minor: 50, currency: "USD" })).toEqual({ minor: 150, currency: "USD" });
    expect(() => addMoney({ minor: 100, currency: "USD" }, { minor: 50, currency: "PKR" })).toThrow(/mismatch/);
  });
});
