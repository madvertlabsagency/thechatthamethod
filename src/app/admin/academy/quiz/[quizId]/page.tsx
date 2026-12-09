import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge, Notice, PageHeader, SectionTitle, Surface } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { requireRole, KNOWLEDGE_STAFF } from "@/lib/auth/session";
import { deleteRow, setPublished } from "../../actions";
import { QuestionForm } from "../../forms";

export default async function QuizAdmin({ params, searchParams }: { params: Promise<{ quizId: string }>; searchParams: Promise<{ error?: string }> }) {
  const { quizId } = await params;
  const { error } = await searchParams;
  await requireRole(KNOWLEDGE_STAFF);
  const supabase = await createClient();
  const { data: q } = await supabase.from("quizzes").select("*").eq("id", quizId).maybeSingle();
  if (!q) notFound();
  // Answer keys are hidden from the user role; read them with the service client after the staff check above.
  const { data: questions } = await createServiceClient().from("quiz_questions").select("*").eq("quiz_id", quizId).order("position");
  const back = `/admin/academy/quiz/${quizId}`;
  return (
    <div className="mx-auto max-w-4xl px-4 py-8 md:px-8">
      <PageHeader eyebrow="Quiz Builder" title={q.title} description={<Link className="hover:underline" href={`/admin/academy/${q.module_id}`}>Back to module</Link>}
        actions={<form action={setPublished}><input type="hidden" name="table" value="quizzes" /><input type="hidden" name="id" value={q.id} /><input type="hidden" name="value" value={String(!q.is_published)} /><input type="hidden" name="back" value={back} /><Button type="submit" size="sm" variant={q.is_published ? "ghost" : "primary"}>{q.is_published ? "Unpublish" : "Publish quiz"}</Button></form>} />
      {error === "empty_quiz" && <Notice tone="warning" className="mb-4">Add at least one question before publishing.</Notice>}
      <ol className="mb-6 space-y-3">
        {(questions ?? []).map((x, i) => (
          <li key={x.id}><Surface className="p-4">
            <div className="flex items-start justify-between gap-3"><p className="text-sm font-medium" dir="auto">{i + 1}. {x.prompt}</p>
              <form action={deleteRow}><input type="hidden" name="table" value="quiz_questions" /><input type="hidden" name="id" value={x.id} /><input type="hidden" name="back" value={back} /><Button type="submit" size="sm" variant="ghost">Delete</Button></form></div>
            <ul className="mt-2 space-y-1 text-sm">{x.options.map((o: string, k: number) => <li key={k} className={k === x.correct_index ? "text-success" : "text-fg-2"} dir="auto">{k === x.correct_index ? "Correct: " : ""}{o}</li>)}</ul>
            {x.explanation && <p className="mt-2 text-xs text-fg-3" dir="auto">{x.explanation}</p>}
          </Surface></li>
        ))}
      </ol>
      <Surface className="p-5"><SectionTitle>Add a question</SectionTitle><QuestionForm quizId={quizId} /></Surface>
      <p className="mt-3 text-xs text-fg-3">Status: {q.is_published ? <Badge tone="success">published</Badge> : <Badge>draft</Badge>} · grading happens on the server; learners never receive the answer key before submitting.</p>
    </div>
  );
}
