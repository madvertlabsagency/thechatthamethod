/** Strategy Builder: types, the content shape, a template skeleton and Markdown export. */
export const STRATEGY_TYPES = {
  brand_launch: "New brand launch",
  go_to_market: "Go-to-market",
  meta_ads: "Meta Ads",
  google_ads: "Google Ads",
  creative_testing: "Creative testing roadmap",
  cro: "CRO improvement",
  retention: "Customer retention",
  email: "Email marketing",
  product_research: "Product research plan",
  market_expansion: "Market expansion",
  scaling: "Scaling roadmap",
} as const;
export type StrategyType = keyof typeof STRATEGY_TYPES;

export type StrategyContent = {
  business_context: string;
  objectives: string[];
  assumptions: string[];
  target_audience: string;
  principles: { code: string; how_it_applies: string }[];
  approach: string;
  stages: { name: string; duration: string; tasks: string[] }[];
  kpis: { metric: string; target: string }[];
  risks: { risk: string; mitigation: string }[];
  testing_plan: { hypothesis: string; metric: string; duration: string }[];
  learning_outcomes: string[];
  review_date: string;
};

export const STRATEGY_SCHEMA = {
  type: "object", additionalProperties: false,
  required: ["business_context", "objectives", "assumptions", "target_audience", "principles", "approach", "stages", "kpis", "risks", "testing_plan", "learning_outcomes", "review_date"],
  properties: {
    business_context: { type: "string" },
    objectives: { type: "array", items: { type: "string" } },
    assumptions: { type: "array", items: { type: "string" } },
    target_audience: { type: "string" },
    principles: { type: "array", items: { type: "object", additionalProperties: false, required: ["code", "how_it_applies"], properties: { code: { type: "string" }, how_it_applies: { type: "string" } } } },
    approach: { type: "string" },
    stages: { type: "array", items: { type: "object", additionalProperties: false, required: ["name", "duration", "tasks"], properties: { name: { type: "string" }, duration: { type: "string" }, tasks: { type: "array", items: { type: "string" } } } } },
    kpis: { type: "array", items: { type: "object", additionalProperties: false, required: ["metric", "target"], properties: { metric: { type: "string" }, target: { type: "string" } } } },
    risks: { type: "array", items: { type: "object", additionalProperties: false, required: ["risk", "mitigation"], properties: { risk: { type: "string" }, mitigation: { type: "string" } } } },
    testing_plan: { type: "array", items: { type: "object", additionalProperties: false, required: ["hypothesis", "metric", "duration"], properties: { hypothesis: { type: "string" }, metric: { type: "string" }, duration: { type: "string" } } } },
    learning_outcomes: { type: "array", items: { type: "string" } },
    review_date: { type: "string", description: "YYYY-MM-DD" },
  },
} as const;

/** An empty, editable plan for when AI is not configured or the user prefers to write it. */
export function templateStrategy(type: StrategyType, businessContext: string, reviewDate: string): StrategyContent {
  return {
    business_context: businessContext, objectives: [], assumptions: [], target_audience: "", principles: [], approach: "",
    stages: [{ name: "Stage 1: Prepare", duration: "", tasks: [] }, { name: "Stage 2: Test", duration: "", tasks: [] }, { name: "Stage 3: Scale what works", duration: "", tasks: [] }],
    kpis: [], risks: [], testing_plan: [], learning_outcomes: [], review_date: reviewDate,
  };
}

/** Keeps only principle codes that were actually supplied as approved context. */
export function filterPrinciples(content: StrategyContent, allowed: Set<string>): StrategyContent {
  return { ...content, principles: content.principles.filter((p) => allowed.has(p.code)) };
}

export function strategyMarkdown(s: { title: string; strategy_type: string; generation: string; content: StrategyContent }, businessName: string) {
  const c = s.content;
  const list = (xs: string[]) => (xs.length ? xs.map((x) => `- ${x}`).join("\n") : "_None yet_");
  return [
    `# ${s.title}`,
    `${STRATEGY_TYPES[s.strategy_type as StrategyType] ?? s.strategy_type} strategy for ${businessName}. ${s.generation === "ai" ? "Drafted with AI from approved principles and your business data; review before acting." : "Written from a template."}`,
    `## Business context\n${c.business_context || "_Not filled in_"}`,
    `## Objectives\n${list(c.objectives)}`,
    `## Assumptions\n${list(c.assumptions)}`,
    `## Target audience\n${c.target_audience || "_Not filled in_"}`,
    `## Relevant approved principles\n${c.principles.length ? c.principles.map((p) => `- **${p.code}**: ${p.how_it_applies}`).join("\n") : "_No approved principle matched_"}`,
    `## Recommended approach\n${c.approach || "_Not filled in_"}`,
    `## Implementation stages\n${c.stages.map((st) => `### ${st.name}${st.duration ? ` (${st.duration})` : ""}\n${list(st.tasks)}`).join("\n\n")}`,
    `## KPIs\n${c.kpis.length ? c.kpis.map((k) => `- ${k.metric}: ${k.target}`).join("\n") : "_None yet_"}`,
    `## Risks\n${c.risks.length ? c.risks.map((r) => `- ${r.risk}. Mitigation: ${r.mitigation}`).join("\n") : "_None yet_"}`,
    `## Testing plan\n${c.testing_plan.length ? c.testing_plan.map((t) => `- ${t.hypothesis} (metric: ${t.metric}; ${t.duration})`).join("\n") : "_None yet_"}`,
    `## Expected learning outcomes\n${list(c.learning_outcomes)}`,
    `## Review date\n${c.review_date || "_Not set_"}`,
  ].join("\n\n");
}

/** Parses the line-based editor format back into the content shape. */
export function parseEditor(form: Record<string, string>, base: StrategyContent): StrategyContent {
  const lines = (k: string) => (form[k] ?? "").split("\n").map((l) => l.trim()).filter(Boolean);
  const pairs = (k: string) => lines(k).map((l) => { const i = l.indexOf("|"); return i > 0 ? [l.slice(0, i).trim(), l.slice(i + 1).trim()] : [l, ""]; });
  const stages = (form.stages ?? "").split(/\n(?=#)/).map((block) => {
    const [head, ...rest] = block.split("\n");
    const m = head.replace(/^#\s*/, "").match(/^(.*?)(?:\s*\((.*)\))?$/);
    return { name: (m?.[1] ?? head).trim(), duration: (m?.[2] ?? "").trim(), tasks: rest.map((t) => t.replace(/^[-*]\s*/, "").trim()).filter(Boolean) };
  }).filter((s) => s.name);
  return {
    ...base,
    business_context: form.business_context ?? base.business_context,
    objectives: lines("objectives"), assumptions: lines("assumptions"), target_audience: form.target_audience ?? "",
    approach: form.approach ?? "", stages,
    kpis: pairs("kpis").map(([metric, target]) => ({ metric, target })),
    risks: pairs("risks").map(([risk, mitigation]) => ({ risk, mitigation })),
    testing_plan: lines("testing_plan").map((l) => { const [hypothesis, metric = "", duration = ""] = l.split("|").map((x) => x.trim()); return { hypothesis, metric, duration }; }),
    learning_outcomes: lines("learning_outcomes"),
    review_date: /^\d{4}-\d{2}-\d{2}$/.test(form.review_date ?? "") ? form.review_date : base.review_date,
  };
}

export function toEditor(c: StrategyContent) {
  return {
    business_context: c.business_context, objectives: c.objectives.join("\n"), assumptions: c.assumptions.join("\n"), target_audience: c.target_audience,
    approach: c.approach, stages: c.stages.map((s) => `# ${s.name}${s.duration ? ` (${s.duration})` : ""}\n${s.tasks.map((t) => `- ${t}`).join("\n")}`).join("\n"),
    kpis: c.kpis.map((k) => `${k.metric} | ${k.target}`).join("\n"), risks: c.risks.map((r) => `${r.risk} | ${r.mitigation}`).join("\n"),
    testing_plan: c.testing_plan.map((t) => `${t.hypothesis} | ${t.metric} | ${t.duration}`).join("\n"), learning_outcomes: c.learning_outcomes.join("\n"), review_date: c.review_date,
  };
}
