import { afterEach, describe, expect, it, vi } from "vitest";

const BASE = {
  NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321",
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "pk_test_0123456789",
  SUPABASE_SERVICE_ROLE_KEY: "sk_test_0123456789",
};

async function loadEnv(vars: Record<string, string>) {
  vi.resetModules();
  for (const k of Object.keys(process.env)) if (/^(AI_|ENABLE_|SHOPIFY_|VOICE_|AUTHORIZED_)/.test(k)) delete process.env[k];
  Object.assign(process.env, BASE, vars);
  return import("@/lib/env");
}

afterEach(() => vi.unstubAllEnvs());

describe("env", () => {
  it("disables AI when no key is present", async () => {
    const { env, aiConfigured } = await loadEnv({ AI_PROVIDER: "anthropic" });
    expect(env().AI_PROVIDER).toBe("none");
    expect(aiConfigured()).toBe(false);
  });
  it("keeps AI on with a key and never enables billing", async () => {
    const { env } = await loadEnv({ AI_PROVIDER: "anthropic", AI_PROVIDER_API_KEY: "x", ENABLE_PUBLIC_BILLING: "true" });
    expect(env().AI_PROVIDER).toBe("anthropic");
    expect(env().ENABLE_PUBLIC_BILLING).toBe(false);
  });
  it("keeps Shopify off without credentials", async () => {
    const { env } = await loadEnv({ ENABLE_SHOPIFY: "true" });
    expect(env().ENABLE_SHOPIFY).toBe(false);
  });
});

describe("costMicroUsd", () => {
  it("prices tokens per million and rounds up", async () => {
    await loadEnv({});
    const { costMicroUsd } = await import("@/lib/ai/budget");
    const price = { input: 1, output: 5, cacheRead: 0.1, perUnit: 0 };
    expect(costMicroUsd(price, { inputTokens: 1000, outputTokens: 200 })).toBe(2000);
    // Unknown model → conservative pricing, never zero
    expect(costMicroUsd(undefined, { inputTokens: 1000 })).toBeGreaterThan(0);
  });
});
