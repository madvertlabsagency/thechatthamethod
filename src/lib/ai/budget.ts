import "server-only";
import { cache } from "react";
import { createServiceClient } from "@/lib/supabase/server";
import type { TokenUsage } from "./types";

export class BudgetExceededError extends Error {
  constructor(public scope: string) {
    super(`AI budget limit reached (${scope})`);
  }
}

type Price = { input: number; output: number; cacheRead: number; perUnit: number };

export const getPricing = cache(async (): Promise<Record<string, Price>> => {
  const { data } = await createServiceClient().from("ai_model_pricing").select("*");
  return Object.fromEntries(
    (data ?? []).map((p) => [
      p.model,
      { input: Number(p.input_per_mtok_usd), output: Number(p.output_per_mtok_usd), cacheRead: Number(p.cache_read_per_mtok_usd), perUnit: Number(p.per_unit_usd) },
    ]),
  );
});

/** Cost in micro-USD. Unknown models are priced conservatively (Opus-tier) so limits still hold. */
export function costMicroUsd(price: Price | undefined, u: Partial<TokenUsage> & { units?: number }) {
  const p = price ?? { input: 5, output: 25, cacheRead: 0.5, perUnit: 0 };
  const usd =
    ((u.inputTokens ?? 0) * p.input + (u.outputTokens ?? 0) * p.output + (u.cacheReadTokens ?? 0) * p.cacheRead) / 1_000_000 +
    (u.units ?? 0) * p.perUnit;
  return Math.ceil(usd * 1_000_000);
}

export async function reserveUsage(args: { userId: string | null; orgId: string | null; feature: string; estimateMicroUsd: number }) {
  const { data, error } = await createServiceClient().rpc("reserve_ai_usage", {
    p_user: args.userId,
    p_org: args.orgId,
    p_feature: args.feature,
    p_estimated_micro_usd: Math.max(1, Math.ceil(args.estimateMicroUsd)),
  });
  if (error) {
    const m = /budget_exceeded:(\w+)/.exec(error.message);
    if (m) throw new BudgetExceededError(m[1]);
    throw new Error(`Usage reservation failed: ${error.message}`);
  }
  return data as string;
}

export async function finalizeUsage(reservationId: string, args: { provider: string; model: string; usage: TokenUsage; units?: number }) {
  const pricing = await getPricing();
  const cost = costMicroUsd(pricing[args.model], { ...args.usage, units: args.units });
  await createServiceClient().rpc("finalize_ai_usage", {
    p_reservation: reservationId,
    p_provider: args.provider,
    p_model: args.model,
    p_input: args.usage.inputTokens,
    p_output: args.usage.outputTokens,
    p_cache_read: args.usage.cacheReadTokens,
    p_units: args.units ?? 0,
    p_cost_micro_usd: cost,
  });
  return cost;
}

export async function releaseUsage(reservationId: string) {
  await createServiceClient().rpc("release_ai_usage", { p_reservation: reservationId });
}
