import Link from "next/link";
import { Plus, BookOpenCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState, PageHeader, Surface } from "@/components/ui/primitives";
import { StatusBadge } from "@/components/admin/status-badge";
import { createClient } from "@/lib/supabase/server";
import { KNOWLEDGE_STATUSES, STATUS_LABEL } from "@/lib/knowledge/workflow";
import { formatDate } from "@/lib/utils";

export const metadata = { title: "Principles" };

export default async function AdminPrinciples({ searchParams }: { searchParams: Promise<{ status?: string; q?: string }> }) {
  const sp = await searchParams;
  const supabase = await createClient();
  let q = supabase.from("principles").select("id, code, title, category, status, version, visibility, updated_at").order("code");
  if (sp.status) q = q.eq("status", sp.status);
  if (sp.q) q = q.or(`title.ilike.%${sp.q.replace(/[%_,()]/g, "")}%,code.ilike.%${sp.q.replace(/[%_,()]/g, "")}%`);
  const { data } = await q;
  return (
    <div className="mx-auto max-w-6xl px-4 py-8 md:px-8">
      <PageHeader eyebrow="Knowledge" title="Principles" description="Structured principles engine. Only published versions are used as mentor authority." actions={<Button asChild><Link href="/admin/principles/new"><Plus /> New principle</Link></Button>} />
      <form className="mb-5 flex flex-wrap gap-2">
        <input name="q" defaultValue={sp.q} placeholder="Search code or title…" aria-label="Search" className="h-9 rounded-lg border border-line bg-bg-2 px-3 text-sm" />
        <select name="status" defaultValue={sp.status ?? ""} aria-label="Status" className="h-9 rounded-lg border border-line bg-bg-2 px-3 text-sm">
          <option value="">All statuses</option>{KNOWLEDGE_STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
        </select>
        <Button type="submit" variant="secondary" size="sm" className="h-9">Filter</Button>
      </form>
      {!data?.length ? (
        <EmptyState icon={<BookOpenCheck />} title="No principles yet">Create one manually or accept AI-extracted principles from a source.</EmptyState>
      ) : (
        <Surface className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-fg-3"><tr className="border-b border-line">
              <th className="px-4 py-2.5 font-medium">ID</th><th className="px-4 py-2.5 font-medium">Title</th><th className="px-4 py-2.5 font-medium">Category</th>
              <th className="px-4 py-2.5 font-medium">Status</th><th className="px-4 py-2.5 font-medium">Version</th><th className="px-4 py-2.5 font-medium">Updated</th>
            </tr></thead>
            <tbody>
              {data.map((p) => (
                <tr key={p.id} className="border-b border-line last:border-0 hover:bg-white/[0.02]">
                  <td className="px-4 py-3 font-mono text-xs text-fg-2">{p.code}</td>
                  <td className="px-4 py-3"><Link href={`/admin/principles/${p.id}`} className="font-medium hover:underline">{p.title}</Link></td>
                  <td className="px-4 py-3 text-fg-2">{p.category}</td>
                  <td className="px-4 py-3"><StatusBadge status={p.status} /></td>
                  <td className="px-4 py-3 tabular-nums text-fg-2">v{p.version}</td>
                  <td className="px-4 py-3 text-fg-3">{formatDate(p.updated_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Surface>
      )}
    </div>
  );
}
