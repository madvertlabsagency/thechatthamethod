import Link from "next/link";
import { notFound } from "next/navigation";
import { GraduationCap, MessagesSquare, Swords } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge, PageHeader, SectionTitle, Surface } from "@/components/ui/primitives";
import { createClient } from "@/lib/supabase/server";
import { formatDate } from "@/lib/utils";

type Content = Record<string, unknown> & {
  simplified_explanation?: string; detailed_explanation?: string; business_reasoning?: string; kind?: string; subcategory?: string;
  source_description?: string; source_reference?: string; source_quote?: string; quote_authorized?: boolean;
};

const LISTS: [string, string][] = [
  ["applies_when", "When it applies"],
  ["may_not_apply_when", "When it may not apply"],
  ["prerequisites", "Prerequisites"],
  ["diagnostic_questions", "Diagnostic questions (from the teaching)"],
  ["warning_signs", "Warning signs"],
  ["common_mistakes", "Common mistakes"],
  ["potential_consequences", "Potential consequences"],
  ["relevant_metrics", "Relevant metrics"],
  ["recommended_actions", "Recommended actions"],
  ["supporting_examples", "Supporting examples"],
  ["alternative_perspectives", "Contradictory or alternative perspectives"],
];

export default async function PrinciplePage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const supabase = await createClient();
  const { data: v } = await supabase.from("principle_versions").select("*").eq("code", decodeURIComponent(code)).is("superseded_at", null).maybeSingle();
  if (!v) notFound();
  const c = v.content as Content;
  const list = (k: string) => (Array.isArray(c[k]) ? (c[k] as string[]) : []);
  const teach = `Mujhe principle ${v.code} "${v.title}" sikhayein: pehle simple example se, phir batayein yeh kab apply hota hai aur kab nahi.`;
  const { data: examples } = await supabase.from("learning_examples").select("id, title, body, example_type").eq("principle_id", v.principle_id).eq("status", "published");
  const modes: [string, string][] = [
    ["Beginner", "bilkul beginner ki tarah, simple alfaaz mein"], ["Deeply", "detail mein, reasoning aur edge cases ke saath"],
    ["Through a story", "ek clearly labelled hypothetical story ke zariye"], ["Business examples", "practical eCommerce business examples ke saath"],
    ["Mathematically", "numbers aur formulas ke saath (calculations tools se)"], ["Visually", "step-by-step flow ya table ki shakal mein"],
    ["Quiz me", "mujhse 3 sawal poochein aur mere jawab check karein"], ["Challenge my understanding", "mere samajh ko challenge karein, tricky scenarios ke saath"],
  ];
  const apply = `Principle ${v.code} "${v.title}" ko mere business par apply karein. Jo information missing ho woh poochein.`;
  return (
    <div className="mx-auto max-w-4xl px-4 py-8 md:px-8 md:py-10">
      <PageHeader
        eyebrow={`${v.code} · v${v.version}`}
        title={v.title}
        description={<span className="flex flex-wrap gap-2"><Badge tone="indigo">Approved Chhatta Method Principle</Badge><Badge>{v.category}</Badge>{c.kind && <Badge>{String(c.kind).replace(/_/g, " ")}</Badge>}</span>}
        actions={
          <>
            <Button asChild><Link href={`/app/mentor?q=${encodeURIComponent(teach)}&mode=teacher`}><GraduationCap /> Teach me this</Link></Button>
            <Button asChild variant="secondary"><Link href={`/app/mentor?q=${encodeURIComponent(apply)}`}><MessagesSquare /> Apply to my business</Link></Button>
            <Button asChild variant="outline"><Link href={`/app/debate?principle=${encodeURIComponent(v.code)}`}><Swords /> Challenge this</Link></Button>
          </>
        }
      />
      <div className="space-y-5">
        <Surface className="p-6">
          <SectionTitle>Core understanding</SectionTitle>
          <p className="text-[15px] leading-relaxed">{c.simplified_explanation}</p>
          {c.detailed_explanation && <p className="mt-4 whitespace-pre-wrap text-sm leading-relaxed text-fg-2">{c.detailed_explanation}</p>}
          {c.business_reasoning && (
            <div className="mt-5 border-t border-line pt-4">
              <p className="text-xs font-medium text-fg-3">Business reasoning</p>
              <p className="mt-1 whitespace-pre-wrap text-sm text-fg-2">{c.business_reasoning}</p>
            </div>
          )}
        </Surface>
        <div className="grid gap-5 md:grid-cols-2">
          {LISTS.map(([k, label]) =>
            list(k).length ? (
              <Surface key={k} className="p-5">
                <SectionTitle>{label}</SectionTitle>
                <ul className="list-disc space-y-1.5 pl-5 text-sm text-fg-2">{list(k).map((x, i) => <li key={i}>{x}</li>)}</ul>
              </Surface>
            ) : null,
          )}
        </div>
        {list("ai_diagnostic_extensions").length > 0 && (
          <Surface className="border-violet/25 p-5">
            <SectionTitle aside={<Badge tone="violet">AI Interpretation</Badge>}>AI-generated diagnostic extensions</SectionTitle>
            <p className="mb-3 text-xs text-fg-3">Yeh sawal original teaching ka hissa nahi; AI ne extend kiye hain aur alag rakhe gaye hain.</p>
            <ul className="list-disc space-y-1.5 pl-5 text-sm text-fg-2">{list("ai_diagnostic_extensions").map((x, i) => <li key={i}>{x}</li>)}</ul>
          </Surface>
        )}
        <Surface className="p-5">
          <SectionTitle>Learn it your way</SectionTitle>
          <div className="flex flex-wrap gap-2">
            {modes.map(([label, how]) => (
              <Link key={label} href={`/app/mentor?mode=teacher&q=${encodeURIComponent(`Principle ${v.code} "${v.title}" ${how} samjhayein.`)}`} className="rounded-lg border border-line px-3 py-1.5 text-xs text-fg-2 hover:border-line-strong hover:text-fg">{label}</Link>
            ))}
          </div>
        </Surface>
        {(examples?.length ?? 0) > 0 && (
          <Surface className="p-5">
            <SectionTitle>Stories and examples</SectionTitle>
            <ul className="space-y-4">
              {examples!.map((e) => (
                <li key={e.id}>
                  <div className="flex items-center gap-2"><p className="font-medium">{e.title}</p>
                    <Badge tone={e.example_type === "documented" ? "success" : e.example_type === "calculation" ? "cyan" : "warning"}>{e.example_type === "documented" ? "Documented example" : e.example_type === "hypothetical" ? "Hypothetical" : e.example_type === "story" ? "Fictional story" : e.example_type === "analogy" ? "Analogy" : "Worked calculation"}</Badge></div>
                  <p className="mt-1 whitespace-pre-line text-sm text-fg-2" dir="auto">{e.body}</p>
                </li>
              ))}
            </ul>
          </Surface>
        )}
        <Surface className="p-5">
          <SectionTitle>Source & approval</SectionTitle>
          <dl className="grid gap-3 text-sm sm:grid-cols-2">
            <div><dt className="text-xs text-fg-3">Source</dt><dd className="mt-0.5">{c.source_description || "Recorded source"}</dd></div>
            <div><dt className="text-xs text-fg-3">Reference</dt><dd className="mt-0.5">{c.source_reference || "—"}</dd></div>
            <div><dt className="text-xs text-fg-3">Approved</dt><dd className="mt-0.5">{formatDate(v.approved_at)}</dd></div>
            <div><dt className="text-xs text-fg-3">Published</dt><dd className="mt-0.5">{formatDate(v.published_at)} · version {v.version}</dd></div>
          </dl>
          {c.quote_authorized && c.source_quote && (
            <blockquote className="mt-4 border-l-2 border-indigo/50 pl-4 text-sm italic text-fg-2" dir="auto">&ldquo;{c.source_quote}&rdquo;</blockquote>
          )}
        </Surface>
      </div>
    </div>
  );
}
