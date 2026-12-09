import Link from "next/link";
import { RotateCcw, X, Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState, PageHeader, Surface, Notice } from "@/components/ui/primitives";
import { JobBadge } from "@/components/admin/status-badge";
import { createClient } from "@/lib/supabase/server";
import { formatDateTime } from "@/lib/utils";
import { cancelJob, retryJob, runQueueNow } from "../actions";

export const metadata = { title: "Processing Queue" };

export default async function QueuePage() {
  const supabase = await createClient();
  const { data } = await supabase.from("ingestion_jobs").select("*, knowledge_sources(title)").order("created_at", { ascending: false }).limit(100);
  const { data: lastCron } = await supabase.from("system_jobs").select("status, started_at, finished_at").eq("name", "process-jobs").order("started_at", { ascending: false }).limit(1).maybeSingle();
  const backlog = (data ?? []).filter((j) => j.status === "queued").length;
  return (
    <div className="mx-auto max-w-6xl px-4 py-8 md:px-8">
      <PageHeader
        eyebrow="Knowledge"
        title="Processing Queue"
        description="Extraction, AI analysis and embedding jobs with retries (exponential backoff) and dead-letter state."
        actions={<form action={runQueueNow}><Button type="submit" variant="secondary"><Play /> Process queue now</Button></form>}
      />
      <Notice className="mb-5" tone={lastCron ? "neutral" : "warning"} title="Scheduler status">
        {lastCron
          ? `Last scheduled run: ${formatDateTime(lastCron.started_at)} (${lastCron.status}). Queued jobs: ${backlog}.`
          : `No scheduled run recorded yet. Jobs run right after upload and when you press "Process queue now"; configure the cron endpoint for automatic retries (see docs/DEPLOYMENT.md). Queued jobs: ${backlog}.`}
      </Notice>
      {!data?.length ? (
        <EmptyState title="Queue is empty">Upload a source to create extraction jobs.</EmptyState>
      ) : (
        <Surface className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-fg-3"><tr className="border-b border-line">
              <th className="px-4 py-2.5 font-medium">Source</th><th className="px-4 py-2.5 font-medium">Job</th><th className="px-4 py-2.5 font-medium">Status</th>
              <th className="px-4 py-2.5 font-medium">Progress</th><th className="px-4 py-2.5 font-medium">Attempts</th><th className="px-4 py-2.5 font-medium">Updated</th><th className="px-4 py-2.5" />
            </tr></thead>
            <tbody>
              {data.map((j) => (
                <tr key={j.id} className="border-b border-line align-top last:border-0">
                  <td className="px-4 py-3"><Link className="hover:underline" href={`/admin/knowledge/sources/${j.source_id}`}>{(j.knowledge_sources as { title: string } | null)?.title ?? "—"}</Link></td>
                  <td className="px-4 py-3 text-fg-2">{j.kind}</td>
                  <td className="px-4 py-3"><JobBadge status={j.status} />{j.last_error && <p className="mt-1 max-w-xs text-xs text-critical">{j.last_error}</p>}</td>
                  <td className="px-4 py-3">
                    <div className="h-1.5 w-28 overflow-hidden rounded-full bg-white/[0.06]" role="progressbar" aria-valuenow={j.progress} aria-valuemin={0} aria-valuemax={100}>
                      <div className="h-full bg-indigo" style={{ width: `${j.progress}%` }} />
                    </div>
                    <p className="mt-1 text-xs text-fg-3">{j.stage}</p>
                  </td>
                  <td className="px-4 py-3 tabular-nums text-fg-2">{j.attempts}/{j.max_attempts}</td>
                  <td className="px-4 py-3 text-xs text-fg-3">{formatDateTime(j.updated_at)}</td>
                  <td className="px-4 py-3">
                    <div className="flex gap-1">
                      {["failed", "dead", "cancelled"].includes(j.status) && <form action={retryJob.bind(null, j.id)}><Button size="sm" variant="secondary" type="submit"><RotateCcw /> Retry</Button></form>}
                      {j.status === "queued" && <form action={cancelJob.bind(null, j.id)}><Button size="sm" variant="ghost" type="submit" aria-label="Cancel job"><X /></Button></form>}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Surface>
      )}
    </div>
  );
}
