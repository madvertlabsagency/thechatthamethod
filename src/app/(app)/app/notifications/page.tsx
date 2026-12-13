import Link from "next/link";
import { PageHeader, Surface } from "@/components/ui/primitives";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/lib/auth/session";
import { formatDateTime } from "@/lib/utils";
import { markNotificationsRead } from "../intel-actions";

export const metadata = { title: "Notifications" };

export default async function Notifications() {
  const user = await requireUser("/app/notifications");
  const supabase = await createClient();
  const { data } = await supabase.from("notifications").select("id, kind, title, body, link, read_at, created_at").eq("user_id", user.id).order("created_at", { ascending: false }).limit(100);
  const unread = (data ?? []).filter((n) => !n.read_at).length;
  return (
    <div className="mx-auto max-w-3xl px-4 py-8 md:px-8">
      <PageHeader eyebrow="Personal" title="Notifications" description="In-app alerts for high and critical business issues. Email and push delivery are not set up yet." actions={unread ? <form action={markNotificationsRead}><button className="text-sm text-cyan-300 hover:underline">Mark all read ({unread})</button></form> : undefined} />
      <ul className="space-y-2">
        {(data ?? []).map((n) => (
          <li key={n.id}><Surface className={`p-4 ${n.read_at ? "opacity-70" : ""}`}>
            <p className="text-sm font-medium">{!n.read_at && <span className="mr-2 inline-block size-2 rounded-full bg-cyan-300" aria-label="unread" />}{n.link ? <Link href={n.link} className="hover:underline">{n.title}</Link> : n.title}</p>
            {n.body && <p className="mt-1 text-sm text-fg-2">{n.body}</p>}
            <p className="mt-1 text-xs text-fg-3">{formatDateTime(n.created_at)}</p>
          </Surface></li>
        ))}
        {!data?.length && <li className="text-sm text-fg-3">No notifications.</li>}
      </ul>
    </div>
  );
}
