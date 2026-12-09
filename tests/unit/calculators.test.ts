import { describe, expect, it } from "vitest";
import { breakEvenRoas, contributionMargin } from "@/lib/business/calculators";

describe("contributionMargin", () => {
  it("computes margin from price and variable costs", () => {
    const r = contributionMargin({ price: 50, productCost: 15, shippingCost: 5, paymentFeePct: 3, paymentFeeFixed: 0.3 });
    // fees = 1.5 + 0.3 = 1.8; variable = 15 + 5 + 1.8 = 21.8; margin = 28.2
    expect(r.variableCostsPerOrder).toBe(21.8);
    expect(r.contributionMarginPerOrder).toBe(28.2);
    expect(r.contributionMarginPct).toBe(56.4);
  });
  it("removes included tax and accounts for returns", () => {
    const r = contributionMargin({ price: 120, productCost: 40, taxPct: 20, returnRatePct: 10 });
    // net of tax = 100; after returns = 90; margin = 50
    expect(r.netRevenuePerOrder).toBe(90);
    expect(r.contributionMarginPerOrder).toBe(50);
  });
  it("rejects a non-positive price", () => {
    expect(() => contributionMargin({ price: 0, productCost: 1 })).toThrow();
  });
});

describe("breakEvenRoas", () => {
  it("is price divided by contribution margin", () => {
    const r = breakEvenRoas({ price: 40, productCost: 10, shippingCost: 10 });
    expect(r.breakEvenRoas).toBe(2);
    expect(r.maxCpa).toBe(20);
  });
  it("returns null when the margin is not positive", () => {
    const r = breakEvenRoas({ price: 20, productCost: 15, shippingCost: 8 });
    expect(r.breakEvenRoas).toBeNull();
    expect(r.maxCpa).toBe(0);
  });
});
