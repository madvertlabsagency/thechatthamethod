import Link from "next/link";
import { NotebookPen } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { Badge, EmptyState, PageHeader, Surface } from "@/components/ui/primitives";
import { FINAL_LABEL, OUTCOME_LABEL, ReadinessBadge } from "@/components/decisions/readiness";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/lib/auth/session";
import { DECISION_TYPES } from "@/lib/decisions/checklists";
import { formatDate } from "@/lib/utils";
import { deleteDecision } from "../decision-lab/actions";

export const metadata = { title: "Decision Journal" };

export default async function JournalPage() {
  await requireUser();
  const supabase = await createClient();
  const { data } = await supabase.from("decisions").select("id, title, decision_type, readiness, final_decision, reasoning, expected_outcome, review_date, actual_outcome, outcome_rating, lessons, status, created_at, businesses(brand_name)").neq("status", "draft").order("created_at", { ascending: false });
  const today = new Date().toISOString().slice(0, 10);
  const due = (data ?? []).filter((d) => d.status === "decided" && d.review_date && d.review_date <= today);
  return (
    <div className="mx-auto max-w-5xl px-4 py-8 md:px-8">
      <PageHeader eyebrow="Personal" title="Decision Journal" description="Your recorded decisions, why you made them, and what actually happened. Only you can see this. Export it from Settings."
        actions={<Link href="/app/decision-lab/new" className={buttonVariants({ variant: "secondary" })}>New decision</Link>} />
      {due.length > 0 && (
        <Surface className="mb-5 border-warning/30 p-4 text-sm">
          <p className="font-medium text-warning">Due for review</p>
          <ul className="mt-1 space-y-1">{due.map((d) => <li key={d.id}><Link className="hover:underline" href={`/app/decision-lab/${d.id}`}>{d.title}</Link> <span className="text-fg-3">· review date {formatDate(d.review_date!)}</span></li>)}</ul>
        </Surface>
      )}
      {!data?.length ? (
        <EmptyState icon={<NotebookPen />} title="Nothing recorded yet">Decisions you save from the Decision Lab appear here with their outcomes.</EmptyState>
      ) : (
        <ul className="space-y-3">
          {data.map((d) => (
            <li key={d.id}>
              <Surface className="p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Link href={`/app/decision-lab/${d.id}`} className="font-medium hover:underline">{d.title}</Link>
                  <div className="flex flex-wrap gap-1.5"><ReadinessBadge r={d.readiness} />{d.final_decision && <Badge tone="indigo">{FINAL_LABEL[d.final_decision]}</Badge>}{d.outcome_rating && <Badge tone={d.outcome_rating === "worse" ? "critical" : d.outcome_rating === "mixed" ? "warning" : "success"}>{OUTCOME_LABEL[d.outcome_rating]}</Badge>}</div>
                </div>
                <p className="mt-1 text-xs text-fg-3">{DECISION_TYPES[d.decision_type]?.label} · {(d.businesses as unknown as { brand_name: string } | null)?.brand_name ?? "No business"} · {formatDate(d.created_at)}</p>
                <dl className="mt-3 grid gap-3 text-sm md:grid-cols-2">
                  {d.reasoning && <div><dt className="text-xs text-fg-3">Reasoning</dt><dd className="text-fg-2" dir="auto">{d.reasoning}</dd></div>}
                  {d.expected_outcome && <div><dt className="text-xs text-fg-3">Expected</dt><dd className="text-fg-2" dir="auto">{d.expected_outcome}</dd></div>}
                  {d.actual_outcome && <div><dt className="text-xs text-fg-3">Actual</dt><dd className="text-fg-2" dir="auto">{d.actual_outcome}</dd></div>}
                  {d.lessons && <div><dt className="text-xs text-fg-3">Lesson</dt><dd className="text-fg-2" dir="auto">{d.lessons}</dd></div>}
                </dl>
                <form action={deleteDecision} className="mt-3"><input type="hidden" name="id" value={d.id} /><button type="submit" className="text-xs text-fg-3 hover:text-critical">Delete</button></form>
              </Surface>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
