import Link from "next/link";
import { notFound } from "next/navigation";
import { RefreshCw, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge, Notice, PageHeader, SectionTitle, Surface } from "@/components/ui/primitives";
import { JobBadge, StatusBadge } from "@/components/admin/status-badge";
import { WorkflowActions } from "@/components/admin/workflow-actions";
import { createClient } from "@/lib/supabase/server";
import { EDITORS, PLATFORM_STAFF, hasRole, requireUser } from "@/lib/auth/session";
import { allowedTransitions, type KnowledgeStatus } from "@/lib/knowledge/workflow";
import { aiConfigured } from "@/lib/env";
import { formatDateTime } from "@/lib/utils";
import { ExtractedItemCard, ManualTextForm, SourceMetaForm } from "./source-forms";
import { deleteFlashcard, deleteSource, requeueAnalysis } from "../../actions";
import { AddFlashcardForm, MakeFlashcardsButton } from "./flashcards";

export default async function SourceDetail({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ edit?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  const user = await requireUser();
  const supabase = await createClient();
  const { data: s } = await supabase.from("knowledge_sources").select("*").eq("id", id).maybeSingle();
  if (!s) notFound();
  const [{ data: files }, { data: items }, { data: jobs }, { data: reviews }, { data: principles }, { count: chunkCount }] = await Promise.all([
    supabase.from("source_files").select("*").eq("source_id", id),
    supabase.from("extracted_items").select("*").eq("source_id", id).order("item_type").order("created_at"),
    supabase.from("ingestion_jobs").select("*").eq("source_id", id).order("created_at", { ascending: false }),
    supabase.from("knowledge_reviews").select("*").eq("item_type", "source").eq("item_id", id).order("created_at", { ascending: false }),
    supabase.from("principles").select("id, code, title, status").eq("original_source_id", id),
    supabase.from("source_chunks").select("id", { count: "exact", head: true }).eq("source_id", id),
  ]);
  const { data: cards } = await supabase.from("flashcards").select("id, front, back").eq("source_id", id).order("created_at");
  const file = files?.[0];
  const canEdit = hasRole(user, EDITORS);
  const allowed = allowedTransitions(s.status as KnowledgeStatus, { editor: canEdit, mentor: hasRole(user, ["mentor_reviewer"]) });
  const findings = (s.sensitive_findings as { type: string; sample: string }[]) ?? [];
  const pending = (items ?? []).filter((i) => i.status === "pending");
  const text: string = file?.extracted_text ?? "";
  const pages = text.split(/(?=\[page \d+\])/);

  return (
    <div className="px-4 py-8 md:px-8">
      <PageHeader
        eyebrow="Source review"
        title={s.title}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <StatusBadge status={s.status} />
            <Badge>{s.source_type.replace(/_/g, " ")}</Badge>
            <Badge>visibility: {s.visibility}</Badge>
            <Badge tone={s.rights_status === "unknown" ? "warning" : "success"}>rights: {s.rights_status.replace(/_/g, " ")}</Badge>
            {s.language && <Badge>lang: {s.language}</Badge>}
            <span className="text-xs text-fg-3">{chunkCount ?? 0} chunks</span>
          </span>
        }
        actions={
          <>
            {canEdit && aiConfigured() && <form action={requeueAnalysis.bind(null, id)}><Button size="sm" variant="secondary" type="submit"><RefreshCw /> Re-run AI analysis</Button></form>}
            {hasRole(user, PLATFORM_STAFF) && <form action={deleteSource.bind(null, id)}><Button size="sm" variant="danger" type="submit"><Trash2 /> Delete</Button></form>}
          </>
        }
      />
      {findings.length > 0 && (
        <Notice tone="warning" title={`Potentially sensitive information detected (${findings.length})`} className="mb-5">
          {[...new Set(findings.map((f) => f.type))].join(", ")}. Review before publishing; remove or restrict visibility if needed. Samples are masked.
        </Notice>
      )}
      {file?.extraction_status === "needs_manual" && (
        <Notice tone="warning" title="Manual transcription needed" className="mb-5">{file.extraction_note}</Notice>
      )}

      <div className="grid gap-5 xl:grid-cols-2">
        {/* Left: source content */}
        <Surface className="p-5">
          <SectionTitle aside={canEdit && <Link href={sp.edit ? `?` : `?edit=1`} className="text-xs text-fg-2 hover:text-fg">{sp.edit ? "Done" : "Correct text"}</Link>}>Source content</SectionTitle>
          {file && <p className="mb-3 text-xs text-fg-3">{file.file_name} · {(file.size_bytes / 1024).toFixed(0)} KB · sha256 {file.sha256.slice(0, 12)}… {file.page_count ? `· ${file.page_count} pages` : ""}</p>}
          {sp.edit && canEdit ? (
            <ManualTextForm sourceId={id} initial={text} />
          ) : text ? (
            <div className="max-h-[75vh] space-y-4 overflow-y-auto pr-2">
              {pages.map((pg, i) => (
                <div key={i} className="whitespace-pre-wrap text-[13px] leading-relaxed text-fg-2" dir="auto">{pg}</div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-fg-3">No text extracted yet. Check the jobs below.</p>
          )}
        </Surface>

        {/* Right: extracted knowledge + workflow */}
        <div className="space-y-5">
          <Surface className="p-5">
            <SectionTitle>Workflow</SectionTitle>
            <WorkflowActions itemType="source" id={id} allowed={allowed} />
            {s.rights_status === "unknown" && allowed.includes("published") && <p className="mt-2 text-xs text-warning">Record rights status before publishing; the database will refuse otherwise.</p>}
          </Surface>

          <Surface className="p-5">
            <SectionTitle aside={<span className="text-xs text-fg-3">{pending.length} pending</span>}>AI-extracted knowledge</SectionTitle>
            {!items?.length ? (
              <p className="text-sm text-fg-2">{aiConfigured() ? "No extracted items yet (analysis queued or not run)." : "AI extraction is off (no provider key). Create principles manually from this source."}</p>
            ) : (
              <div className="max-h-[60vh] space-y-3 overflow-y-auto pr-1">
                {items.map((it) => <ExtractedItemCard key={it.id} item={it} canEdit={canEdit} />)}
              </div>
            )}
            {canEdit && <Button asChild size="sm" variant="secondary" className="mt-4"><Link href={`/admin/principles/new?source=${id}`}>Create principle manually</Link></Button>}
          </Surface>

          <Surface className="p-5">
            <SectionTitle aside={<span className="text-xs text-fg-3">{cards?.length ?? 0} cards</span>}>Flashcards</SectionTitle>
            <p className="mb-3 text-xs text-fg-3">Learners see these in Flashcards only after this source is published. Cards come straight from the extracted concepts, Q&amp;A and mistakes, with no extra AI call.</p>
            {canEdit && <div className="mb-4 space-y-4"><MakeFlashcardsButton sourceId={id} /><details><summary className="cursor-pointer text-xs text-fg-2">Add a card by hand</summary><div className="mt-2"><AddFlashcardForm sourceId={id} /></div></details></div>}
            <ul className="space-y-2 text-sm">
              {(cards ?? []).map((c) => (
                <li key={c.id} className="flex items-start justify-between gap-3 border-b border-line pb-2 last:border-0">
                  <div dir="auto"><p className="font-medium">{c.front}</p><p className="mt-1 whitespace-pre-line text-xs text-fg-2">{c.back}</p></div>
                  {canEdit && <form action={deleteFlashcard}><input type="hidden" name="id" value={c.id} /><button className="text-xs text-fg-3 hover:text-critical" aria-label="Delete card">Delete</button></form>}
                </li>
              ))}
            </ul>
          </Surface>
          <Surface className="p-5">
            <SectionTitle>Principles from this source</SectionTitle>
            {principles?.length ? (
              <ul className="space-y-1.5">{principles.map((p) => (
                <li key={p.id} className="flex items-center gap-2 text-sm"><Link href={`/admin/principles/${p.id}`} className="hover:underline"><span className="font-mono text-xs text-fg-3">{p.code}</span> {p.title}</Link><StatusBadge status={p.status} /></li>
              ))}</ul>
            ) : <p className="text-sm text-fg-3">None yet.</p>}
          </Surface>

          <Surface className="p-5">
            <SectionTitle>Metadata & permissions</SectionTitle>
            <SourceMetaForm id={id} canEdit={canEdit} d={{
              title: s.title, source_type: s.source_type, source_date: s.source_date ?? "", lecture_number: s.lecture_number ?? "",
              ownership: s.ownership ?? "", rights_status: s.rights_status, visibility: s.visibility, permissions_note: s.permissions_note ?? "", description: s.description ?? "",
            }} />
          </Surface>

          <Surface className="p-5">
            <SectionTitle>Jobs</SectionTitle>
            <ul className="space-y-2 text-sm">
              {(jobs ?? []).map((j) => (
                <li key={j.id} className="flex flex-wrap items-center gap-2">
                  <JobBadge status={j.status} /><span>{j.kind}</span><span className="text-xs text-fg-3">{j.stage} · {formatDateTime(j.updated_at)}</span>
                  {j.last_error && <span className="w-full text-xs text-critical">{j.last_error}</span>}
                  {j.status === "succeeded" && j.result && Object.keys(j.result).length > 0 && <code className="w-full truncate text-[11px] text-fg-3">{JSON.stringify(j.result)}</code>}
                </li>
              ))}
            </ul>
          </Surface>

          <Surface className="p-5">
            <SectionTitle>History</SectionTitle>
            <ul className="space-y-2 text-xs text-fg-2">
              {(reviews ?? []).map((r) => (
                <li key={r.id}>{formatDateTime(r.created_at)} — {r.action}: {r.from_status ?? "—"} → {r.to_status ?? "—"}{r.note ? ` · "${r.note}"` : ""}</li>
              ))}
              {!reviews?.length && <li className="text-fg-3">No review actions yet.</li>}
            </ul>
          </Surface>
        </div>
      </div>
    </div>
  );
}
