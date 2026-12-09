import Link from "next/link";
import { ArrowDown, ArrowUp } from "lucide-react";
import { Badge, PageHeader, SectionTitle, Surface } from "@/components/ui/primitives";
import { createClient } from "@/lib/supabase/server";
import { requireRole, KNOWLEDGE_STAFF } from "@/lib/auth/session";
import { move } from "./actions";
import { ModuleForm } from "./forms";

export const metadata = { title: "Course Manager" };

export default async function AcademyAdmin() {
  await requireRole(KNOWLEDGE_STAFF);
  const supabase = await createClient();
  const [{ data: cats }, { data: mods }] = await Promise.all([
    supabase.from("academy_categories").select("id, name, position").order("position"),
    supabase.from("academy_modules").select("id, title, category_id, position, is_published, academy_lessons(count)").order("position").order("created_at"),
  ]);
  const byCat = (cid: string) => (mods ?? []).filter((m) => m.category_id === cid);
  return (
    <div className="mx-auto max-w-5xl px-4 py-8 md:px-8">
      <PageHeader eyebrow="Academy" title="Course Manager" description="Categories are proposed curriculum areas, not claims that the mentor has taught them. Modules and lessons stay hidden from learners until published." />
      <Surface className="mb-6 p-5"><SectionTitle>New module</SectionTitle><ModuleForm cats={cats ?? []} /></Surface>
      <div className="space-y-4">
        {(cats ?? []).filter((c) => byCat(c.id).length).map((c) => (
          <Surface key={c.id} className="p-5">
            <SectionTitle>{c.name}</SectionTitle>
            <ul className="divide-y divide-line">
              {byCat(c.id).map((m) => (
                <li key={m.id} className="flex items-center justify-between gap-3 py-2.5">
                  <Link href={`/admin/academy/${m.id}`} className="font-medium hover:underline">{m.title}</Link>
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-fg-3">{(m.academy_lessons as unknown as { count: number }[])[0]?.count ?? 0} lessons</span>
                    {m.is_published ? <Badge tone="success">published</Badge> : <Badge>draft</Badge>}
                    {(["up", "down"] as const).map((dir) => (
                      <form key={dir} action={move}><input type="hidden" name="table" value="academy_modules" /><input type="hidden" name="id" value={m.id} /><input type="hidden" name="dir" value={dir} /><input type="hidden" name="back" value="/admin/academy" />
                        <button type="submit" aria-label={`Move ${m.title} ${dir}`} className="grid size-7 place-items-center rounded-md text-fg-3 hover:bg-white/[0.05] hover:text-fg">{dir === "up" ? <ArrowUp className="size-3.5" /> : <ArrowDown className="size-3.5" />}</button></form>
                    ))}
                  </div>
                </li>
              ))}
            </ul>
          </Surface>
        ))}
        {!mods?.length && <p className="text-sm text-fg-3">No modules yet. Create the first one above, then add lessons linked to published principles.</p>}
      </div>
    </div>
  );
}
