import { PageHeader, Surface } from "@/components/ui/primitives";
import { NewDecisionForm } from "@/components/decisions/decision-forms";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/lib/auth/session";

export const metadata = { title: "New decision" };

export default async function NewDecisionPage({ searchParams }: { searchParams: Promise<{ business?: string }> }) {
  await requireUser();
  const { business } = await searchParams;
  const supabase = await createClient();
  const { data: businesses } = await supabase.from("businesses").select("id, brand_name, is_demo").is("archived_at", null).order("brand_name");
  return (
    <div className="mx-auto max-w-3xl px-4 py-8 md:px-8">
      <PageHeader eyebrow="Decision Lab" title="Review a decision" />
      <Surface className="p-5 md:p-6"><NewDecisionForm businesses={businesses ?? []} defaultBusiness={business} /></Surface>
    </div>
  );
}
