import Link from "next/link";
import { History } from "lucide-react";
import { Badge, EmptyState, PageHeader, Surface } from "@/components/ui/primitives";
import { Input } from "@/components/ui/form";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/lib/auth/session";

export const metadata = { title: "Experience Vault" };

export default async function Experiences({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q } = await searchParams;
  await requireUser();
  const supabase = await createClient();
  let query = supabase.from("mentor_experiences").select("id, title, industry, summary").eq("status", "published").order("created_at", { ascending: false }).limit(100);
  if (q?.trim()) query = query.textSearch("fts", q.trim(), { type: "websearch", config: "simple" });
  const { data: rows } = await query;
  return (
    <div className="mx-auto max-w-5xl px-4 py-8 md:px-8">
      <PageHeader eyebrow="Learning" title="Experience Vault" description="Experiences the mentor has shared in approved, sourced material. Each one was added from a source the team has on file." />
      <form role="search" className="mb-5"><label htmlFor="q" className="sr-only">Search experiences</label><Input id="q" name="q" placeholder="Search experiences…" defaultValue={q} /></form>
      {!rows?.length ? <EmptyState icon={<History />} title={q ? "No experiences match" : "No published experiences yet"}>Experiences are added only from approved source material.</EmptyState> : (
        <div className="grid gap-4 md:grid-cols-2">{rows.map((e) => (
          <Link key={e.id} href={`/app/experiences/${e.id}`}><Surface className="h-full p-5 hover:border-line-strong">
            {e.industry && <Badge className="mb-2">{e.industry}</Badge>}
            <p className="font-medium" dir="auto">{e.title}</p>
            {e.summary && <p className="mt-1 line-clamp-3 text-sm text-fg-2" dir="auto">{e.summary}</p>}
          </Surface></Link>
        ))}</div>
      )}
    </div>
  );
}
