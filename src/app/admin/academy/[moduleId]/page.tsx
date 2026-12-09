import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowDown, ArrowUp } from "lucide-react";
import { Badge, PageHeader, SectionTitle, Surface } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/server";
import { requireRole, KNOWLEDGE_STAFF } from "@/lib/auth/session";
import { deleteRow, move, setPublished } from "../actions";
import { LessonForm, ModuleForm, QuizCreateForm } from "../forms";

function PublishToggle({ table, id, value, back }: { table: string; id: string; value: boolean; back: string }) {
  return (
    <form action={setPublished}><input type="hidden" name="table" value={table} /><input type="hidden" name="id" value={id} /><input type="hidden" name="value" value={String(!value)} /><input type="hidden" name="back" value={back} />
      <Button type="submit" size="sm" variant={value ? "ghost" : "secondary"}>{value ? "Unpublish" : "Publish"}</Button></form>
  );
}

export default async function ModuleAdmin({ params }: { params: Promise<{ moduleId: string }> }) {
  const { moduleId } = await params;
  await requireRole(KNOWLEDGE_STAFF);
  const supabase = await createClient();
  const { data: m } = await supabase.from("academy_modules").select("*").eq("id", moduleId).maybeSingle();
  if (!m) notFound();
  const back = `/admin/academy/${moduleId}`;
  const [{ data: cats }, { data: lessons }, { data: quizzes }] = await Promise.all([
    supabase.from("academy_categories").select("id, name").order("position"),
    supabase.from("academy_lessons").select("*").eq("module_id", moduleId).order("position").order("created_at"),
    supabase.from("quizzes").select("id, title, is_published, pass_pct").eq("module_id", moduleId).order("created_at"),
  ]);
  const ids = [...new Set((lessons ?? []).flatMap((l) => l.principle_ids))];
  const { data: prins } = ids.length ? await supabase.from("principles").select("id, code, status").in("id", ids) : { data: [] };
  const codeOf = (id: string) => prins?.find((p) => p.id === id);
  return (
    <div className="mx-auto max-w-5xl px-4 py-8 md:px-8">
      <PageHeader eyebrow="Course Manager" title={m.title} description={<Link href="/admin/academy" className="hover:underline">All modules</Link>}
        actions={<div className="flex gap-2">{m.is_published ? <Badge tone="success">published</Badge> : <Badge>draft</Badge>}<PublishToggle table="academy_modules" id={m.id} value={m.is_published} back={back} /></div>} />
      <Surface className="mb-5 p-5"><SectionTitle>Module</SectionTitle><ModuleForm cats={cats ?? []} m={m} /></Surface>
      <SectionTitle>Lessons</SectionTitle>
      <div className="space-y-4">
        {(lessons ?? []).map((l, i) => (
          <Surface key={l.id} className="p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm text-fg-3">Lesson {i + 1}</p>
              <div className="flex flex-wrap items-center gap-2">
                {l.principle_ids.map((pid: string) => { const p = codeOf(pid); return p ? <Badge key={pid} tone={p.status === "published" ? "success" : "warning"}>{p.code}{p.status !== "published" ? ` (${p.status})` : ""}</Badge> : null; })}
                {l.is_published ? <Badge tone="success">published</Badge> : <Badge>draft</Badge>}
                <PublishToggle table="academy_lessons" id={l.id} value={l.is_published} back={back} />
                {(["up", "down"] as const).map((dir) => (
                  <form key={dir} action={move}><input type="hidden" name="table" value="academy_lessons" /><input type="hidden" name="id" value={l.id} /><input type="hidden" name="dir" value={dir} /><input type="hidden" name="back" value={back} />
                    <button type="submit" aria-label={`Move lesson ${i + 1} ${dir}`} className="grid size-7 place-items-center rounded-md text-fg-3 hover:bg-white/[0.05] hover:text-fg">{dir === "up" ? <ArrowUp className="size-3.5" /> : <ArrowDown className="size-3.5" />}</button></form>
                ))}
                <form action={deleteRow}><input type="hidden" name="table" value="academy_lessons" /><input type="hidden" name="id" value={l.id} /><input type="hidden" name="back" value={back} /><Button type="submit" size="sm" variant="ghost">Delete</Button></form>
              </div>
            </div>
            <LessonForm moduleId={moduleId} l={{ id: l.id, title: l.title, body: l.body, codes: l.principle_ids.map((pid: string) => codeOf(pid)?.code).filter(Boolean).join(", "), assignment: l.assignment, est_minutes: l.est_minutes }} />
          </Surface>
        ))}
        <Surface className="border-dashed p-5"><p className="mb-3 text-sm font-medium">Add a lesson</p><LessonForm moduleId={moduleId} /></Surface>
      </div>
      <Surface className="mt-6 p-5">
        <SectionTitle>Quizzes</SectionTitle>
        <ul className="mb-4 space-y-2 text-sm">
          {(quizzes ?? []).map((q) => (
            <li key={q.id} className="flex items-center justify-between gap-2"><Link className="hover:underline" href={`/admin/academy/quiz/${q.id}`}>{q.title}</Link><span className="flex items-center gap-2 text-xs text-fg-3">pass {q.pass_pct}% {q.is_published ? <Badge tone="success">published</Badge> : <Badge>draft</Badge>}</span></li>
          ))}
          {!quizzes?.length && <li className="text-fg-3">No quizzes yet.</li>}
        </ul>
        <QuizCreateForm moduleId={moduleId} />
      </Surface>
    </div>
  );
}
