import { Sidebar } from "@/components/app/sidebar";
import { KNOWLEDGE_STAFF, hasRole, requireUser } from "@/lib/auth/session";
import { getMentorPresentation } from "@/lib/mentor/branding";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser("/app");
  const mentor = await getMentorPresentation();
  return (
    <div className="flex min-h-dvh flex-col md:flex-row">
      <Sidebar assistantName={mentor.assistantName} userName={user.displayName} email={user.email} isStaff={hasRole(user, KNOWLEDGE_STAFF)} />
      <main id="main" className="atmosphere min-w-0 flex-1">
        {children}
      </main>
    </div>
  );
}
