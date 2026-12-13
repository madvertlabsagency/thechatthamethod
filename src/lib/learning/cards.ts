/** Study cards: generated from published principles, or stored flashcards. Pure helpers. */
export type StudyCard = {
  key: string;
  front: string;
  back: string;
  topic: string | null;
  origin: { kind: "principle"; code: string; principleId: string } | { kind: "flashcard"; sourceTitle: string | null };
};

type PublishedPrinciple = {
  principle_id: string;
  code: string;
  title: string;
  category: string;
  content: Record<string, unknown>;
};

const list = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && x.trim().length > 0) : []);
const bullets = (xs: string[]) => xs.map((x) => `- ${x}`).join("\n");

/** Up to four cards per published principle; a facet only becomes a card when the principle actually has that content. */
export function principleCards(p: PublishedPrinciple): StudyCard[] {
  const c = p.content;
  const origin = { kind: "principle" as const, code: p.code, principleId: p.principle_id };
  const out: StudyCard[] = [];
  const explain = typeof c.simplified_explanation === "string" ? c.simplified_explanation.trim() : "";
  if (explain) out.push({ key: `p:${p.principle_id}:core`, front: `${p.code}: "${p.title}" kya sikhata hai?`, back: explain, topic: p.category, origin });
  const applies = list(c.applies_when);
  if (applies.length) out.push({ key: `p:${p.principle_id}:applies`, front: `${p.title}: yeh kab apply hota hai?`, back: bullets(applies), topic: p.category, origin });
  const mistakes = list(c.common_mistakes);
  if (mistakes.length) out.push({ key: `p:${p.principle_id}:mistakes`, front: `${p.title}: aam ghaltiyan kya hain?`, back: bullets(mistakes), topic: p.category, origin });
  const warn = list(c.warning_signs);
  if (warn.length) out.push({ key: `p:${p.principle_id}:warning`, front: `${p.title}: warning signs kya hain?`, back: bullets(warn), topic: p.category, origin });
  return out;
}

/** Deterministic flashcards from accepted extraction output (concept or Q&A). */
export function cardFromExtracted(itemType: string, payload: Record<string, unknown>): { front: string; back: string } | null {
  const s = (k: string) => (typeof payload[k] === "string" ? (payload[k] as string).trim() : "");
  if (itemType === "concept" && s("name") && s("definition")) return { front: `"${s("name")}" kya hai?`, back: s("definition") };
  if (itemType === "qa" && s("question") && s("answer")) return { front: s("question"), back: s("answer") };
  if (itemType === "mistake" && s("mistake")) return { front: `Ghalti: ${s("mistake")}. Is ka nuqsan kya hai?`, back: s("consequence") || "Source mein nuqsan likha nahi." };
  return null;
}

export type BusinessBrief = { brand_name: string; product_category: string | null; products_summary: string | null; business_stage: string | null; country: string | null };

/** Prompt for the mentor to teach one card through the learner's own business and then quiz them. */
export function applyPrompt(card: Pick<StudyCard, "front" | "back">, b: BusinessBrief | null): string {
  const biz = b
    ? `Mera business: ${b.brand_name}${b.product_category ? ` (${b.product_category})` : ""}${b.products_summary ? `, products: ${b.products_summary}` : ""}${b.business_stage ? `, stage: ${b.business_stage}` : ""}${b.country ? `, market: ${b.country}` : ""}.`
    : "Mera business abhi app mein add nahi hua; ek aam eCommerce product ki misaal lo aur mujhse poocho main kya bech raha hoon.";
  return [
    `Mujhe yeh concept mere apne business ki misaal se samjhao.`,
    `Concept: ${card.front}`,
    `Approved notes: ${card.back.slice(0, 1500)}`,
    biz,
    `Pehle bataao mere case mein yeh funnel ke kis hisse (TOF / retargeting / BOF / scaling / email) par lagta hai aur practically kya karna hoga. Phir mujhse ek sawal poocho aur mera jawab check karo. Jo hissa approved notes se bahar ho use AI Interpretation likho.`,
  ].join("\n");
}
