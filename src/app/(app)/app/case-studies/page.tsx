import Link from "next/link";
import { Archive } from "lucide-react";
import { Badge, EmptyState, PageHeader, Surface } from "@/components/ui/primitives";
import { Input, Select } from "@/components/ui/form";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/lib/auth/session";

export const metadata = { title: "Case Study Vault" };

export default async function CaseStudies({ searchParams }: { searchParams: Promise<{ q?: string; industry?: string; topic?: string; kind?: string }> }) {
  const sp = await searchParams;
  await requireUser();
  const supabase = await createClient();
  const { data: facets } = await supabase.from("case_studies").select("industry, topic").eq("status", "published");
  let query = supabase.from("case_studies").select("id, title, industry, topic, problem, is_hypothetical, verification_status").eq("status", "published").order("updated_at", { ascending: false }).limit(100);
  if (sp.q?.trim()) query = query.textSearch("fts", sp.q.trim(), { type: "websearch", config: "simple" });
  if (sp.industry) query = query.eq("industry", sp.industry);
  if (sp.topic) query = query.eq("topic", sp.topic);
  if (sp.kind === "real") query = query.eq("is_hypothetical", false);
  if (sp.kind === "hypothetical") query = query.eq("is_hypothetical", true);
  const { data: rows } = await query;
  const uniq = (k: "industry" | "topic") => [...new Set((facets ?? []).map((f) => f[k]).filter(Boolean) as string[])].sort();
  const filtered = Boolean(sp.q || sp.industry || sp.topic || sp.kind);
  return (
    <div className="mx-auto max-w-5xl px-4 py-8 md:px-8">
      <PageHeader eyebrow="Learning" title="Case Study Vault" description="Approved case studies only. Each is labelled as a real, sourced case or as a hypothetical illustration." />
      <form className="mb-5 grid gap-2 sm:grid-cols-[1fr_auto_auto_auto_auto]" role="search">
        <label className="sr-only" htmlFor="q">Search case studies</label><Input id="q" name="q" placeholder="Search…" defaultValue={sp.q} />
        <label className="sr-only" htmlFor="industry">Industry</label><Select id="industry" name="industry" defaultValue={sp.industry ?? ""}><option value="">All industries</option>{uniq("industry").map((x) => <option key={x}>{x}</option>)}</Select>
        <label className="sr-only" htmlFor="topic">Topic</label><Select id="topic" name="topic" defaultValue={sp.topic ?? ""}><option value="">All topics</option>{uniq("topic").map((x) => <option key={x}>{x}</option>)}</Select>
        <label className="sr-only" htmlFor="kind">Type</label><Select id="kind" name="kind" defaultValue={sp.kind ?? ""}><option value="">Real and hypothetical</option><option value="real">Real (sourced)</option><option value="hypothetical">Hypothetical</option></Select>
        <Button type="submit" variant="secondary">Filter</Button>
      </form>
      {!rows?.length ? (
        <EmptyState icon={<Archive />} title={filtered ? "No case studies match" : "No published case studies yet"}>{filtered ? "Try a broader search." : "Case studies appear here after the mentor approves them. None are invented to fill the space."}</EmptyState>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {rows.map((c) => (
            <Link key={c.id} href={`/app/case-studies/${c.id}`}>
              <Surface className="h-full p-5 hover:border-line-strong">
                <div className="mb-2 flex flex-wrap gap-1.5">{c.is_hypothetical ? <Badge tone="warning">Hypothetical</Badge> : <Badge tone="success">Real · sourced</Badge>}{c.industry && <Badge>{c.industry}</Badge>}{c.topic && <Badge tone="indigo">{c.topic}</Badge>}</div>
                <p className="font-medium" dir="auto">{c.title}</p>
                {c.problem && <p className="mt-1 line-clamp-2 text-sm text-fg-2" dir="auto">{c.problem}</p>}
              </Surface>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
