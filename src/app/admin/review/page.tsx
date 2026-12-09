import Link from "next/link";
import { CheckCircle2 } from "lucide-react";
import { Badge, EmptyState, PageHeader, SectionTitle, Surface } from "@/components/ui/primitives";
import { StatusBadge } from "@/components/admin/status-badge";
import { WorkflowActions } from "@/components/admin/workflow-actions";
import { createClient } from "@/lib/supabase/server";
import { EDITORS, hasRole, requireUser } from "@/lib/auth/session";
import { allowedTransitions, type KnowledgeStatus } from "@/lib/knowledge/workflow";
import { formatDateTime } from "@/lib/utils";
import { resolveConflict } from "./actions";
import { Button } from "@/components/ui/button";

export const metadata = { title: "Review Queue" };

/** Mentor approval portal: proposed teachings, sources and user-reported inaccuracies. */
export default async function ReviewQueue() {
  const user = await requireUser();
  const supabase = await createClient();
  const mentor = hasRole(user, ["mentor_reviewer"]);
  const editor = hasRole(user, EDITORS);
  const [{ data: principles }, { data: sources }, { data: conflicts }, { data: editorial }] = await Promise.all([
    supabase.from("principles").select("*").eq("status", "awaiting_mentor_approval").order("updated_at"),
    supabase.from("knowledge_sources").select("id, title, source_type, status, rights_status, updated_at").eq("status", "awaiting_mentor_approval"),
    supabase.from("knowledge_conflicts").select("*").eq("status", "open").order("created_at", { ascending: false }),
    supabase.from("principles").select("id, code, title, status, updated_at").in("status", ["ai_extracted", "editorial_review", "requires_revision"]).order("updated_at", { ascending: false }).limit(50),
  ]);
  return (
    <div className="mx-auto max-w-5xl px-4 py-8 md:px-8">
      <PageHeader
        eyebrow="Mentor approval portal"
        title="Review Queue"
        description={mentor ? "Approve, correct, reject or request revisions. Every decision is recorded with your identity and date." : "Items awaiting the mentor reviewer. Only the mentor reviewer role can approve, reject or withdraw."}
      />
      <SectionTitle aside={<Badge tone="warning">{(principles?.length ?? 0) + (sources?.length ?? 0)}</Badge>}>Awaiting mentor approval</SectionTitle>
      {!principles?.length && !sources?.length ? (
        <EmptyState icon={<CheckCircle2 />} title="Nothing awaiting approval" />
      ) : (
        <div className="space-y-4">
          {(principles ?? []).map((p) => (
            <Surface key={p.id} className="p-5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-xs text-fg-3">{p.code} · v{p.version}</span>
                <Badge>{p.category}</Badge><Badge>{String(p.kind).replace(/_/g, " ")}</Badge>
              </div>
              <Link href={`/admin/principles/${p.id}`} className="mt-2 block text-lg font-medium hover:underline">{p.title}</Link>
              <p className="mt-2 text-sm text-fg-2" dir="auto">{p.simplified_explanation}</p>
              {p.source_quote && <blockquote className="mt-3 border-l-2 border-line-strong pl-3 text-sm italic text-fg-2" dir="auto">{p.source_quote}</blockquote>}
              <div className="mt-3 grid gap-3 text-xs text-fg-2 sm:grid-cols-2">
                {p.applies_when?.length > 0 && <div><p className="text-fg-3">Applies when</p><ul className="list-disc pl-4">{p.applies_when.map((x: string, i: number) => <li key={i}>{x}</li>)}</ul></div>}
                {p.may_not_apply_when?.length > 0 && <div><p className="text-fg-3">May not apply when</p><ul className="list-disc pl-4">{p.may_not_apply_when.map((x: string, i: number) => <li key={i}>{x}</li>)}</ul></div>}
              </div>
              <p className="mt-3 text-xs text-fg-3">Source: {p.source_description ?? "—"}{p.source_reference ? ` · ${p.source_reference}` : ""}</p>
              <div className="mt-4 border-t border-line pt-4">
                <WorkflowActions itemType="principle" id={p.id} allowed={allowedTransitions(p.status as KnowledgeStatus, { editor, mentor }, { hasLiveVersion: Boolean(p.published_version_id) })} helper="Waiting for the mentor reviewer." />
              </div>
            </Surface>
          ))}
          {(sources ?? []).map((s) => (
            <Surface key={s.id} className="p-5">
              <div className="flex items-center gap-2"><Badge>source</Badge><Badge>{s.source_type.replace(/_/g, " ")}</Badge><Badge tone={s.rights_status === "unknown" ? "warning" : "success"}>rights: {s.rights_status}</Badge></div>
              <Link href={`/admin/knowledge/sources/${s.id}`} className="mt-2 block font-medium hover:underline">{s.title}</Link>
              <div className="mt-4 border-t border-line pt-4">
                <WorkflowActions itemType="source" id={s.id} allowed={allowedTransitions(s.status as KnowledgeStatus, { editor, mentor })} helper="Waiting for the mentor reviewer." />
              </div>
            </Surface>
          ))}
        </div>
      )}

      <div id="conflicts" className="mt-10">
        <SectionTitle aside={<Badge>{conflicts?.length ?? 0}</Badge>}>User-reported inaccuracies & knowledge conflicts</SectionTitle>
        {!conflicts?.length ? (
          <EmptyState title="No open reports" />
        ) : (
          <ul className="space-y-3">
            {conflicts.map((c) => (
              <Surface key={c.id} className="p-4">
                <div className="flex flex-wrap items-center gap-2 text-xs"><Badge tone="warning">{c.detected_by.replace(/_/g, " ")}</Badge><span className="text-fg-3">{formatDateTime(c.created_at)}</span></div>
                <p className="mt-2 text-sm">{c.description}</p>
                {c.evidence && <p className="mt-2 line-clamp-4 whitespace-pre-wrap text-xs text-fg-2" dir="auto">{c.evidence}</p>}
                {(mentor || editor) && (
                  <div className="mt-3 flex gap-2">
                    <form action={resolveConflict.bind(null, c.id, "resolved")}><Button size="sm" variant="secondary" type="submit">Mark resolved</Button></form>
                    <form action={resolveConflict.bind(null, c.id, "dismissed")}><Button size="sm" variant="ghost" type="submit">Dismiss</Button></form>
                  </div>
                )}
              </Surface>
            ))}
          </ul>
        )}
      </div>

      {editor && (
        <div className="mt-10">
          <SectionTitle>Editorial pipeline</SectionTitle>
          <Surface>
            <ul className="divide-y divide-line">
              {(editorial ?? []).map((p) => (
                <li key={p.id} className="flex items-center gap-3 px-4 py-2.5 text-sm">
                  <span className="font-mono text-xs text-fg-3">{p.code}</span>
                  <Link href={`/admin/principles/${p.id}`} className="flex-1 truncate hover:underline">{p.title}</Link>
                  <StatusBadge status={p.status} />
                </li>
              ))}
              {!editorial?.length && <li className="px-4 py-3 text-sm text-fg-3">Empty.</li>}
            </ul>
          </Surface>
        </div>
      )}
    </div>
  );
}
