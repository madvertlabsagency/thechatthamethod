import Link from "next/link";
import { notFound } from "next/navigation";
import { MessagesSquare } from "lucide-react";
import { Badge, Notice, PageHeader, SectionTitle, Surface } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { PrincipleLinks } from "@/components/vault/principle-links";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/lib/auth/session";

const SECTIONS = [["original_situation", "Original situation"], ["problem", "Problem"], ["strategy", "Strategy"], ["execution", "Execution"], ["outcome", "Outcome"]] as const;

export default async function CaseStudy({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await requireUser();
  const supabase = await createClient();
  const { data: c } = await supabase.from("case_studies").select("*").eq("id", id).eq("status", "published").maybeSingle();
  if (!c) notFound();
  const metrics = (c.verified_metrics ?? []) as { label: string; value: string }[];
  const facts = [["Business", c.business_name], ["Industry", c.industry], ["Market", c.market], ["Model", c.business_model], ["Stage", c.business_stage]].filter(([, v]) => v);
  return (
    <div className="mx-auto max-w-3xl px-4 py-8 md:px-8">
      <PageHeader eyebrow="Case Study Vault" title={c.title} description={<Link href="/app/case-studies" className="hover:underline">Back to vault</Link>} />
      {c.is_hypothetical
        ? <Notice tone="warning" className="mb-5" title="Hypothetical illustration">This is an illustrative scenario, not a real business. Use it to understand the reasoning, not as evidence of results.</Notice>
        : <div className="mb-5 flex gap-2"><Badge tone="success">Real · source on file</Badge>{c.verification_status !== "unverified" && <Badge tone={c.verification_status === "verified" ? "success" : "critical"}>{c.verification_status}</Badge>}</div>}
      {facts.length > 0 && <Surface className="mb-5 grid gap-3 p-5 sm:grid-cols-3">{facts.map(([k, v]) => <div key={k}><p className="text-xs text-fg-3">{k}</p><p className="text-sm" dir="auto">{v}</p></div>)}</Surface>}
      {SECTIONS.filter(([k]) => c[k]).map(([k, label]) => (
        <Surface key={k} className="mb-4 p-5"><SectionTitle>{label}</SectionTitle><p className="whitespace-pre-line text-sm text-fg-2" dir="auto">{c[k]}</p></Surface>
      ))}
      {metrics.length > 0 && <Surface className="mb-4 p-5"><SectionTitle>Metrics from the source</SectionTitle><dl className="grid gap-3 sm:grid-cols-2">{metrics.map((m, i) => <div key={i}><dt className="text-xs text-fg-3">{m.label}</dt><dd className="font-mono text-sm">{m.value}</dd></div>)}</dl></Surface>}
      {c.lessons?.length > 0 && <Surface className="mb-4 p-5"><SectionTitle>Lessons</SectionTitle><ul className="list-disc space-y-1 pl-5 text-sm text-fg-2">{(c.lessons as string[]).map((l, i) => <li key={i} dir="auto">{l}</li>)}</ul></Surface>}
      <div className="mb-4"><PrincipleLinks ids={c.applicable_principle_ids ?? []} /></div>
      <Button asChild variant="secondary"><Link href={`/app/mentor?q=${encodeURIComponent(`Case study "${c.title}" ko meri business situation par apply karke samjhayein.`)}`}><MessagesSquare /> Apply this to my business</Link></Button>
    </div>
  );
}
