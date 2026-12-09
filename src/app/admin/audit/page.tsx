import Link from "next/link";
import { PageHeader, Surface } from "@/components/ui/primitives";
import { Input } from "@/components/ui/form";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/server";
import { requireRole, PLATFORM_STAFF } from "@/lib/auth/session";
import { formatDateTime } from "@/lib/utils";

export const metadata = { title: "Audit Logs" };
const PAGE = 50;

export default async function AuditPage({ searchParams }: { searchParams: Promise<{ q?: string; page?: string }> }) {
  await requireRole(PLATFORM_STAFF);
  const { q, page } = await searchParams;
  const p = Math.max(0, Number(page) || 0);
  const supabase = await createClient();
  let query = supabase.from("audit_logs").select("id, actor_id, action, target_type, target_id, metadata, created_at").order("created_at", { ascending: false }).range(p * PAGE, p * PAGE + PAGE);
  if (q) query = query.ilike("action", `%${q.replace(/[%_]/g, "")}%`);
  const { data } = await query;
  const rows = (data ?? []).slice(0, PAGE);
  const ids = [...new Set(rows.map((r) => r.actor_id).filter(Boolean))] as string[];
  const { data: actors } = ids.length ? await supabase.from("profiles").select("id, email").in("id", ids) : { data: [] };
  const who = (id: string | null) => (id ? actors?.find((a) => a.id === id)?.email ?? id.slice(0, 8) : "system");
  return (
    <div className="mx-auto max-w-6xl px-4 py-8 md:px-8">
      <PageHeader eyebrow="Platform" title="Audit Logs" description="Append-only record of sensitive actions: approvals, publishing, consent, role and budget changes, uploads, deletions." />
      <form className="mb-4 flex max-w-md gap-2" role="search">
        <label htmlFor="q" className="sr-only">Filter by action</label>
        <Input id="q" name="q" defaultValue={q} placeholder="Filter by action, e.g. knowledge." />
        <Button type="submit" variant="secondary">Filter</Button>
      </form>
      <Surface className="overflow-x-auto p-0">
        <table className="w-full text-sm">
          <thead className="text-left text-xs text-fg-3"><tr><th className="px-4 py-3 font-medium">When</th><th className="px-4 py-3 font-medium">Actor</th><th className="px-4 py-3 font-medium">Action</th><th className="px-4 py-3 font-medium">Target</th><th className="px-4 py-3 font-medium">Details</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="border-t border-line align-top">
                <td className="whitespace-nowrap px-4 py-2 text-xs text-fg-2">{formatDateTime(r.created_at)}</td>
                <td className="px-4 py-2 text-xs">{who(r.actor_id)}</td>
                <td className="px-4 py-2 font-mono text-xs">{r.action}</td>
                <td className="px-4 py-2 text-xs text-fg-2">{r.target_type ? `${r.target_type} ${r.target_id?.slice(0, 8) ?? ""}` : "—"}</td>
                <td className="max-w-xs px-4 py-2"><code className="block truncate text-[11px] text-fg-3" title={JSON.stringify(r.metadata)}>{Object.keys(r.metadata ?? {}).length ? JSON.stringify(r.metadata) : ""}</code></td>
              </tr>
            ))}
            {!rows.length && <tr><td colSpan={5} className="px-4 py-8 text-center text-fg-3">No audit entries{q ? " match this filter" : " yet"}.</td></tr>}
          </tbody>
        </table>
      </Surface>
      <div className="mt-4 flex justify-between text-sm">
        {p > 0 ? <Link className="text-indigo-soft hover:underline" href={`?${new URLSearchParams({ ...(q ? { q } : {}), page: String(p - 1) })}`}>Newer</Link> : <span />}
        {(data?.length ?? 0) > PAGE && <Link className="text-indigo-soft hover:underline" href={`?${new URLSearchParams({ ...(q ? { q } : {}), page: String(p + 1) })}`}>Older</Link>}
      </div>
    </div>
  );
}
