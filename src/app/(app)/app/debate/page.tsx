import Link from "next/link";
import { Badge, PageHeader, SectionTitle, Surface } from "@/components/ui/primitives";
import { StartDebateForm } from "@/components/debate/debate-forms";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/lib/auth/session";
import { aiConfigured } from "@/lib/env";
import { formatDate } from "@/lib/utils";

export const metadata = { title: "Debate Room" };

export default async function DebateIndex({ searchParams }: { searchParams: Promise<{ principle?: string }> }) {
  await requireUser();
  const { principle } = await searchParams;
  const supabase = await createClient();
  const [{ data: debates }, { data: businesses }] = await Promise.all([
    supabase.from("debates").select("id, title, status, updated_at").order("updated_at", { ascending: false }).limit(30),
    supabase.from("businesses").select("id, brand_name, is_demo").is("archived_at", null).order("brand_name"),
  ]);
  return (
    <div className="mx-auto max-w-5xl px-4 py-8 md:px-8">
      <PageHeader eyebrow="Challenge My Strategy" title="Debate Room" description="Disagree with a principle or a piece of advice. The mentor restates your argument, explains the reasoning behind the principle, admits when you may be right, and suggests a test. Approved teachings are never rewritten by a debate; real evidence goes to the mentor for review." />
      {!aiConfigured() && <p className="mb-4 rounded-lg border border-warning/30 bg-warning/5 px-4 py-3 text-sm text-warning">AI is not configured: debates show the approved principle&apos;s own reasoning, exceptions and risks, but your specific argument is not evaluated.</p>}
      <div className="grid gap-5 lg:grid-cols-[1.2fr_1fr]">
        <Surface className="p-5"><StartDebateForm principleCode={principle} businesses={businesses ?? []} /></Surface>
        <Surface className="p-5">
          <SectionTitle>Your debates</SectionTitle>
          <ul className="space-y-2 text-sm">
            {(debates ?? []).map((d) => (
              <li key={d.id} className="flex items-center justify-between gap-2"><Link href={`/app/debate/${d.id}`} className="truncate hover:underline">{d.title}</Link><span className="shrink-0 text-xs text-fg-3">{d.status === "closed" ? <Badge>closed</Badge> : formatDate(d.updated_at)}</span></li>
            ))}
            {!debates?.length && <li className="text-fg-3">No debates yet.</li>}
          </ul>
        </Surface>
      </div>
    </div>
  );
}
