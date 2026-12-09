import { Badge, PageHeader, SectionTitle, Surface } from "@/components/ui/primitives";
import { requireRole, KNOWLEDGE_STAFF } from "@/lib/auth/session";
import { MENTOR_PROMPT_VERSION, mentorSystemPrompt } from "@/lib/ai/prompts/mentor-system";
import { getMentorPresentation } from "@/lib/mentor/branding";
import { env } from "@/lib/env";

export const metadata = { title: "Response Rules" };

export default async function RulesPage() {
  await requireRole(KNOWLEDGE_STAFF);
  const m = await getMentorPresentation();
  const e = env();
  return (
    <div className="mx-auto max-w-4xl px-4 py-8 md:px-8">
      <PageHeader eyebrow="Mentor settings" title="Response Rules" description="The mentor system prompt is version-controlled in the repository (src/lib/ai/prompts). Changes require a code review and the AI evaluation suite before deployment." />
      <Surface className="mb-5 p-5">
        <SectionTitle>Model routing</SectionTitle>
        <dl className="grid gap-2 text-sm sm:grid-cols-2">
          <div><dt className="text-fg-3">Provider</dt><dd>{e.AI_PROVIDER}</dd></div>
          <div><dt className="text-fg-3">Prompt version</dt><dd><Badge tone="indigo">{MENTOR_PROMPT_VERSION}</Badge></dd></div>
          <div><dt className="text-fg-3">Routine chat model</dt><dd className="font-mono text-xs">{e.AI_CHAT_MODEL}</dd></div>
          <div><dt className="text-fg-3">Complex decisions model</dt><dd className="font-mono text-xs">{e.AI_REASONING_MODEL}</dd></div>
          <div><dt className="text-fg-3">Extraction model</dt><dd className="font-mono text-xs">{e.AI_EXTRACTION_MODEL}</dd></div>
          <div><dt className="text-fg-3">Embeddings</dt><dd className="font-mono text-xs">{e.AI_EMBEDDING_PROVIDER === "none" ? "not configured" : `${e.AI_EMBEDDING_PROVIDER} / ${e.AI_EMBEDDING_MODEL}`}</dd></div>
        </dl>
      </Surface>
      <Surface className="p-5">
        <SectionTitle>System prompt ({MENTOR_PROMPT_VERSION})</SectionTitle>
        <pre className="max-h-[70vh] overflow-auto whitespace-pre-wrap rounded-lg bg-bg-2 p-4 font-mono text-[12px] leading-relaxed text-fg-2">{mentorSystemPrompt({ mentorName: m.mentorName, branded: m.branded })}</pre>
      </Surface>
    </div>
  );
}
