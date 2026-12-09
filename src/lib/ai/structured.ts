import "server-only";
import { getChatProvider } from "@/lib/ai/provider";
import { BudgetExceededError, costMicroUsd, finalizeUsage, getPricing, releaseUsage, reserveUsage } from "@/lib/ai/budget";
import { estimateTokens } from "@/lib/knowledge/chunker";
import { log } from "@/lib/log";

export type StructuredResult<T> =
  | { ok: true; data: T; model: string }
  | { ok: false; reason: "not_configured" | "budget" | "error" };

/**
 * One budget-guarded structured JSON call. Reserves an estimate first, records actual
 * usage after, and releases the reservation on failure. Never throws for budget/provider
 * problems: callers render a labelled deterministic fallback instead.
 */
export async function runStructured<T>(opts: {
  feature: string; userId: string; orgId: string | null; model: string;
  system: string; prompt: string; schema: Record<string, unknown>; maxTokens: number;
}): Promise<StructuredResult<T>> {
  const provider = getChatProvider();
  if (!provider) return { ok: false, reason: "not_configured" };
  const pricing = await getPricing();
  const estimate = costMicroUsd(pricing[opts.model], { inputTokens: estimateTokens(opts.system + opts.prompt), outputTokens: opts.maxTokens });
  let reservation: string | null = null;
  try {
    reservation = await reserveUsage({ userId: opts.userId, orgId: opts.orgId, feature: opts.feature, estimateMicroUsd: estimate });
  } catch (e) {
    if (e instanceof BudgetExceededError) return { ok: false, reason: "budget" };
    log("error", "ai.reserve_failed", { feature: opts.feature, error: (e as Error).message });
    return { ok: false, reason: "error" };
  }
  try {
    const res = await provider.completeJson<T>({ model: opts.model, system: opts.system, prompt: opts.prompt, schema: opts.schema, maxTokens: opts.maxTokens });
    await finalizeUsage(reservation, { provider: provider.name, model: res.model, usage: res.usage });
    return { ok: true, data: res.data, model: res.model };
  } catch (e) {
    await releaseUsage(reservation);
    log("warn", "ai.structured_failed", { feature: opts.feature, error: (e as Error).message });
    return { ok: false, reason: "error" };
  }
}
