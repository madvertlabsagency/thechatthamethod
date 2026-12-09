"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { requireUser } from "@/lib/auth/session";

export async function toggleSaved(conversationId: string, saved: boolean) {
  await requireUser();
  const id = z.string().uuid().parse(conversationId);
  const supabase = await createClient();
  await supabase.from("conversations").update({ is_saved: saved }).eq("id", id);
  revalidatePath("/app/conversations");
}

export async function sendFeedback(messageId: string, rating: "helpful" | "not_helpful" | "inaccurate") {
  const user = await requireUser();
  const id = z.string().uuid().parse(messageId);
  const r = z.enum(["helpful", "not_helpful", "inaccurate"]).parse(rating);
  const supabase = await createClient();
  // Ownership check through RLS: the user must be able to see the message.
  const { data: msg } = await supabase.from("messages").select("id, content").eq("id", id).maybeSingle();
  if (!msg) return;
  await supabase.from("conversation_feedback").upsert({ message_id: id, user_id: user.id, rating: r }, { onConflict: "message_id,user_id" });
  if (r === "inaccurate") {
    // Reported inaccuracies go to the mentor review queue; nothing is changed automatically.
    await createServiceClient().from("knowledge_conflicts").insert({
      item_a_type: "message",
      item_a_id: id,
      description: "User reported an inaccurate mentor answer",
      evidence: msg.content.slice(0, 2000),
      detected_by: "user_report",
      reported_by: user.id,
    });
  }
}

export async function deleteConversation(conversationId: string) {
  await requireUser();
  const supabase = await createClient();
  await supabase.from("conversations").delete().eq("id", z.string().uuid().parse(conversationId));
  revalidatePath("/app/conversations");
}

export async function renameConversation(conversationId: string, title: string) {
  await requireUser();
  const supabase = await createClient();
  await supabase.from("conversations").update({ title: z.string().trim().min(1).max(120).parse(title) }).eq("id", z.string().uuid().parse(conversationId));
  revalidatePath("/app/conversations");
}
