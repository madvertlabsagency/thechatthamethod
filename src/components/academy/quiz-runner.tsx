"use client";
import { useState, useTransition } from "react";
import { CheckCircle2, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/primitives";
import { submitQuiz, type QuizResult } from "@/app/(app)/app/academy/actions";
import { cn } from "@/lib/utils";

type Q = { id: string; prompt: string; options: string[] };

export function QuizRunner({ quizId, questions }: { quizId: string; questions: Q[] }) {
  const [answers, setAnswers] = useState<(number | null)[]>(questions.map(() => null));
  const [result, setResult] = useState<QuizResult | null>(null);
  const [pending, start] = useTransition();
  const graded = result && !("error" in result) ? result : null;
  const reset = () => { setAnswers(questions.map(() => null)); setResult(null); };
  return (
    <div className="space-y-4">
      {graded && (
        <div role="status" className={cn("rounded-xl border p-4", graded.passed ? "border-success/30 bg-success/5" : "border-warning/30 bg-warning/5")}>
          <p className="text-lg font-semibold">{graded.score} / {graded.total} correct</p>
          <p className="text-sm text-fg-2">{graded.passed ? "Passed." : `Pass mark is ${graded.pass_pct}%. Review the explanations and try again.`}</p>
        </div>
      )}
      <ol className="space-y-4">
        {questions.map((q, i) => {
          const r = graded?.results[i];
          return (
            <li key={q.id} className="rounded-xl border border-line p-4">
              <fieldset disabled={!!graded}>
                <legend className="mb-3 text-sm font-medium" dir="auto">{i + 1}. {q.prompt}</legend>
                <div className="space-y-2">
                  {q.options.map((o, k) => (
                    <label key={k} className={cn("flex cursor-pointer items-center gap-3 rounded-lg border px-3 py-2 text-sm transition-colors",
                      r ? (k === r.correct_index ? "border-success/50 bg-success/10" : k === r.chosen_index ? "border-critical/50 bg-critical/10" : "border-line") : answers[i] === k ? "border-indigo/60 bg-indigo/10" : "border-line hover:border-line-strong")}>
                      <input type="radio" name={`q${i}`} className="accent-indigo" checked={answers[i] === k} onChange={() => setAnswers(answers.map((a, j) => (j === i ? k : a)))} />
                      <span dir="auto">{o}</span>
                    </label>
                  ))}
                </div>
                {r && (
                  <p className="mt-3 flex gap-2 text-sm text-fg-2">
                    {r.correct ? <CheckCircle2 className="size-4 shrink-0 text-success" /> : <XCircle className="size-4 shrink-0 text-critical" />}
                    <span dir="auto">{r.explanation || (r.correct ? "Correct." : "Not quite.")}</span>
                  </p>
                )}
              </fieldset>
            </li>
          );
        })}
      </ol>
      {result && "error" in result && <p role="alert" className="text-sm text-critical">{result.error}</p>}
      {graded ? (
        <Button variant="secondary" onClick={reset}>Try again</Button>
      ) : (
        <div className="flex items-center gap-3">
          <Button disabled={pending || answers.some((a) => a === null)} onClick={() => start(async () => setResult(await submitQuiz(quizId, answers as number[])))}>{pending ? "Checking…" : "Submit answers"}</Button>
          <Badge>{answers.filter((a) => a !== null).length}/{questions.length} answered</Badge>
        </div>
      )}
    </div>
  );
}
