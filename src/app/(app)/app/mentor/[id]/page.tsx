import { notFound } from "next/navigation";
import { MentorChat } from "@/components/mentor/chat";
import { getMentorPresentation } from "@/lib/mentor/branding";
import { aiConfigured } from "@/lib/env";
import { listBusinesses, loadConversation } from "../data";

export default async function ConversationPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const [mentor, businesses, loaded] = await Promise.all([getMentorPresentation(), listBusinesses(), loadConversation(id)]);
  if (!loaded) notFound();
  return (
    <MentorChat
      key={id}
      conversationId={id}
      initialMessages={loaded.messages}
      businesses={businesses}
      initialBusinessId={loaded.conv.business_id}
      initialMode={loaded.conv.mode}
      initialSaved={loaded.conv.is_saved}
      assistantName={mentor.assistantName}
      mentorName={mentor.mentorName}
      portraits={mentor.portraits}
      aiConfigured={aiConfigured()}
    />
  );
}
