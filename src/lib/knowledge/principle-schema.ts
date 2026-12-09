import { z } from "zod";

export const PRINCIPLE_KINDS = [
  ["universal_principle", "Universal principle"], ["conditional_rule", "Conditional rule"], ["personal_preference", "Personal preference"],
  ["historical_observation", "Historical observation"], ["platform_tactic", "Platform-specific tactic"],
  ["time_sensitive", "Time-sensitive recommendation"], ["experimental_hypothesis", "Experimental hypothesis"],
] as const;

export const LIST_FIELDS = [
  ["applies_when", "Conditions under which it applies"],
  ["may_not_apply_when", "Conditions under which it may not apply"],
  ["prerequisites", "Prerequisites"],
  ["diagnostic_questions", "Diagnostic questions (from the original teaching)"],
  ["ai_diagnostic_extensions", "AI-generated diagnostic extensions (kept separate)"],
  ["warning_signs", "Warning signs"],
  ["common_mistakes", "Common mistakes"],
  ["potential_consequences", "Potential consequences"],
  ["relevant_metrics", "Relevant business metrics"],
  ["recommended_actions", "Recommended actions"],
  ["supporting_examples", "Supporting examples"],
  ["alternative_perspectives", "Contradictory or alternative perspectives"],
] as const;

const lines = z.string().optional().transform((v) => (v ?? "").split("\n").map((s) => s.trim()).filter(Boolean).slice(0, 40));
const optText = (max: number) => z.string().trim().max(max).optional().transform((v) => v || null);

export const principleFormSchema = z.object({
  title: z.string().trim().min(3).max(200),
  category: z.string().trim().min(1).max(80),
  subcategory: optText(80),
  kind: z.enum(PRINCIPLE_KINDS.map(([k]) => k) as [string, ...string[]]),
  original_source_id: z.string().uuid().optional().or(z.literal("").transform(() => undefined)).transform((v) => v ?? null),
  source_description: optText(400),
  source_reference: optText(200),
  source_quote: optText(4000),
  quote_authorized: z.string().optional().transform((v) => v === "on"),
  simplified_explanation: z.string().trim().max(4000).default(""),
  detailed_explanation: z.string().trim().max(20000).default(""),
  business_reasoning: z.string().trim().max(8000).default(""),
  applies_when: lines, may_not_apply_when: lines, prerequisites: lines, diagnostic_questions: lines, ai_diagnostic_extensions: lines,
  warning_signs: lines, common_mistakes: lines, potential_consequences: lines, relevant_metrics: lines, recommended_actions: lines,
  supporting_examples: lines, alternative_perspectives: lines,
  valid_until: z.string().optional().transform((v) => v || null),
  visibility: z.enum(["internal", "restricted", "members", "public"]),
});
