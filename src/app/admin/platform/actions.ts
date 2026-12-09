"use server";
import { randomBytes, createHash } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { requireRole, PLATFORM_STAFF } from "@/lib/auth/session";
import { audit } from "@/lib/audit";
import { env } from "@/lib/env";

export type PState = { error?: string; ok?: string; link?: string } | undefined;
const ROLES = ["platform_owner", "platform_admin", "mentor_reviewer", "knowledge_editor"] as const;

/** Grant or revoke a platform role. Owner only; the last owner cannot be removed. */
export async function setPlatformRole(_: PState, form: FormData): Promise<PState> {
  const actor = await requireRole(["platform_owner"]);
  const p = z.object({ user_id: z.string().uuid(), role: z.enum(ROLES), op: z.enum(["grant", "revoke"]) }).safeParse(Object.fromEntries(form.entries()));
  if (!p.success) return { error: "Invalid request" };
  const svc = createServiceClient();
  if (p.data.op === "revoke" && p.data.role === "platform_owner") {
    const { count } = await svc.from("platform_roles").select("user_id", { count: "exact", head: true }).eq("role", "platform_owner");
    if ((count ?? 0) <= 1) return { error: "Cannot remove the last platform owner" };
  }
  const { error } = p.data.op === "grant"
    ? await svc.from("platform_roles").upsert({ user_id: p.data.user_id, role: p.data.role, granted_by: actor.id })
    : await svc.from("platform_roles").delete().eq("user_id", p.data.user_id).eq("role", p.data.role);
  if (error) return { error: error.message };
  await audit({ actorId: actor.id, action: `platform_role.${p.data.op}`, targetType: "user", targetId: p.data.user_id, metadata: { role: p.data.role } });
  revalidatePath("/admin/users");
  return { ok: `${p.data.role} ${p.data.op === "grant" ? "granted" : "revoked"}` };
}

/**
 * Creates a single-use beta invitation. No email provider is configured in Phase 1,
 * so the link is shown once to the admin to share manually; only its hash is stored.
 */
export async function createInvitation(_: PState, form: FormData): Promise<PState> {
  const actor = await requireRole(PLATFORM_STAFF);
  const p = z.object({ email: z.string().trim().toLowerCase().email(), waitlist_id: z.string().uuid().optional().or(z.literal("")) }).safeParse(Object.fromEntries(form.entries()));
  if (!p.success) return { error: "Valid email required" };
  const token = randomBytes(24).toString("base64url");
  const svc = createServiceClient();
  const { data, error } = await svc.from("invitations").insert({
    organization_id: null, email: p.data.email, role: "org_member",
    token_hash: createHash("sha256").update(token).digest("hex"), invited_by: actor.id,
  }).select("id").single();
  if (error) return { error: error.message };
  if (p.data.waitlist_id) await svc.from("waitlist_entries").update({ status: "invited" }).eq("id", p.data.waitlist_id);
  await audit({ actorId: actor.id, action: "invitation.created", targetType: "invitation", targetId: data.id });
  revalidatePath("/admin/users");
  const link = `${env().NEXT_PUBLIC_APP_URL}/signup?invite=${token}&email=${encodeURIComponent(p.data.email)}`;
  return { ok: "Invitation created. Copy the link now; it will not be shown again.", link };
}

export async function setWaitlistStatus(form: FormData) {
  const actor = await requireRole(PLATFORM_STAFF);
  const p = z.object({ id: z.string().uuid(), status: z.enum(["pending", "declined"]) }).safeParse(Object.fromEntries(form.entries()));
  if (!p.success) return;
  const supabase = await createClient();
  await supabase.from("waitlist_entries").update({ status: p.data.status }).eq("id", p.data.id);
  await audit({ actorId: actor.id, action: `waitlist.${p.data.status}`, targetType: "waitlist_entry", targetId: p.data.id });
  revalidatePath("/admin/users");
}

export async function setFeatureFlag(form: FormData) {
  const actor = await requireRole(["platform_owner"]);
  const p = z.object({ key: z.string().min(1).max(60), enabled: z.enum(["true", "false"]) }).safeParse(Object.fromEntries(form.entries()));
  if (!p.success) return;
  const supabase = await createClient();
  await supabase.from("feature_flags").update({ enabled: p.data.enabled === "true", updated_by: actor.id, updated_at: new Date().toISOString() }).eq("key", p.data.key);
  await audit({ actorId: actor.id, action: "feature_flag.updated", metadata: { key: p.data.key, enabled: p.data.enabled } });
  revalidatePath("/", "layout");
}

const usd = z.coerce.number().min(0).max(1_000_000);
export async function updateBudget(_: PState, form: FormData): Promise<PState> {
  const actor = await requireRole(["platform_owner"]);
  const p = z.object({ scope: z.enum(["global_monthly", "org_daily", "user_daily"]), limit_usd: usd }).safeParse(Object.fromEntries(form.entries()));
  if (!p.success) return { error: "Enter a non-negative USD amount" };
  const supabase = await createClient();
  const { error } = await supabase.from("budget_limits").update({ limit_micro_usd: Math.round(p.data.limit_usd * 1_000_000), updated_at: new Date().toISOString() })
    .eq("scope", p.data.scope).is("scope_id", null);
  if (error) return { error: error.message };
  await audit({ actorId: actor.id, action: "budget.updated", metadata: { scope: p.data.scope, limit_usd: p.data.limit_usd } });
  revalidatePath("/admin/usage");
  return { ok: "Budget updated" };
}

export async function updatePricing(_: PState, form: FormData): Promise<PState> {
  const actor = await requireRole(["platform_owner"]);
  const p = z.object({ model: z.string().min(1).max(100), input_per_mtok_usd: usd, output_per_mtok_usd: usd, cache_read_per_mtok_usd: usd }).safeParse(Object.fromEntries(form.entries()));
  if (!p.success) return { error: "Invalid pricing" };
  const { model, ...rest } = p.data;
  const supabase = await createClient();
  const { error } = await supabase.from("ai_model_pricing").update({ ...rest, updated_at: new Date().toISOString() }).eq("model", model);
  if (error) return { error: error.message };
  await audit({ actorId: actor.id, action: "pricing.updated", metadata: p.data });
  revalidatePath("/admin/settings");
  return { ok: `Pricing for ${model} saved` };
}
