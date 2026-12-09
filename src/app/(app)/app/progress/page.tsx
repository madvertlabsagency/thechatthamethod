import Link from "next/link";
import { LineChart } from "lucide-react";
import { Badge, EmptyState, PageHeader, SectionTitle, Stat, Surface } from "@/components/ui/primitives";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/lib/auth/session";
import { formatDate } from "@/lib/utils";

export const metadata = { title: "My Learning Progress" };

export default async function ProgressPage() {
  await requireUser();
  const supabase = await createClient();
  const [{ data: done }, { count: totalLessons }, { data: attempts }] = await Promise.all([
    supabase.from("lesson_progress").select("completed_at, academy_lessons(id, title, module_id)").order("completed_at", { ascending: false }),
    supabase.from("academy_lessons").select("id", { count: "exact", head: true }).eq("is_published", true),
    supabase.from("quiz_attempts").select("id, score, total, passed, created_at, quizzes(id, title)").order("created_at", { ascending: false }).limit(20),
  ]);
  const passedQuizzes = new Set((attempts ?? []).filter((a) => a.passed).map((a) => (a.quizzes as unknown as { id: string })?.id));
  if (!done?.length && !attempts?.length) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-8 md:px-8">
        <PageHeader eyebrow="Learning" title="My Learning Progress" />
        <EmptyState icon={<LineChart />} title="No progress yet" action={<Link href="/app/academy" className="text-sm text-indigo-soft hover:underline">Open the Academy</Link>}>Completed lessons and quiz results will appear here.</EmptyState>
      </div>
    );
  }
  return (
    <div className="mx-auto max-w-4xl px-4 py-8 md:px-8">
      <PageHeader eyebrow="Learning" title="My Learning Progress" description="Counts come from lessons you marked complete and quizzes you submitted." />
      <div className="mb-5 grid gap-4 sm:grid-cols-3">
        <Surface className="p-5"><Stat label="Lessons completed" value={`${done?.length ?? 0} / ${totalLessons ?? 0}`} /></Surface>
        <Surface className="p-5"><Stat label="Quiz attempts" value={attempts?.length ?? 0} /></Surface>
        <Surface className="p-5"><Stat label="Quizzes passed" value={passedQuizzes.size} /></Surface>
      </div>
      <div className="grid gap-5 md:grid-cols-2">
        <Surface className="p-5"><SectionTitle>Recently completed</SectionTitle>
          <ul className="space-y-2 text-sm">{(done ?? []).slice(0, 15).map((d, i) => { const l = d.academy_lessons as unknown as { id: string; title: string }; return <li key={i} className="flex justify-between gap-2"><Link href={`/app/academy/lesson/${l.id}`} className="truncate hover:underline">{l.title}</Link><span className="shrink-0 text-xs text-fg-3">{formatDate(d.completed_at)}</span></li>; })}</ul>
        </Surface>
        <Surface className="p-5"><SectionTitle>Quiz results</SectionTitle>
          <ul className="space-y-2 text-sm">{(attempts ?? []).map((a) => { const q = a.quizzes as unknown as { id: string; title: string }; return <li key={a.id} className="flex justify-between gap-2"><Link href={`/app/academy/quiz/${q.id}`} className="truncate hover:underline">{q.title}</Link><Badge tone={a.passed ? "success" : "warning"}>{a.score}/{a.total}</Badge></li>; })}</ul>
        </Surface>
      </div>
    </div>
  );
}
