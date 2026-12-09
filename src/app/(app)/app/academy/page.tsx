import Link from "next/link";
import { GraduationCap } from "lucide-react";
import { EmptyState, PageHeader, Surface } from "@/components/ui/primitives";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/lib/auth/session";

export const metadata = { title: "Academy" };

export default async function AcademyPage() {
  await requireUser();
  const supabase = await createClient();
  const [{ data: cats }, { data: mods }, { data: done }] = await Promise.all([
    supabase.from("academy_categories").select("id, name").order("position"),
    supabase.from("academy_modules").select("id, title, summary, category_id, academy_lessons(id, is_published)").eq("is_published", true).order("position"),
    supabase.from("lesson_progress").select("lesson_id"),
  ]);
  const doneSet = new Set((done ?? []).map((d) => d.lesson_id));
  const withMods = (cats ?? []).map((c) => ({ ...c, mods: (mods ?? []).filter((m) => m.category_id === c.id) })).filter((c) => c.mods.length);
  return (
    <div className="mx-auto max-w-5xl px-4 py-8 md:px-8">
      <PageHeader eyebrow="Learning" title="Academy" description="Lessons are built on approved principles. Each lesson links to the principle it teaches, with its source." />
      {!withMods.length ? (
        <EmptyState icon={<GraduationCap />} title="No published modules yet">The team is preparing the first modules from approved teachings. Meanwhile, use &quot;Teach me this&quot; on any principle in the Principles Library.</EmptyState>
      ) : (
        <div className="space-y-8">
          {withMods.map((c) => (
            <section key={c.id} aria-labelledby={`c-${c.id}`}>
              <h2 id={`c-${c.id}`} className="mb-3 text-sm font-medium uppercase tracking-wide text-fg-3">{c.name}</h2>
              <div className="grid gap-4 md:grid-cols-2">
                {c.mods.map((m) => {
                  const lessons = (m.academy_lessons as { id: string; is_published: boolean }[]).filter((l) => l.is_published);
                  const completed = lessons.filter((l) => doneSet.has(l.id)).length;
                  const pct = lessons.length ? Math.round((completed / lessons.length) * 100) : 0;
                  return (
                    <Link key={m.id} href={`/app/academy/${m.id}`}>
                      <Surface className="h-full p-5 transition-colors hover:border-line-strong">
                        <p className="font-medium">{m.title}</p>
                        {m.summary && <p className="mt-1 line-clamp-2 text-sm text-fg-2">{m.summary}</p>}
                        <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-surface-2" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={`${m.title} progress`}><div className="h-full bg-indigo" style={{ width: `${pct}%` }} /></div>
                        <p className="mt-2 text-xs text-fg-3">{completed}/{lessons.length} lessons complete</p>
                      </Surface>
                    </Link>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
