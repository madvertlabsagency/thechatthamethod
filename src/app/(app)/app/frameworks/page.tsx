import Link from "next/link";
import { Workflow } from "lucide-react";
import { EmptyState, PageHeader, Surface } from "@/components/ui/primitives";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/lib/auth/session";

export const metadata = { title: "Frameworks & Playbooks" };

export default async function Frameworks() {
  await requireUser();
  const supabase = await createClient();
  const { data: rows } = await supabase.from("frameworks").select("id, name, summary, steps").eq("status", "published").order("name");
  return (
    <div className="mx-auto max-w-5xl px-4 py-8 md:px-8">
      <PageHeader eyebrow="Learning" title="Frameworks & Playbooks" description="Step-by-step methods approved by the mentor reviewer." />
      {!rows?.length ? <EmptyState icon={<Workflow />} title="No published frameworks yet">Frameworks appear here after mentor approval.</EmptyState> : (
        <div className="grid gap-4 md:grid-cols-2">
          {rows.map((f) => (
            <Link key={f.id} href={`/app/frameworks/${f.id}`}><Surface className="h-full p-5 hover:border-line-strong">
              <p className="font-medium" dir="auto">{f.name}</p>
              {f.summary && <p className="mt-1 line-clamp-2 text-sm text-fg-2" dir="auto">{f.summary}</p>}
              <p className="mt-3 text-xs text-fg-3">{(f.steps as unknown[]).length} steps</p>
            </Surface></Link>
          ))}
        </div>
      )}
    </div>
  );
}
