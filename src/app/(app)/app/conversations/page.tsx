import Link from "next/link";
import { Bookmark, MessagesSquare, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge, EmptyState, PageHeader, Surface } from "@/components/ui/primitives";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/lib/auth/session";
import { formatDateTime } from "@/lib/utils";
import { deleteConversation } from "../mentor/actions";

export const metadata = { title: "Saved Conversations" };

export default async function ConversationsPage({ searchParams }: { searchParams: Promise<{ all?: string }> }) {
  const user = await requireUser();
  const sp = await searchParams;
  const supabase = await createClient();
  let q = supabase.from("conversations").select("id, title, is_saved, message_count, last_message_at, businesses(brand_name)").order("last_message_at", { ascending: false, nullsFirst: false }).limit(100);
  if (!sp.all) q = q.eq("is_saved", true);
  const { data } = await q;
  return (
    <div className="mx-auto max-w-4xl px-4 py-8 md:px-8 md:py-10">
      <PageHeader
        eyebrow="Personal"
        title="Saved Conversations"
        description="Aap ki conversations sirf aap dekh sakte hain. Admins ko inki access nahi."
        actions={
          <div className="flex rounded-lg border border-line p-0.5 text-sm">
            <Link href="/app/conversations" className={`rounded-md px-3 py-1 ${!sp.all ? "bg-surface-2" : "text-fg-2"}`}>Saved</Link>
            <Link href="/app/conversations?all=1" className={`rounded-md px-3 py-1 ${sp.all ? "bg-surface-2" : "text-fg-2"}`}>All</Link>
          </div>
        }
      />
      {!data?.length ? (
        <EmptyState icon={sp.all ? <MessagesSquare /> : <Bookmark />} title={sp.all ? "Abhi koi conversation nahi" : "Koi saved conversation nahi"}>
          {sp.all ? "Mentor se pehli baat shuru karein." : "Conversation ke toolbar mein bookmark icon se save karein."}
        </EmptyState>
      ) : (
        <Surface>
          <ul className="divide-y divide-line">
            {data.map((c) => (
              <li key={c.id} className="flex items-center gap-3 px-4 py-3">
                <Link href={`/app/mentor/${c.id}`} className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{c.title}</p>
                  <p className="text-xs text-fg-3">
                    {formatDateTime(c.last_message_at, user.timezone)} · {c.message_count} messages
                    {(c.businesses as unknown as { brand_name: string } | null)?.brand_name ? ` · ${(c.businesses as unknown as { brand_name: string }).brand_name}` : ""}
                  </p>
                </Link>
                {c.is_saved && <Badge tone="indigo">Saved</Badge>}
                <form action={deleteConversation.bind(null, c.id)}>
                  <Button type="submit" size="icon" variant="ghost" aria-label={`Delete conversation ${c.title}`}><Trash2 /></Button>
                </form>
              </li>
            ))}
          </ul>
        </Surface>
      )}
    </div>
  );
}
