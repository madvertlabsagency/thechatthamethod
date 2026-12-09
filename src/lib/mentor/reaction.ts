/**
 * Picks the mentor presence state shown after a reply. Deterministic and explainable:
 * it reacts to the selected mode, explicit warning language in the reply, and the
 * user's own words. It never claims to read emotion and never changes the reply.
 */
export type Reaction = "teaching" | "warning" | "serious" | "appreciation" | "business_partner";

const WARNING = /(^|\n)\s*(#+\s*)?(\*\*)?\s*(⚠|warning|risk|risks|red flag|stop|caution|khatra|khatr[ae]|nuqsan|nuksan|mat kar(?:ein|o)|ruk(?:ein|o| jayein)|scale (?:na|mat) kar)/i;
const APPRECIATION = /\b(shukriya|shukria|thanks|thank you|jazakallah|alhamdulillah|kamyab|profit (?:hua|aya|ho gaya)|sale (?:hui|aayi|aai)|break[- ]?even (?:ho gaya|hua)|first sale|it worked|kaam kar gaya)\b/i;

export function reactionFor({ reply, userMessage, mode, generation }: { reply: string; userMessage: string; mode?: string | null; generation: string }): Reaction {
  if (generation !== "ai") return "teaching";
  if (WARNING.test(reply)) return "warning";
  if (mode === "strict") return "serious";
  if (APPRECIATION.test(userMessage)) return "appreciation";
  if (mode === "partner") return "business_partner";
  return "teaching";
}
