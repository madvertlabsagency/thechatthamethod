import { AdminSidebar } from "@/components/admin/admin-sidebar";
import { KNOWLEDGE_STAFF, requireRole } from "@/lib/auth/session";

export const metadata = { title: { default: "Admin", template: "%s · Admin · The Chhatta Method" } };

/** Admin authorization is enforced here on the server (and again by RLS + RPC checks). */
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await requireRole(KNOWLEDGE_STAFF, "/admin");
  return (
    <div className="flex min-h-dvh flex-col bg-bg md:flex-row">
      <AdminSidebar roles={user.platformRoles} />
      <main id="main" className="min-w-0 flex-1">{children}</main>
    </div>
  );
}
