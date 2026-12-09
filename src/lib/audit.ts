import "server-only";
import { createServiceClient } from "@/lib/supabase/server";
import { log } from "@/lib/log";

export async function audit(entry: {
  actorId: string | null;
  action: string;
  targetType?: string;
  targetId?: string | null;
  organizationId?: string | null;
  metadata?: Record<string, unknown>;
  requestId?: string;
}) {
  const { error } = await createServiceClient().from("audit_logs").insert({
    actor_id: entry.actorId,
    action: entry.action,
    target_type: entry.targetType ?? null,
    target_id: entry.targetId ?? null,
    organization_id: entry.organizationId ?? null,
    metadata: entry.metadata ?? {},
    request_id: entry.requestId ?? null,
  });
  if (error) log("error", "audit.write_failed", { action: entry.action, error: error.message });
}
