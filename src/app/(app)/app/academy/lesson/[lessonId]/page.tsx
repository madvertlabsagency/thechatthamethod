import Link from "next/link";
import { notFound } from "next/navigation";
import { CheckCircle2, GraduationCap } from "lucide-react";
import { Badge, PageHeader, SectionTitle, Surface } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { Markdown } from "@/components/ui/markdown";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/lib/auth/session";
import { toggleComplete } from "../../actions";

export default async function LessonPage({ params }: { params: Promise<{ lessonId: string }> }) {
  const { lessonId } = await params;
  await requireUser();
  const supabase = await createClient();
  const { data: l } = await supabase.from("academy_lessons").select("*, academy_modules(id, title)").eq("id", lessonId).maybeSingle();
  if (!l) notFound();
  const mod = l.academy_modules as unknown as { id: string; title: string };
  const [{ data: versions }, { data: progress }, { data: siblings }] = await Promise.all([
    l.principle_ids.length ? supabase.from("principle_versions").select("id, principle_id, code, title, content, version").in("principle_id", l.principle_ids).is("superseded_at", null) : Promise.resolve({ data: [] as { id: string; code: string; title: string; content: Record<string, unknown>; version: number }[] }),
    supabase.from("lesson_progress").select("lesson_id").eq("lesson_id", lessonId).maybeSingle(),
    supabase.from("academy_lessons").select("id, title").eq("module_id", mod.id).eq("is_published", true).order("position"),
  ]);
  const idx = (siblings ?? []).findIndex((s) => s.id === lessonId);
  const next = siblings?.[idx + 1];
  const done = Boolean(progress);
  return (
    <div className="mx-auto max-w-3xl px-4 py-8 md:px-8">
      <PageHeader eyebrow={mod.title} title={l.title} description={<Link href={`/app/academy/${mod.id}`} className="hover:underline">Back to module</Link>} />
      {(versions ?? []).map((v) => {
        const c = v.content as Record<string, unknown>;
        return (
          <Surface key={v.id} className="mb-5 border-indigo/25 p-5">
            <div className="mb-2 flex flex-wrap items-center gap-2"><Badge tone="indigo">Approved Chhatta Method Principle</Badge><Link href={`/app/principles/${v.code}`} className="font-mono text-xs text-fg-3 hover:underline">{v.code} · v{v.version}</Link></div>
            <p className="text-lg font-medium">{v.title}</p>
            <p className="mt-2 text-sm text-fg-2" dir="auto">{String(c.simplified_explanation ?? "")}</p>
            {Array.isArray(c.applies_when) && c.applies_when.length > 0 && <p className="mt-3 text-sm"><span className="text-fg-3">Applies when: </span>{(c.applies_when as string[]).join("; ")}</p>}
            {Array.isArray(c.may_not_apply_when) && c.may_not_apply_when.length > 0 && <p className="mt-1 text-sm"><span className="text-fg-3">May not apply when: </span>{(c.may_not_apply_when as string[]).join("; ")}</p>}
            <div className="mt-4 flex flex-wrap gap-2">
              <Button asChild size="sm" variant="secondary"><Link href={`/app/mentor?mode=teacher&q=${encodeURIComponent(`Principle ${v.code} "${v.title}" mujhe sikhayein.`)}`}><GraduationCap /> Teach me this</Link></Button>
              <Button asChild size="sm" variant="ghost"><Link href={`/app/mentor?mode=examiner&q=${encodeURIComponent(`Principle ${v.code} par mujhse 3 sawal poochein.`)}`}>Quiz me with the mentor</Link></Button>
            </div>
          </Surface>
        );
      })}
      {l.body && (
        <Surface className="p-5">
          <SectionTitle aside={<Badge>Editorial notes</Badge>}>Lesson notes</SectionTitle>
          <Markdown text={l.body} />
        </Surface>
      )}
      {l.assignment && <Surface className="mt-5 p-5"><SectionTitle>Assignment</SectionTitle><p className="whitespace-pre-line text-sm text-fg-2" dir="auto">{l.assignment}</p></Surface>}
      <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
        <form action={toggleComplete}><input type="hidden" name="lesson_id" value={lessonId} /><input type="hidden" name="done" value={String(!done)} />
          <Button type="submit" variant={done ? "secondary" : "primary"}>{done ? <><CheckCircle2 className="text-success" /> Completed</> : "Mark as complete"}</Button></form>
        {next && <Link href={`/app/academy/lesson/${next.id}`} className="text-sm text-indigo-soft hover:underline">Next: {next.title}</Link>}
      </div>
    </div>
  );
}
