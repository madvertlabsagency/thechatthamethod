import Link from "next/link";
import { notFound } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Badge, Notice, PageHeader, SectionTitle, Surface } from "@/components/ui/primitives";
import { StatusBadge } from "@/components/admin/status-badge";
import { WorkflowActions } from "@/components/admin/workflow-actions";
import { createClient } from "@/lib/supabase/server";
import { hasRole, KNOWLEDGE_STAFF, requireRole } from "@/lib/auth/session";
import { allowedTransitions, type KnowledgeStatus } from "@/lib/knowledge/workflow";
import { VAULT, kindFromSlug } from "@/lib/vault/config";
import { formatDate } from "@/lib/utils";
import { deleteVaultItem } from "../../actions";
import { LinkSourceForm, VaultForm } from "../../forms";

export default async function VaultAdminItem({ params }: { params: Promise<{ kind: string; id: string }> }) {
  const { kind: slug, id } = await params;
  const kind = kindFromSlug(slug);
  if (!kind) notFound();
  const user = await requireRole(KNOWLEDGE_STAFF);
  const cfg = VAULT[kind];
  const supabase = await createClient();
  const { data: row } = await supabase.from(cfg.table).select("*").eq("id", id).maybeSingle();
  if (!row) notFound();
  const r = row as Record<string, unknown>;

  // Principle ids back to codes for the form.
  const ids = kind === "case_study" ? (r.applicable_principle_ids as string[]) : kind === "example" && r.principle_id ? [r.principle_id as string] : [];
  const { data: principles } = ids.length ? await supabase.from("principles").select("id, code").in("id", ids) : { data: [] as { id: string; code: string }[] };
  const codes = (principles ?? []).map((p) => p.code).join(", ");

  const values: Record<string, string | boolean> = {};
  for (const f of cfg.fields) {
    const v = r[f.name];
    if (f.type === "checkbox") values[f.name] = Boolean(v);
    else if (f.type === "codes") values[f.name] = codes;
    else if (f.type === "metrics") values[f.name] = ((v as { label: string; value: string }[]) ?? []).map((m) => `${m.label}: ${m.value}`).join("\n");
    else if (f.type === "lines") values[f.name] = ((v as (string | { title: string })[]) ?? []).map((x) => (typeof x === "string" ? x : x.title)).join("\n");
    else values[f.name] = (v as string) ?? "";
  }

  const [{ data: sources }, { data: linked }, { data: reviews }] = await Promise.all([
    supabase.from("knowledge_sources").select("id, title").order("created_at", { ascending: false }).limit(200),
    kind === "case_study"
      ? supabase.from("case_study_sources").select("reference, knowledge_sources(id, title)").eq("case_study_id", id)
      : r.source_id ? supabase.from("knowledge_sources").select("id, title").eq("id", r.source_id as string).then((x) => ({ data: (x.data ?? []).map((s) => ({ reference: null, knowledge_sources: s })) })) : Promise.resolve({ data: [] }),
    supabase.from("knowledge_reviews").select("from_status, to_status, note, created_at").eq("item_id", id).order("created_at", { ascending: false }).limit(20),
  ]);
  const editor = hasRole(user, ["platform_owner", "platform_admin", "knowledge_editor"]);
  const mentor = hasRole(user, ["mentor_reviewer"]);
  const status = r.status as KnowledgeStatus;
  const deletable = hasRole(user, ["platform_owner", "platform_admin"]) && ["draft", "ai_extracted", "rejected", "retired", "withdrawn"].includes(status);

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 md:px-8">
      <PageHeader eyebrow={cfg.plural} title={String(r[cfg.titleField])} description={<Link href={`/admin/vault/${cfg.slug}`} className="hover:underline">Back to list</Link>} actions={<StatusBadge status={status} />} />
      {["approved", "published", "awaiting_mentor_approval"].includes(status) && (
        <Notice tone="warning" className="mb-5">Saving content changes sends this item back to editorial review and hides it from learners until it is approved again.</Notice>
      )}
      <div className="grid gap-5 lg:grid-cols-[1fr_320px]">
        <Surface className="p-5"><SectionTitle>Content</SectionTitle><VaultForm kind={kind} id={id} values={values} /></Surface>
        <div className="space-y-5">
          <Surface className="p-5"><SectionTitle>Workflow</SectionTitle>
            <WorkflowActions itemType={kind} id={id} allowed={allowedTransitions(status, { editor, mentor })} helper="Waiting for the mentor reviewer." />
          </Surface>
          <Surface className="p-5"><SectionTitle>Evidence</SectionTitle>
            <ul className="mb-3 space-y-1 text-sm">
              {(linked ?? []).map((l, i) => { const s = l.knowledge_sources as unknown as { id: string; title: string }; return <li key={i}><Link href={`/admin/knowledge/sources/${s.id}`} className="hover:underline">{s.title}</Link>{l.reference && <span className="text-fg-3"> · {l.reference}</span>}</li>; })}
              {!linked?.length && <li className="text-fg-3">No source linked.</li>}
            </ul>
            {editor && (sources?.length ? <LinkSourceForm kind={kind} id={id} sources={sources} /> : <p className="text-xs text-fg-3">Upload a source first in Knowledge Upload.</p>)}
          </Surface>
          <Surface className="p-5"><SectionTitle>History</SectionTitle>
            <ul className="space-y-2 text-xs">{(reviews ?? []).map((h, i) => <li key={i}><Badge>{h.from_status} → {h.to_status}</Badge> <span className="text-fg-3">{formatDate(h.created_at)}</span>{h.note && <p className="mt-0.5 text-fg-2">{h.note}</p>}</li>)}
              {!reviews?.length && <li className="text-fg-3">No transitions yet.</li>}</ul>
          </Surface>
          {deletable && <form action={deleteVaultItem.bind(null, kind, id)}><Button type="submit" size="sm" variant="danger">Delete</Button></form>}
        </div>
      </div>
    </div>
  );
}
