import { Badge, SectionTitle, Surface } from "@/components/ui/primitives";
import { IntelShell } from "@/components/intel/shell";
import { TaskForm } from "@/components/intel/forms";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/lib/auth/session";
import { selectBusiness, userTimeZone } from "@/lib/intel/selection";
import { dayInZone } from "@/lib/intel/series";
import { setTaskStatus } from "../intel-actions";

export const metadata = { title: "Action Center" };

function StatusBtn({ id, to, label }: { id: string; to: string; label: string }) {
  return <form action={setTaskStatus}><input type="hidden" name="id" value={id} /><input type="hidden" name="status" value={to} /><button className="text-xs text-fg-2 hover:text-fg">{label}</button></form>;
}

export default async function Actions({ searchParams }: { searchParams: Promise<{ business?: string }> }) {
  const sp = await searchParams;
  const user = await requireUser("/app/actions");
  const supabase = await createClient();
  const { businesses, current } = await selectBusiness(supabase, sp.business);
  if (!current) return <IntelShell title="Action Center" businesses={businesses} current={null} />;
  const today = dayInZone(new Date(), await userTimeZone(supabase, user.id));
  const { data } = await supabase.from("action_items").select("id, title, detail, due_date, status, source_type, completed_at").eq("business_id", current.id).order("status").order("due_date", { ascending: true, nullsFirst: false }).limit(200);
  const open = (data ?? []).filter((t) => t.status === "open");
  const closed = (data ?? []).filter((t) => t.status !== "open").slice(0, 30);
  return (
    <IntelShell title="Action Center" description="Tasks from alerts, opportunities, strategies and your own list." businesses={businesses} current={current} width="max-w-4xl">
      <Surface className="mb-6 p-5"><SectionTitle>Add a task</SectionTitle><TaskForm businessId={current.id} /></Surface>
      <SectionTitle>Open ({open.length})</SectionTitle>
      <ul className="mb-8 space-y-2">
        {open.map((t) => {
          const overdue = t.due_date && t.due_date < today;
          return (
            <li key={t.id}><Surface className="flex flex-wrap items-center justify-between gap-3 p-3">
              <div><p className="text-sm" dir="auto">{t.title}</p><p className="text-xs text-fg-3">{t.source_type ?? "manual"}{t.due_date && <span className={overdue ? " text-critical" : ""}> · {overdue ? "overdue" : "due"} {t.due_date}</span>}</p></div>
              <div className="flex gap-3"><StatusBtn id={t.id} to="done" label="Done" /><StatusBtn id={t.id} to="dropped" label="Drop" /></div>
            </Surface></li>
          );
        })}
        {!open.length && <li className="text-sm text-fg-3">Nothing open.</li>}
      </ul>
      {!!closed.length && <><SectionTitle>Recently closed</SectionTitle><ul className="space-y-1 text-sm">{closed.map((t) => <li key={t.id} className="flex items-center justify-between gap-2"><span className="text-fg-2" dir="auto">{t.title} <Badge className="ml-1">{t.status}</Badge></span><StatusBtn id={t.id} to="open" label="Reopen" /></li>)}</ul></>}
    </IntelShell>
  );
}
