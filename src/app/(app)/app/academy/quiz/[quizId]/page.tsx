import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader, Surface } from "@/components/ui/primitives";
import { QuizRunner } from "@/components/academy/quiz-runner";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/lib/auth/session";

export default async function QuizPage({ params }: { params: Promise<{ quizId: string }> }) {
  const { quizId } = await params;
  await requireUser();
  const supabase = await createClient();
  const { data: q } = await supabase.from("quizzes").select("id, title, pass_pct, module_id").eq("id", quizId).eq("is_published", true).maybeSingle();
  if (!q) notFound();
  // Only non-answer columns are granted to learners; grading happens in submit_quiz_attempt().
  const { data: questions } = await supabase.from("quiz_questions").select("id, prompt, options").eq("quiz_id", quizId).order("position").order("id");
  return (
    <div className="mx-auto max-w-3xl px-4 py-8 md:px-8">
      <PageHeader eyebrow="Quiz" title={q.title} description={<>Pass mark {q.pass_pct}%. {q.module_id && <Link className="hover:underline" href={`/app/academy/${q.module_id}`}>Back to module</Link>}</>} />
      <Surface className="p-5"><QuizRunner quizId={q.id} questions={questions ?? []} /></Surface>
    </div>
  );
}
