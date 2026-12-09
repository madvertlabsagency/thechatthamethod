import { createClient } from "@/lib/supabase/server";
import { getSessionUser } from "@/lib/auth/session";
import { audit } from "@/lib/audit";

/** Personal data export. Uses the user's RLS client, so it can only include their own data. */
export async function GET() {
  const user = await getSessionUser();
  if (!user) return Response.json({ error: "Not signed in" }, { status: 401 });
  const supabase = await createClient();
  const [profile, prefs, memberships, businesses, conversations, messages, feedback, memories] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", user.id).single(),
    supabase.from("user_preferences").select("*").eq("user_id", user.id).maybeSingle(),
    supabase.from("organization_members").select("organization_id, role, organizations(name)").eq("user_id", user.id),
    supabase.from("businesses").select("*"),
    supabase.from("conversations").select("*").eq("user_id", user.id),
    supabase.from("messages").select("*, message_citations(*)").order("created_at"),
    supabase.from("conversation_feedback").select("*").eq("user_id", user.id),
    supabase.from("user_memories").select("*").eq("user_id", user.id),
  ]);
  await audit({ actorId: user.id, action: "account.data_exported", targetType: "user", targetId: user.id });
  const body = JSON.stringify(
    {
      exported_at: new Date().toISOString(),
      profile: profile.data, preferences: prefs.data, memberships: memberships.data, businesses: businesses.data,
      conversations: conversations.data, messages: messages.data, feedback: feedback.data, memories: memories.data,
    },
    null,
    2,
  );
  return new Response(body, {
    headers: { "content-type": "application/json", "content-disposition": `attachment; filename="chhatta-method-export-${new Date().toISOString().slice(0, 10)}.json"` },
  });
}
