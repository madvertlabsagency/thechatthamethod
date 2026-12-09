"use client";
import { useActionState } from "react";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { SubmitButton } from "@/components/ui/submit-button";
import { FormMessage } from "@/components/app/auth-shell";
import { addQuestion, createModule, createQuiz, saveLesson, updateModule, type AState } from "./actions";

type Cat = { id: string; name: string };

export function ModuleForm({ cats, m }: { cats: Cat[]; m?: { id: string; title: string; summary: string | null; category_id: string } }) {
  const [state, action] = useActionState(m ? updateModule.bind(null, m.id) : createModule, undefined as AState);
  return (
    <form action={action} className="grid gap-3 md:grid-cols-2">
      <Field label="Category" htmlFor="category_id"><Select id="category_id" name="category_id" defaultValue={m?.category_id ?? cats[0]?.id}>{cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select></Field>
      <Field label="Module title" htmlFor="title"><Input id="title" name="title" required defaultValue={m?.title} /></Field>
      <Field label="Summary" htmlFor="summary" className="md:col-span-2"><Textarea id="summary" name="summary" dir="auto" className="min-h-20" defaultValue={m?.summary ?? ""} /></Field>
      <div className="md:col-span-2"><FormMessage state={state} /></div>
      <div><SubmitButton size="sm">{m ? "Save module" : "Create module"}</SubmitButton></div>
    </form>
  );
}

export function LessonForm({ moduleId, l }: { moduleId: string; l?: { id: string; title: string; body: string; codes: string; assignment: string | null; est_minutes: number | null } }) {
  const [state, action] = useActionState(saveLesson.bind(null, moduleId, l?.id ?? null), undefined as AState);
  const k = l?.id ?? "new";
  return (
    <form action={action} className="grid gap-3 md:grid-cols-[1fr_160px]">
      <Field label="Lesson title" htmlFor={`t-${k}`}><Input id={`t-${k}`} name="title" required defaultValue={l?.title} /></Field>
      <Field label="Minutes" htmlFor={`m-${k}`}><Input id={`m-${k}`} name="est_minutes" type="number" min={1} max={240} defaultValue={l?.est_minutes ?? ""} /></Field>
      <Field label="Linked principle codes" htmlFor={`c-${k}`} className="md:col-span-2" hint="Comma-separated, e.g. META-SCALE-001. Only published principles are shown to learners."><Input id={`c-${k}`} name="principle_codes" defaultValue={l?.codes} /></Field>
      <Field label="Lesson notes (Markdown)" htmlFor={`b-${k}`} className="md:col-span-2" hint="Editorial notes are labelled as such; the authority is the linked principle."><Textarea id={`b-${k}`} name="body" dir="auto" className="min-h-32 font-mono text-xs" defaultValue={l?.body} /></Field>
      <Field label="Assignment (optional)" htmlFor={`a-${k}`} className="md:col-span-2"><Textarea id={`a-${k}`} name="assignment" dir="auto" className="min-h-16" defaultValue={l?.assignment ?? ""} /></Field>
      <div className="md:col-span-2"><FormMessage state={state} /></div>
      <div><SubmitButton size="sm" variant={l ? "secondary" : "primary"}>{l ? "Save lesson" : "Add lesson"}</SubmitButton></div>
    </form>
  );
}

export function QuizCreateForm({ moduleId }: { moduleId: string }) {
  const [state, action] = useActionState(createQuiz.bind(null, moduleId), undefined as AState);
  return (
    <form action={action} className="flex flex-wrap items-end gap-2">
      <Field label="Quiz title" htmlFor="quiz-title"><Input id="quiz-title" name="title" required /></Field>
      <Field label="Pass %" htmlFor="pass"><Input id="pass" name="pass_pct" type="number" min={1} max={100} defaultValue={70} className="w-20" /></Field>
      <SubmitButton size="sm" variant="secondary">Create quiz</SubmitButton>
      <FormMessage state={state} />
    </form>
  );
}

export function QuestionForm({ quizId }: { quizId: string }) {
  const [state, action] = useActionState(addQuestion.bind(null, quizId), undefined as AState);
  return (
    <form action={action} className="grid gap-3 md:grid-cols-2">
      <Field label="Question" htmlFor="prompt" className="md:col-span-2"><Textarea id="prompt" name="prompt" required dir="auto" className="min-h-16" /></Field>
      {[1, 2, 3, 4].map((n) => <Field key={n} label={`Option ${n}${n > 2 ? " (optional)" : ""}`} htmlFor={`o${n}`}><Input id={`o${n}`} name={`option_${n}`} required={n <= 2} dir="auto" /></Field>)}
      <Field label="Correct option" htmlFor="correct"><Select id="correct" name="correct" defaultValue="1">{[1, 2, 3, 4].map((n) => <option key={n} value={n}>Option {n}</option>)}</Select></Field>
      <Field label="Principle code (optional)" htmlFor="principle_code"><Input id="principle_code" name="principle_code" /></Field>
      <Field label="Explanation shown after answering" htmlFor="explanation" className="md:col-span-2"><Textarea id="explanation" name="explanation" dir="auto" className="min-h-16" /></Field>
      <div className="md:col-span-2"><FormMessage state={state} /></div>
      <div><SubmitButton size="sm">Add question</SubmitButton></div>
    </form>
  );
}
