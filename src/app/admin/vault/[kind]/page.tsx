import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader, SectionTitle, Surface } from "@/components/ui/primitives";
import { StatusBadge } from "@/components/admin/status-badge";
import { createClient } from "@/lib/supabase/server";
import { KNOWLEDGE_STAFF, requireRole } from "@/lib/auth/session";
import { VAULT, kindFromSlug } from "@/lib/vault/config";
import { VaultForm } from "../forms";

export default async function VaultAdminList({ params }: { params: Promise<{ kind: string }> }) {
  const kind = kindFromSlug((await params).kind);
  if (!kind) notFound();
  await requireRole(KNOWLEDGE_STAFF);
  const cfg = VAULT[kind];
  const supabase = await createClient();
  const { data: rows } = await supabase.from(cfg.table).select(`id, ${cfg.titleField}, status, visibility, created_at`).order("created_at", { ascending: false }).limit(200);
  const items = (rows ?? []) as unknown as Record<string, string>[];
  return (
    <div className="mx-auto max-w-5xl px-4 py-8 md:px-8">
      <PageHeader eyebrow="Knowledge" title={cfg.plural} description="Items follow the same review workflow as principles: editorial review, mentor approval, then publish. Learners only see published items." />
      <Surface className="mb-6 p-2">
        <ul className="divide-y divide-line">
          {items.map((r) => (
            <li key={r.id} className="flex items-center justify-between gap-3 px-3 py-2.5">
              <Link href={`/admin/vault/${cfg.slug}/${r.id}`} className="truncate font-medium hover:underline" dir="auto">{r[cfg.titleField]}</Link>
              <div className="flex shrink-0 items-center gap-2"><span className="text-xs text-fg-3">{r.visibility}</span><StatusBadge status={r.status} /></div>
            </li>
          ))}
          {!items.length && <li className="px-3 py-3 text-sm text-fg-3">Nothing here yet.</li>}
        </ul>
      </Surface>
      <Surface className="p-5"><SectionTitle>New {cfg.label.toLowerCase()}</SectionTitle><VaultForm kind={kind} /></Surface>
    </div>
  );
}
