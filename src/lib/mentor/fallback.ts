import type { RetrievedItem } from "@/lib/knowledge/retrieval";
import type { Citation } from "./context";

/**
 * Deterministic, clearly-labelled answer used when AI generation is unavailable
 * (no provider configured, or budget exhausted). It never pretends to be AI reasoning:
 * it shows what the approved knowledge base contains for the question.
 */
export function retrievalOnlyAnswer(opts: {
  reason: "not_configured" | "budget" | "error";
  items: RetrievedItem[];
  citations: Citation[];
}) {
  const header =
    opts.reason === "budget"
      ? "**AI usage limit reached.** Aaj ki AI limit poori ho chuki hai, is liye main AI se naya jawab generate nahi kar raha. Neeche approved knowledge base se seedha relevant material hai."
      : opts.reason === "error"
        ? "**AI provider se jawab nahi mil saka.** Neeche approved knowledge base se seedha relevant material hai; thori der baad dobara try karein."
        : "**Retrieval-only mode.** AI provider abhi configure nahi hai, is liye yeh jawab AI ne generate nahi kiya. Neeche approved knowledge base se seedha relevant material hai.";

  if (!opts.items.length) {
    return `${header}\n\nIs sawal se mutaliq koi approved Chhatta Method teaching abhi knowledge base mein nahi mili. Jab AI configure hoga, general guidance **AI Interpretation** label ke saath di jayegi, mentor teaching ke taur par nahi.`;
  }
  const lines = opts.items.map((it, i) => {
    const c = opts.citations[i];
    const label = it.kind === "principle" ? "Approved Chhatta Method Principle" : "Approved Source Excerpt";
    const body = it.content.split("\n").filter(Boolean).slice(0, 3).join(" ").slice(0, 420);
    return `**${label}: ${c.title}** [${c.marker}]\n${body}${c.reference ? `\n_Source reference: ${c.reference}_` : ""}`;
  });
  return `${header}\n\n${lines.join("\n\n")}`;
}
