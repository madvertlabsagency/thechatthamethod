import Link from "next/link";
import { notFound } from "next/navigation";
import { GraduationCap, MessagesSquare } from "lucide-react";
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
