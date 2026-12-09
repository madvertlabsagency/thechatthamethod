import { MentorChat } from "@/components/mentor/chat";
import { getMentorPresentation } from "@/lib/mentor/branding";
import { aiConfigured } from "@/lib/env";
import { listBusinesses } from "./data";

export const metadata = { title: "AI Mentor" };

export default async function MentorPage({ searchParams }: { searchParams: Promise<{ q?: string; business?: string; mode?: string }> }) {
  const sp = await searchParams;
  const [mentor, businesses] = await Promise.all([getMentorPresentation(), listBusinesses()]);
  const businessId = businesses.some((b) => b.id === sp.business) ? sp.business : null;
  return (
    <MentorChat
      key={sp.q ?? "new"}
      initialMessages={[]}
      businesses={businesses}
      initialBusinessId={businessId}
      initialMode={sp.mode}
      autoSend={sp.q?.slice(0, 4000)}
      assistantName={mentor.assistantName}
      mentorName={mentor.mentorName}
      portraits={mentor.portraits}
      aiConfigured={aiConfigured()}
    />
  );
}
