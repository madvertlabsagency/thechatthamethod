import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge, Notice, PageHeader, SectionTitle, Surface } from "@/components/ui/primitives";
import { StatusBadge } from "@/components/admin/status-badge";
import { WorkflowActions } from "@/components/admin/workflow-actions";
import { PrincipleForm } from "@/components/admin/principle-form";
import { createClient } from "@/lib/supabase/server";
import { EDITORS, hasRole, requireUser } from "@/lib/auth/session";
import { allowedTransitions, type KnowledgeStatus } from "@/lib/knowledge/workflow";
import { formatDateTime } from "@/lib/utils";
import { updatePrinciple } from "../actions";
import { RelationshipForm } from "./relationship-form";

export default async function PrincipleDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUser();
  const supabase = await createClient();
  const { data: p } = await supabase.from("principles").select("*").eq("id", id).maybeSingle();
  if (!p) notFound();
  const [{ data: versions }, { data: reviews }, { data: sources }, { data: rels }] = await Promise.all([
    supabase.from("principle_versions").select("id, version, published_at, superseded_at, embedding_model").eq("principle_id", id).order("version", { ascending: false }),
    supabase.from("knowledge_reviews").select("*").eq("item_type", "principle").eq("item_id", id).order("created_at", { ascending: false }),
    supabase.from("knowledge_sources").select("id, title").order("created_at", { ascending: false }).limit(200),
    supabase.from("principle_relationships").select("relation, to:to_principle_id(id, code, title)").eq("from_principle_id", id),
  ]);
  const editor = hasRole(user, EDITORS);
  const mentor = hasRole(user, ["mentor_reviewer"]);
  const allowed = allowedTransitions(p.status as KnowledgeStatus, { editor, mentor }, { hasLiveVersion: Boolean(p.published_version_id) });
  const frozen = ["retired", "withdrawn", "superseded"].includes(p.status);
  const reviewers = new Map<string, string>();
  const ids = [...new Set((reviews ?? []).map((r) => r.reviewer_id).filter(Boolean))] as string[];
  if (ids.length) {
    const { data: profs } = await supabase.from("profiles").select("id, display_name, full_name").in("id", ids);
    (profs ?? []).forEach((x) => reviewers.set(x.id, x.full_name || x.display_name));
  }
  return (
    <div className="px-4 py-8 md:px-8">
      <PageHeader
        eyebrow={p.code}
        title={p.title}
        description={<span className="flex flex-wrap items-center gap-2"><StatusBadge status={p.status} /><Badge>working version v{p.version}</Badge>{p.published_version_id && <Badge tone="success">live published version</Badge>}<Badge>{p.visibility}</Badge></span>}
      />
      <div className="grid gap-5 xl:grid-cols-[1fr_380px]">
        <div>
          {p.status === "editorial_review" && p.published_version_id && (
            <Notice tone="indigo" className="mb-5" title="Revision in progress">The previously published version stays live for users until this revision is approved and published.</Notice>
          )}
          <PrincipleForm action={updatePrinciple.bind(null, id)} d={p} sources={sources ?? []} readOnly={!editor || frozen} />
        </div>
        <div className="space-y-5">
          <Surface className="p-5">
            <SectionTitle>Workflow</SectionTitle>
            <p className="mb-3 text-xs text-fg-3">Draft → AI Extracted → Editorial Review → Awaiting Mentor Approval → Approved → Published</p>
            <WorkflowActions itemType="principle" id={id} allowed={allowed} helper={p.status === "awaiting_mentor_approval" && !mentor ? "Waiting for the mentor reviewer's decision." : undefined} />
          </Surface>
          <Surface className="p-5">
            <SectionTitle>Approval</SectionTitle>
            <dl className="space-y-1.5 text-sm">
              <div className="flex justify-between"><dt className="text-fg-3">Approved by</dt><dd>{p.approved_by ? reviewers.get(p.approved_by) ?? "Mentor reviewer" : "—"}</dd></div>
              <div className="flex justify-between"><dt className="text-fg-3">Approval date</dt><dd>{formatDateTime(p.approved_at)}</dd></div>
            </dl>
          </Surface>
          <Surface className="p-5">
            <SectionTitle>Version history</SectionTitle>
            {versions?.length ? (
              <ul className="space-y-1.5 text-sm">{versions.map((v) => (
                <li key={v.id} className="flex justify-between gap-2"><span>v{v.version}{v.id === p.published_version_id && <Badge tone="success" className="ml-2">live</Badge>}{v.superseded_at && <Badge className="ml-2">superseded</Badge>}</span><span className="text-xs text-fg-3">{formatDateTime(v.published_at)}{v.embedding_model ? " · embedded" : ""}</span></li>
              ))}</ul>
            ) : <p className="text-sm text-fg-3">Never published.</p>}
          </Surface>
          <Surface className="p-5">
            <SectionTitle>Related principles</SectionTitle>
            <ul className="mb-3 space-y-1 text-sm">
              {(rels ?? []).map((r, i) => {
                const to = r.to as unknown as { id: string; code: string; title: string };
                return <li key={i}><span className="text-fg-3">{r.relation}</span> <Link className="hover:underline" href={`/admin/principles/${to.id}`}>{to.code}</Link> {to.title}</li>;
              })}
              {!rels?.length && <li className="text-fg-3">None linked.</li>}
            </ul>
            {editor && <RelationshipForm id={id} />}
          </Surface>
          <Surface className="p-5">
            <SectionTitle>Review log</SectionTitle>
            <ul className="space-y-2 text-xs text-fg-2">
              {(reviews ?? []).map((r) => (
                <li key={r.id}>
                  <span className="text-fg-3">{formatDateTime(r.created_at)}</span> · {reviewers.get(r.reviewer_id) ?? "system"} · {r.from_status} → <span className="text-fg">{r.to_status}</span>{r.item_version ? ` (v${r.item_version})` : ""}
                  {r.note && <p className="mt-0.5 italic">&ldquo;{r.note}&rdquo;</p>}
                </li>
              ))}
              {!reviews?.length && <li className="text-fg-3">No actions yet.</li>}
            </ul>
          </Surface>
        </div>
      </div>
    </div>
  );
}
