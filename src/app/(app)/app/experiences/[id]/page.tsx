import { notFound } from "next/navigation";
import { PageHeader, SectionTitle, Surface } from "@/components/ui/primitives";
import { QuestionDraft } from "@/components/vault/question-draft";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/lib/auth/session";

export default async function Experience({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await requireUser();
  const supabase = await createClient();
  const { data: e } = await supabase.from("mentor_experiences").select("id, title, industry, summary, lessons").eq("id", id).eq("status", "published").maybeSingle();
  if (!e) notFound();
  return (
    <div className="mx-auto max-w-3xl px-4 py-8 md:px-8">
      <PageHeader eyebrow="Experience Vault" title={e.title} description={e.industry ?? undefined} />
      {e.summary && <Surface className="mb-4 p-5"><SectionTitle>What happened</SectionTitle><p className="whitespace-pre-line text-sm text-fg-2" dir="auto">{e.summary}</p></Surface>}
      {e.lessons?.length > 0 && <Surface className="mb-4 p-5"><SectionTitle>Lessons</SectionTitle><ul className="list-disc space-y-1 pl-5 text-sm text-fg-2">{(e.lessons as string[]).map((l, i) => <li key={i} dir="auto">{l}</li>)}</ul></Surface>}
      <Surface className="p-5"><QuestionDraft initial={`"${e.title}" ke baare mein: meri situation mein yeh lesson kaise apply hoga? Meri business details: `} /></Surface>
    </div>
  );
}
