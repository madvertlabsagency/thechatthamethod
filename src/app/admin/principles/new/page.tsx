import { PageHeader } from "@/components/ui/primitives";
import { PrincipleForm } from "@/components/admin/principle-form";
import { createClient } from "@/lib/supabase/server";
import { EDITORS, requireRole } from "@/lib/auth/session";
import { createPrinciple } from "../actions";

export const metadata = { title: "New principle" };

export default async function NewPrinciple({ searchParams }: { searchParams: Promise<{ source?: string }> }) {
  await requireRole(EDITORS);
  const sp = await searchParams;
  const supabase = await createClient();
  const { data: sources } = await supabase.from("knowledge_sources").select("id, title").order("created_at", { ascending: false }).limit(200);
  return (
    <div className="mx-auto max-w-5xl px-4 py-8 md:px-8">
      <PageHeader eyebrow="Principles" title="New principle" description="Starts as a Draft. It becomes mentor authority only after mentor approval and publishing." />
      <PrincipleForm action={createPrinciple} isNew sources={sources ?? []} d={{ original_source_id: sp.source ?? "", visibility: "members" }} />
    </div>
  );
}
