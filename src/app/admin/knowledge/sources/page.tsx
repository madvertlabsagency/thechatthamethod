import Link from "next/link";
import { Library, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge, EmptyState, PageHeader, Surface } from "@/components/ui/primitives";
import { StatusBadge } from "@/components/admin/status-badge";
import { createClient } from "@/lib/supabase/server";
import { formatDate } from "@/lib/utils";
import { KNOWLEDGE_STATUSES, STATUS_LABEL } from "@/lib/knowledge/workflow";

export const metadata = { title: "Source Library" };

export default async function SourcesPage({ searchParams }: { searchParams: Promise<{ status?: string; q?: string }> }) {
  const sp = await searchParams;
  const supabase = await createClient();
  let q = supabase.from("knowledge_sources").select("id, title, source_type, status, visibility, rights_status, language, contains_sensitive, created_at, source_files(extraction_status, page_count)").order("created_at", { ascending: false }).limit(200);
  if (sp.status) q = q.eq("status", sp.status);
  if (sp.q) q = q.ilike("title", `%${sp.q.replace(/[%_]/g, "")}%`);
  const { data } = await q;
  return (
    <div className="mx-auto max-w-6xl px-4 py-8 md:px-8">
      <PageHeader eyebrow="Knowledge" title="Source Library" actions={<Button asChild><Link href="/admin/knowledge/upload"><Upload /> Upload</Link></Button>} />
      <form className="mb-5 flex flex-wrap gap-2">
        <input name="q" defaultValue={sp.q} placeholder="Search titles…" aria-label="Search titles" className="h-9 rounded-lg border border-line bg-bg-2 px-3 text-sm" />
        <select name="status" defaultValue={sp.status ?? ""} aria-label="Status" className="h-9 rounded-lg border border-line bg-bg-2 px-3 text-sm">
          <option value="">All statuses</option>
          {KNOWLEDGE_STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
        </select>
        <Button type="submit" variant="secondary" size="sm" className="h-9">Filter</Button>
      </form>
      {!data?.length ? (
        <EmptyState icon={<Library />} title="No sources yet" action={<Button asChild><Link href="/admin/knowledge/upload">Upload first source</Link></Button>}>Lectures, notes and transcripts appear here after upload.</EmptyState>
      ) : (
        <Surface className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-fg-3">
              <tr className="border-b border-line">
                <th className="px-4 py-2.5 font-medium">Title</th><th className="px-4 py-2.5 font-medium">Type</th><th className="px-4 py-2.5 font-medium">Status</th>
                <th className="px-4 py-2.5 font-medium">Extraction</th><th className="px-4 py-2.5 font-medium">Rights</th><th className="px-4 py-2.5 font-medium">Added</th>
              </tr>
            </thead>
            <tbody>
              {data.map((s) => {
                const f = (s.source_files as { extraction_status: string; page_count: number | null }[])[0];
                return (
                  <tr key={s.id} className="border-b border-line last:border-0 hover:bg-white/[0.02]">
                    <td className="px-4 py-3"><Link className="font-medium hover:underline" href={`/admin/knowledge/sources/${s.id}`}>{s.title}</Link>{s.contains_sensitive && <Badge tone="warning" className="ml-2">Sensitive data</Badge>}</td>
                    <td className="px-4 py-3 text-fg-2">{s.source_type.replace(/_/g, " ")}</td>
                    <td className="px-4 py-3"><StatusBadge status={s.status} /></td>
                    <td className="px-4 py-3 text-fg-2">{f ? `${f.extraction_status.replace("_", " ")}${f.page_count ? ` · ${f.page_count}p` : ""}` : "—"}</td>
                    <td className="px-4 py-3 text-fg-2">{s.rights_status.replace(/_/g, " ")}</td>
                    <td className="px-4 py-3 text-fg-3">{formatDate(s.created_at)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Surface>
      )}
    </div>
  );
}
