import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { UIMessage } from "@/components/mentor/chat";

export async function listBusinesses() {
  const supabase = await createClient();
  const { data } = await supabase.from("businesses").select("id, brand_name, is_demo").is("archived_at", null).order("created_at");
  return data ?? [];
}

export async function loadConversation(id: string) {
  const supabase = await createClient();
  const { data: conv } = await supabase.from("conversations").select("id, title, business_id, mode, is_saved").eq("id", id).maybeSingle();
  if (!conv) return null;
  const { data: rows } = await supabase
    .from("messages")
    .select("id, role, content, generation_mode, metadata, message_citations(marker, label, title, reference, excerpt)")
    .eq("conversation_id", id)
    .order("created_at");
  const messages: UIMessage[] = (rows ?? []).map((r) => ({
    id: r.id,
    role: r.role as "user" | "assistant",
    content: r.content,
    generation: r.generation_mode,
    citations: ((r.message_citations as UIMessage["citations"]) ?? []).sort((a, b) => a.marker.localeCompare(b.marker, undefined, { numeric: true })),
    used: ((r.metadata as { used_markers?: string[] })?.used_markers) ?? [],
  }));
  return { conv, messages };
}
