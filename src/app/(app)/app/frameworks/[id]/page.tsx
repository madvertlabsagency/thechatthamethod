import Link from "next/link";
import { notFound } from "next/navigation";
import { MessagesSquare } from "lucide-react";
import { PageHeader, Surface } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/lib/auth/session";

export default async function Framework({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await requireUser();
  const supabase = await createClient();
  const { data: f } = await supabase.from("frameworks").select("id, name, summary, steps").eq("id", id).eq("status", "published").maybeSingle();
  if (!f) notFound();
  const steps = (f.steps as { title: string }[]) ?? [];
  return (
    <div className="mx-auto max-w-3xl px-4 py-8 md:px-8">
      <PageHeader eyebrow="Frameworks & Playbooks" title={f.name} description={f.summary ?? undefined} />
      <Surface className="mb-5 p-5">
        <ol className="space-y-3">{steps.map((s, i) => <li key={i} className="flex gap-3"><span className="grid size-7 shrink-0 place-items-center rounded-full bg-indigo/15 font-mono text-xs text-indigo-soft">{i + 1}</span><span className="pt-0.5 text-sm" dir="auto">{s.title}</span></li>)}</ol>
      </Surface>
      <Button asChild variant="secondary"><Link href={`/app/mentor?q=${encodeURIComponent(`"${f.name}" framework ko mere business par step by step apply karwayein.`)}`}><MessagesSquare /> Walk me through it for my business</Link></Button>
    </div>
  );
}
