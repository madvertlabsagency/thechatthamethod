"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { KNOWLEDGE_STAFF, requireRole } from "@/lib/auth/session";
import { audit } from "@/lib/audit";

export async function resolveConflict(id: string, status: "resolved" | "dismissed") {
  const user = await requireRole(KNOWLEDGE_STAFF);
  const supabase = await createClient();
  await supabase.from("knowledge_conflicts").update({ status: z.enum(["resolved", "dismissed"]).parse(status), resolved_by: user.id, resolved_at: new Date().toISOString() }).eq("id", z.string().uuid().parse(id));
  await audit({ actorId: user.id, action: `knowledge.conflict_${status}`, targetType: "knowledge_conflict", targetId: id });
  revalidatePath("/admin/review");
}
