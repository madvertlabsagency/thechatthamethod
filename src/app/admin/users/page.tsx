import { Badge, PageHeader, SectionTitle, Surface } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/server";
import { hasRole, requireRole, PLATFORM_STAFF } from "@/lib/auth/session";
import { formatDate } from "@/lib/utils";
import { setWaitlistStatus } from "../platform/actions";
import { InviteForm, RoleForm } from "../platform/forms";

export const metadata = { title: "Users & Roles" };

export default async function UsersPage() {
  const me = await requireRole(PLATFORM_STAFF);
  const isOwner = hasRole(me, ["platform_owner"]);
  const supabase = await createClient();
  const [{ data: profiles }, { data: roles }, { data: waitlist }, { data: invites }] = await Promise.all([
    supabase.from("profiles").select("id, email, full_name, created_at").order("created_at", { ascending: false }).limit(200),
    supabase.from("platform_roles").select("user_id, role"),
    supabase.from("waitlist_entries").select("*").order("created_at", { ascending: false }).limit(100),
    supabase.from("invitations").select("id, email, accepted_at, expires_at, created_at").is("organization_id", null).order("created_at", { ascending: false }).limit(50),
  ]);
  const rolesOf = (id: string) => (roles ?? []).filter((r) => r.user_id === id).map((r) => r.role as string);
  return (
    <div className="mx-auto max-w-6xl px-4 py-8 md:px-8">
      <PageHeader eyebrow="Platform" title="Users & Roles" description="Platform roles control admin access. Admin roles do not grant access to users' private businesses or conversations." />
      <div className="grid gap-5 lg:grid-cols-[1fr_380px]">
        <Surface className="overflow-x-auto p-5">
          <SectionTitle aside={<span className="text-xs text-fg-3">{profiles?.length ?? 0} users</span>}>Users</SectionTitle>
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-fg-3"><tr><th className="py-2 pr-3 font-medium">User</th><th className="py-2 pr-3 font-medium">Platform roles</th><th className="py-2 pr-3 font-medium">Joined</th>{isOwner && <th className="py-2 font-medium">Change role</th>}</tr></thead>
            <tbody>
              {(profiles ?? []).map((p) => (
                <tr key={p.id} className="border-t border-line align-top">
                  <td className="py-3 pr-3"><p className="font-medium">{p.full_name || "—"}</p><p className="text-xs text-fg-3">{p.email}</p></td>
                  <td className="py-3 pr-3"><div className="flex flex-wrap gap-1">{rolesOf(p.id).map((r) => <Badge key={r} tone="indigo">{r}</Badge>)}{!rolesOf(p.id).length && <span className="text-xs text-fg-3">user</span>}</div></td>
                  <td className="py-3 pr-3 text-xs text-fg-2">{formatDate(p.created_at)}</td>
                  {isOwner && <td className="py-3"><RoleForm userId={p.id} roles={rolesOf(p.id)} /></td>}
                </tr>
              ))}
            </tbody>
          </table>
        </Surface>
        <div className="space-y-5">
          <Surface className="p-5">
            <SectionTitle>Invite to private beta</SectionTitle>
            <p className="mb-3 text-xs text-fg-2">Creates a single-use link valid for 7 days. No email provider is connected yet, so share the link yourself.</p>
            <InviteForm />
            <ul className="mt-4 space-y-1 text-xs">
              {(invites ?? []).map((i) => (
                <li key={i.id} className="flex justify-between gap-2"><span className="truncate">{i.email}</span>
                  {i.accepted_at ? <Badge tone="success">accepted</Badge> : new Date(i.expires_at) < new Date() ? <Badge>expired</Badge> : <Badge tone="warning">pending</Badge>}</li>
              ))}
            </ul>
          </Surface>
          <Surface className="p-5" id="waitlist">
            <SectionTitle aside={<span className="text-xs text-fg-3">{waitlist?.filter((w) => w.status === "pending").length ?? 0} pending</span>}>Waitlist</SectionTitle>
            <ul className="space-y-3 text-sm">
              {(waitlist ?? []).map((w) => (
                <li key={w.id} className="border-b border-line pb-3 last:border-0">
                  <div className="flex items-center justify-between gap-2"><span className="truncate font-medium">{w.name || w.email}</span><Badge tone={w.status === "invited" ? "success" : w.status === "declined" ? "critical" : "warning"}>{w.status}</Badge></div>
                  <p className="text-xs text-fg-3">{w.email} · {w.business_stage ?? "stage not given"} · {formatDate(w.created_at)}</p>
                  {w.note && <p className="mt-1 text-xs text-fg-2">{w.note}</p>}
                  {w.status === "pending" && (
                    <div className="mt-2 flex gap-2">
                      <InviteForm compact email={w.email} waitlistId={w.id} />
                      <form action={setWaitlistStatus}><input type="hidden" name="id" value={w.id} /><input type="hidden" name="status" value="declined" /><Button size="sm" variant="ghost" type="submit">Decline</Button></form>
                    </div>
                  )}
                </li>
              ))}
              {!waitlist?.length && <li className="text-fg-3">No waitlist entries yet.</li>}
            </ul>
          </Surface>
        </div>
      </div>
    </div>
  );
}
