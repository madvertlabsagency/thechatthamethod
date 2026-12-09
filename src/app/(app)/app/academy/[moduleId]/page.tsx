import Link from "next/link";
import { notFound } from "next/navigation";
import { CheckCircle2, Circle, ListChecks } from "lucide-react";
import { Badge, PageHeader, SectionTitle, Surface } from "@/components/ui/primitives";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/lib/auth/session";

export default async function ModulePage({ params }: { params: Promise<{ moduleId: string }> }) {
  const { moduleId } = await params;
  await requireUser();
  const supabase = await createClient();
  const { data: m } = await supabase.from("academy_modules").select("id, title, summary, academy_categories(name)").eq("id", moduleId).eq("is_published", true).maybeSingle();
  if (!m) notFound();
  const [{ data: lessons }, { data: quizzes }, { data: done }, { data: attempts }] = await Promise.all([
    supabase.from("academy_lessons").select("id, title, est_minutes").eq("module_id", moduleId).eq("is_published", true).order("position"),
    supabase.from("quizzes").select("id, title, pass_pct").eq("module_id", moduleId).eq("is_published", true),
    supabase.from("lesson_progress").select("lesson_id"),
    supabase.from("quiz_attempts").select("quiz_id, score, total, passed").order("created_at", { ascending: false }),
  ]);
  const doneSet = new Set((done ?? []).map((d) => d.lesson_id));
  return (
    <div className="mx-auto max-w-3xl px-4 py-8 md:px-8">
      <PageHeader eyebrow={(m.academy_categories as unknown as { name: string })?.name ?? "Academy"} title={m.title} description={m.summary ?? undefined} />
      <Surface className="p-2">
        <ol>
          {(lessons ?? []).map((l, i) => (
            <li key={l.id}>
              <Link href={`/app/academy/lesson/${l.id}`} className="flex items-center gap-3 rounded-lg px-3 py-3 hover:bg-white/[0.03]">
                {doneSet.has(l.id) ? <CheckCircle2 className="size-5 text-success" aria-label="Completed" /> : <Circle className="size-5 text-fg-3" aria-label="Not completed" />}
                <span className="flex-1"><span className="mr-2 text-fg-3">{i + 1}.</span>{l.title}</span>
                {l.est_minutes && <span className="text-xs text-fg-3">{l.est_minutes} min</span>}
              </Link>
            </li>
          ))}
          {!lessons?.length && <li className="px-3 py-3 text-sm text-fg-3">No published lessons yet.</li>}
        </ol>
      </Surface>
      {(quizzes?.length ?? 0) > 0 && (
        <Surface className="mt-5 p-5">
          <SectionTitle>Quizzes</SectionTitle>
          <ul className="space-y-2">{quizzes!.map((q) => {
            const best = (attempts ?? []).filter((a) => a.quiz_id === q.id).sort((a, b) => b.score / b.total - a.score / a.total)[0];
            return (
              <li key={q.id} className="flex items-center justify-between gap-2">
                <Link href={`/app/academy/quiz/${q.id}`} className="flex items-center gap-2 hover:underline"><ListChecks className="size-4 text-indigo-soft" />{q.title}</Link>
                {best ? <Badge tone={best.passed ? "success" : "warning"}>best {best.score}/{best.total}</Badge> : <Badge>not attempted</Badge>}
              </li>
            );
          })}</ul>
        </Surface>
      )}
    </div>
  );
}
