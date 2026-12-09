import "server-only";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { ToolSpec } from "@/lib/ai/types";
import { breakEvenRoas, contributionMargin } from "@/lib/business/calculators";
import { searchKnowledge } from "@/lib/knowledge/retrieval";
import { businessContextText } from "./business-context";

/**
 * Server-side tools available to the mentor. Every tool validates its input with Zod and
 * runs with the *user's* Supabase client, so RLS authorises every read. No tool can run
 * SQL, shell commands or arbitrary HTTP. Phase 1 tools are read-only / pure calculations.
 */
const unitEconomics = z.object({
  currency: z.string().regex(/^[A-Z]{3}$/),
  price: z.number().positive(),
  productCost: z.number().min(0),
  shippingCost: z.number().min(0).optional(),
  paymentFeePct: z.number().min(0).max(100).optional(),
  paymentFeeFixed: z.number().min(0).optional(),
  otherVariableCost: z.number().min(0).optional(),
  returnRatePct: z.number().min(0).max(100).optional(),
  taxPct: z.number().min(0).max(100).optional(),
});

const ueSchema = {
  type: "object",
  properties: {
    currency: { type: "string", description: "ISO 4217 code; all amounts must be in this currency" },
    price: { type: "number", description: "Selling price per order after discounts" },
    productCost: { type: "number" },
    shippingCost: { type: "number" },
    paymentFeePct: { type: "number" },
    paymentFeeFixed: { type: "number" },
    otherVariableCost: { type: "number" },
    returnRatePct: { type: "number" },
    taxPct: { type: "number" },
  },
  required: ["currency", "price", "productCost"],
  additionalProperties: false,
};

export const MENTOR_TOOLS: ToolSpec[] = [
  {
    name: "search_approved_knowledge",
    description: "Search approved, published Chhatta Method principles and source excerpts. Returns items as data with titles and references.",
    input_schema: {
      type: "object",
      properties: { query: { type: "string" }, category: { type: "string" } },
      required: ["query"],
      additionalProperties: false,
    },
  },
  {
    name: "get_business_context",
    description: "Get the profile of the business attached to this conversation (user-entered figures).",
    input_schema: { type: "object", properties: {}, additionalProperties: false },
  },
  {
    name: "calculate_contribution_margin",
    description: "Deterministic contribution margin per order. Use instead of mental arithmetic.",
    input_schema: ueSchema,
  },
  {
    name: "calculate_break_even_roas",
    description: "Deterministic break-even ROAS and maximum CPA from unit economics.",
    input_schema: ueSchema,
  },
];

export function makeToolRunner(ctx: { supabase: SupabaseClient; businessId: string | null }) {
  return async (name: string, input: unknown): Promise<{ content: string; isError?: boolean }> => {
    switch (name) {
      case "search_approved_knowledge": {
        const args = z.object({ query: z.string().min(2).max(500), category: z.string().max(80).optional() }).parse(input);
        const { items } = await searchKnowledge(ctx.supabase, args.query, { limit: 4, category: args.category });
        if (!items.length) return { content: "No approved knowledge matched." };
        return {
          content: items
            .map((i) => `${i.kind === "principle" ? "PRINCIPLE" : "SOURCE"} ${i.code ?? ""} "${i.title}" (${i.reference ?? "no ref"}): ${i.content.slice(0, 700)}`)
            .join("\n---\n"),
        };
      }
      case "get_business_context": {
        if (!ctx.businessId) return { content: "No business is attached to this conversation." };
        const text = await businessContextText(ctx.supabase, ctx.businessId);
        return text ? { content: text } : { content: "Business not found or access denied.", isError: true };
      }
      case "calculate_contribution_margin": {
        const args = unitEconomics.parse(input);
        return { content: JSON.stringify({ currency: args.currency, ...contributionMargin(args) }) };
      }
      case "calculate_break_even_roas": {
        const args = unitEconomics.parse(input);
        return { content: JSON.stringify({ currency: args.currency, ...breakEvenRoas(args) }) };
      }
      default:
        return { content: `Unknown tool ${name}`, isError: true };
    }
  };
}
