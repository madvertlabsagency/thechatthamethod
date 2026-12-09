import Link from "next/link";
import { ShieldAlert } from "lucide-react";
import { Badge, EmptyState, PageHeader, SectionTitle, Surface } from "@/components/ui/primitives";
import { OUTCOME_LABEL } from "@/components/decisions/readiness";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/lib/auth/session";
import { DECISION_TYPES, type Answer } from "@/lib/decisions/checklists";
import { formatDate } from "@/lib/utils";

export const metadata = { title: "Mistake Vault" };

export default async function MistakesPage() {
  await requireUser();
  const supabase = await createClient();
  const { data } = await supabase.from("decisions").select("id, title, decision_type, answers, actual_outcome, outcome_rating, lessons, created_at").in("outcome_rating", ["worse", "mixed"]).order("created_at", { ascending: false });
  // Recurring patterns: checklist items left unresolved (No / Not sure) in more than one poor outcome.
  const counts = new Map<string, { question: string; ids: string[] }>();
  for (const d of data ?? []) {
    for (const c of DECISION_TYPES[d.decision_type]?.criteria ?? []) {
      const v = (d.answers as Record<string, Answer>)[c.id];
      if (v === "no" || v === "unknown") {
        const e = counts.get(c.id) ?? { question: c.question, ids: [] };
        e.ids.push(d.id); counts.set(c.id, e);
      }
    }
  }
  const patterns = [...counts.values()].filter((e) => e.ids.length >= 2).sort((a, b) => b.ids.length - a.ids.length);
  return (
    <div className="mx-auto max-w-5xl px-4 py-8 md:px-8">
      <PageHeader eyebrow="Personal" title="Mistake Vault" description="Built only from decisions you recorded with a worse or mixed outcome. Nothing here is guessed." />
      {!data?.length ? (
        <EmptyState icon={<ShieldAlert />} title="No recorded mistakes">When you review a decision in the journal and mark it worse or mixed than expected, its lesson is kept here and the Decision Lab will remind you before you repeat it.</EmptyState>
      ) : (
        <>
          {patterns.length > 0 && (
            <Surface className="mb-5 p-5">
              <SectionTitle>Recurring patterns</SectionTitle>
              <ul className="space-y-2 text-sm">{patterns.map((p) => <li key={p.question}><span className="text-fg">{p.question}</span> <span className="text-fg-3">· unresolved in {p.ids.length} decisions with poor outcomes</span></li>)}</ul>
            </Surface>
          )}
          <ul className="space-y-3">
            {data.map((d) => (
              <li key={d.id}>
                <Surface className="p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2"><Link href={`/app/decision-lab/${d.id}`} className="font-medium hover:underline">{d.title}</Link><Badge tone={d.outcome_rating === "worse" ? "critical" : "warning"}>{OUTCOME_LABEL[d.outcome_rating!]}</Badge></div>
                  <p className="mt-1 text-xs text-fg-3">{DECISION_TYPES[d.decision_type]?.label} · {formatDate(d.created_at)}</p>
                  {d.actual_outcome && <p className="mt-3 text-sm text-fg-2" dir="auto">{d.actual_outcome}</p>}
                  {d.lessons && <p className="mt-2 text-sm" dir="auto"><span className="text-fg-3">Lesson: </span>{d.lessons}</p>}
                </Surface>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
