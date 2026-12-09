/** Shared configuration for the knowledge vaults (case studies, frameworks, experiences, learning examples). */
export const VAULT_KINDS = ["case_study", "framework", "experience", "example"] as const;
export type VaultKind = (typeof VAULT_KINDS)[number];

export type VaultField = {
  name: string;
  label: string;
  type: "text" | "textarea" | "lines" | "codes" | "checkbox" | "select" | "metrics";
  options?: readonly string[];
  required?: boolean;
  hint?: string;
};

const VISIBILITY = { name: "visibility", label: "Visibility", type: "select", options: ["members", "public", "restricted", "internal"] } as const;

export const VAULT: Record<VaultKind, { table: string; slug: string; label: string; plural: string; titleField: string; fields: VaultField[] }> = {
  case_study: {
    table: "case_studies", slug: "case-studies", label: "Case study", plural: "Case Studies", titleField: "title",
    fields: [
      { name: "title", label: "Title", type: "text", required: true },
      { name: "is_hypothetical", label: "Hypothetical / illustrative (not a real business)", type: "checkbox", hint: "Real case studies need a linked source before they can be published." },
      { name: "business_name", label: "Business name (only with permission)", type: "text" },
      { name: "industry", label: "Industry", type: "text" },
      { name: "topic", label: "Topic", type: "text", hint: "e.g. Meta scaling, COD returns, pricing" },
      { name: "market", label: "Market", type: "text" },
      { name: "business_model", label: "Business model", type: "text" },
      { name: "business_stage", label: "Business stage", type: "text" },
      { name: "original_situation", label: "Original situation", type: "textarea" },
      { name: "problem", label: "Problem", type: "textarea" },
      { name: "strategy", label: "Strategy", type: "textarea" },
      { name: "execution", label: "Execution", type: "textarea" },
      { name: "outcome", label: "Outcome", type: "textarea" },
      { name: "verified_metrics", label: "Verified metrics", type: "metrics", hint: "One per line as label: value. Only include numbers backed by the linked source." },
      { name: "lessons", label: "Lessons", type: "lines", hint: "One per line" },
      { name: "applicable_principle_ids", label: "Applicable principle codes", type: "codes", hint: "Comma-separated" },
      { name: "verification_status", label: "Verification", type: "select", options: ["unverified", "verified", "disputed"] },
      VISIBILITY,
    ],
  },
  framework: {
    table: "frameworks", slug: "frameworks", label: "Framework", plural: "Frameworks & Playbooks", titleField: "name",
    fields: [
      { name: "name", label: "Name", type: "text", required: true },
      { name: "summary", label: "Summary", type: "textarea" },
      { name: "steps", label: "Steps", type: "lines", hint: "One step per line, in order" },
      VISIBILITY,
    ],
  },
  experience: {
    table: "mentor_experiences", slug: "experiences", label: "Experience", plural: "Experience Vault", titleField: "title",
    fields: [
      { name: "title", label: "Title", type: "text", required: true },
      { name: "industry", label: "Industry", type: "text" },
      { name: "summary", label: "What happened (as told in the source)", type: "textarea" },
      { name: "lessons", label: "Lessons", type: "lines", hint: "One per line" },
      VISIBILITY,
    ],
  },
  example: {
    table: "learning_examples", slug: "examples", label: "Story / example", plural: "Story Engine", titleField: "title",
    fields: [
      { name: "title", label: "Title", type: "text", required: true },
      { name: "example_type", label: "Type", type: "select", options: ["analogy", "story", "hypothetical", "documented", "calculation"], hint: "\"documented\" needs a linked source; others are shown to learners with their type label." },
      { name: "body", label: "Body (Markdown)", type: "textarea", required: true },
      { name: "principle_id", label: "Principle code", type: "codes", hint: "One principle code" },
      VISIBILITY,
    ],
  },
};

export function kindFromSlug(slug: string): VaultKind | null {
  return (VAULT_KINDS.find((k) => VAULT[k].slug === slug) ?? null);
}

/** Parse "label: value" lines into metric objects. */
export function parseMetrics(text: string) {
  return text.split("\n").map((l) => l.trim()).filter(Boolean).map((l) => {
    const i = l.indexOf(":");
    return i > 0 ? { label: l.slice(0, i).trim(), value: l.slice(i + 1).trim() } : { label: l, value: "" };
  });
}

export function parseLines(text: string) {
  return text.split("\n").map((l) => l.trim()).filter(Boolean);
}

export function parseCodes(text: string) {
  return [...new Set(text.split(/[,\s]+/).map((c) => c.trim().toUpperCase()).filter(Boolean))];
}
