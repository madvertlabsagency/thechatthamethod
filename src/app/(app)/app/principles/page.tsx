import Link from "next/link";
import { BookOpenCheck } from "lucide-react";
import { Badge, EmptyState, PageHeader, Surface } from "@/components/ui/primitives";
import { Input } from "@/components/ui/form";
import { createClient } from "@/lib/supabase/server";
import { formatDate } from "@/lib/utils";

export const metadata = { title: "Principles Library" };

export default async function PrinciplesPage({ searchParams }: { searchParams: Promise<{ q?: string; category?: string }> }) {
  const sp = await searchParams;
  const supabase = await createClient();
  let query = supabase.from("principle_versions").select("id, code, title, category, version, content, published_at").is("superseded_at", null).order("code");
  if (sp.category) query = query.eq("category", sp.category);
  if (sp.q) query = query.textSearch("fts", sp.q, { type: "websearch", config: "simple" });
  const { data } = await query;
  const { data: all } = await supabase.from("principle_versions").select("category").is("superseded_at", null);
  const categories = [...new Set((all ?? []).map((r) => r.category))].sort();
  return (
    <div className="mx-auto max-w-5xl px-4 py-8 md:px-8 md:py-10">
      <PageHeader eyebrow="Learning" title="Principles Library" description="Sirf woh principles jo mentor ne approve kiye aur publish hue. Har principle ke saath us ka source, conditions aur limitations hain." />
      <form className="mb-6 flex flex-col gap-3 sm:flex-row">
        <label htmlFor="q" className="sr-only">Search principles</label>
        <Input id="q" name="q" defaultValue={sp.q} placeholder="Search principles…" className="sm:max-w-sm" />
        {sp.category && <input type="hidden" name="category" value={sp.category} />}
      </form>
      {categories.length > 0 && (
        <div className="mb-6 flex flex-wrap gap-2">
          <Link href="/app/principles" className={`rounded-full border px-3 py-1 text-xs ${!sp.category ? "border-indigo/40 bg-indigo/10 text-fg" : "border-line text-fg-2 hover:text-fg"}`}>All</Link>
          {categories.map((c) => (
            <Link key={c} href={`/app/principles?category=${encodeURIComponent(c)}`} className={`rounded-full border px-3 py-1 text-xs ${sp.category === c ? "border-indigo/40 bg-indigo/10 text-fg" : "border-line text-fg-2 hover:text-fg"}`}>{c}</Link>
          ))}
        </div>
      )}
      {!data?.length ? (
        <EmptyState icon={<BookOpenCheck />} title={sp.q || sp.category ? "Koi principle match nahi hua" : "Abhi koi principle publish nahi hua"}>
          Principles admin portal mein extract hote hain, mentor approve karta hai, phir yahan publish hote hain.
        </EmptyState>
      ) : (
        <ul className="grid gap-3 md:grid-cols-2">
          {data.map((p) => {
            const c = p.content as { simplified_explanation?: string; kind?: string };
            return (
              <li key={p.id}>
                <Link href={`/app/principles/${p.code}`} className="block h-full">
                  <Surface className="h-full p-5 transition-colors hover:border-line-strong">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs text-fg-3">{p.code}</span>
                      <Badge tone="indigo">{p.category}</Badge>
                    </div>
                    <p className="mt-2 font-medium">{p.title}</p>
                    <p className="mt-1.5 line-clamp-3 text-sm text-fg-2">{c.simplified_explanation}</p>
                    <p className="mt-3 text-xs text-fg-3">v{p.version} · published {formatDate(p.published_at)}</p>
                  </Surface>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
