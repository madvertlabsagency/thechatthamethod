"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth/session";
import { sha256Hex } from "@/lib/knowledge/file-validation";
import { MENTOR_STATES } from "@/lib/mentor/branding";
import { audit } from "@/lib/audit";

export type MState = { error?: string; ok?: string } | undefined;

export async function saveMentorProfile(_: MState, form: FormData): Promise<MState> {
  const user = await requireRole(["platform_owner", "platform_admin", "mentor_reviewer"]);
  const parsed = z.object({
    id: z.string().uuid().optional().or(z.literal("")),
    display_name: z.string().trim().min(2).max(80),
    public_title: z.string().trim().max(120).optional(),
    short_bio: z.string().trim().max(2000).optional(),
  }).safeParse(Object.fromEntries(form.entries()));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const supabase = await createClient();
  const { id, ...rest } = parsed.data;
  const { error } = id ? await supabase.from("mentor_profiles").update(rest).eq("id", id) : await supabase.from("mentor_profiles").insert(rest);
  if (error) return { error: error.message };
  await audit({ actorId: user.id, action: "mentor.profile_saved" });
  revalidatePath("/admin/mentor/consent");
  return { ok: "Saved" };
}

/** Records a consent decision. Only the platform owner or the mentor reviewer may do this. */
export async function recordConsent(_: MState, form: FormData): Promise<MState> {
  const user = await requireRole(["platform_owner", "mentor_reviewer"]);
  const parsed = z.object({
    mentor_profile_id: z.string().uuid(),
    consent_type: z.enum(["name", "likeness", "voice", "course_material", "public_copy", "public_launch"]),
    status: z.enum(["granted", "withdrawn", "pending"]),
    scope: z.string().trim().max(500).optional(),
    evidence_note: z.string().trim().min(10, "Describe the evidence (e.g. signed agreement, date, witness)").max(2000),
  }).safeParse(Object.fromEntries(form.entries()));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const supabase = await createClient();
  const now = new Date().toISOString();
  const { data, error } = await supabase.from("mentor_consents").insert({
    ...parsed.data,
    recorded_by: user.id,
    granted_at: parsed.data.status === "granted" ? now : null,
    withdrawn_at: parsed.data.status === "withdrawn" ? now : null,
  }).select("id").single();
  if (error) return { error: error.message };
  await audit({ actorId: user.id, action: `mentor.consent_${parsed.data.status}`, targetType: "mentor_consent", targetId: data.id, metadata: { type: parsed.data.consent_type } });
  revalidatePath("/admin/mentor/consent");
  revalidatePath("/", "layout");
  return { ok: `Consent ${parsed.data.status} recorded` };
}

/** Upload or replace a portrait for one presentation state. Validated as PNG/WebP by magic bytes. */
export async function uploadAsset(_: MState, form: FormData): Promise<MState> {
  const user = await requireRole(["platform_owner", "platform_admin", "mentor_reviewer"]);
  const state = z.enum(MENTOR_STATES).safeParse(form.get("state"));
  const profileId = z.string().uuid().safeParse(form.get("mentor_profile_id"));
  const file = form.get("file");
  if (!state.success || !profileId.success || !(file instanceof File) || !file.size) return { error: "Choose a state and an image" };
  if (file.size > 10 * 1024 * 1024) return { error: "Max 10 MB" };
  const bytes = new Uint8Array(await file.arrayBuffer());
  const isPng = bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
  const isWebp = bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[8] === 0x57 && bytes[9] === 0x45;
  if (!isPng && !isWebp) return { error: "Only transparent PNG or WebP images" };
  const width = isPng ? (bytes[16] << 24) | (bytes[17] << 16) | (bytes[18] << 8) | bytes[19] : null;
  const height = isPng ? (bytes[20] << 24) | (bytes[21] << 16) | (bytes[22] << 8) | bytes[23] : null;
  const hash = await sha256Hex(bytes);
  const path = `${profileId.data}/${state.data}-${hash.slice(0, 12)}.${isPng ? "png" : "webp"}`;
  const supabase = await createClient();
  const { error: upErr } = await supabase.storage.from("mentor-assets").upload(path, bytes, { contentType: isPng ? "image/png" : "image/webp", upsert: true });
  if (upErr) return { error: upErr.message };
  await supabase.from("mentor_assets").update({ is_active: false }).eq("mentor_profile_id", profileId.data).eq("state", state.data).eq("is_active", true);
  const { error } = await supabase.from("mentor_assets").insert({
    mentor_profile_id: profileId.data, state: state.data, storage_path: path, mime_type: isPng ? "image/png" : "image/webp", width, height, sha256: hash, uploaded_by: user.id,
  });
  if (error) return { error: error.message };
  await audit({ actorId: user.id, action: "mentor.asset_replaced", metadata: { state: state.data, sha256: hash } });
  revalidatePath("/admin/mentor/assets");
  revalidatePath("/", "layout");
  return { ok: `Portrait for "${state.data.replace("_", " ")}" updated` };
}
