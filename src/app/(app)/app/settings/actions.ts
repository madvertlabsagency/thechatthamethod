"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { requireUser } from "@/lib/auth/session";
import { audit } from "@/lib/audit";

export type SettingsState = { error?: string; ok?: string } | undefined;

const TIMEZONES = Intl.supportedValuesOf("timeZone");

export async function updateProfile(_: SettingsState, form: FormData): Promise<SettingsState> {
  const user = await requireUser();
  const parsed = z
    .object({
      full_name: z.string().trim().min(1).max(80),
      timezone: z.string().refine((t) => TIMEZONES.includes(t), "Unknown timezone"),
      preferred_language: z.enum(["ur", "roman_ur", "en"]),
    })
    .safeParse({ full_name: form.get("full_name"), timezone: form.get("timezone"), preferred_language: form.get("preferred_language") });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const supabase = await createClient();
  const { error } = await supabase.from("profiles").update(parsed.data).eq("id", user.id);
  if (error) return { error: "Save nahi hua." };
  const prefs = z.object({ mentor_mode: z.string().max(20), reduced_motion: z.boolean() }).parse({
    mentor_mode: form.get("mentor_mode") ?? "auto",
    reduced_motion: form.get("reduced_motion") === "on",
  });
  await supabase.from("user_preferences").upsert({ user_id: user.id, ...prefs, updated_at: new Date().toISOString() });
  revalidatePath("/app", "layout");
  return { ok: "Settings saved." };
}

export async function deleteAccount(_: SettingsState, form: FormData): Promise<SettingsState> {
  const user = await requireUser();
  if (form.get("confirm") !== "DELETE") return { error: 'Confirm karne ke liye "DELETE" likhein.' };
  const svc = createServiceClient();
  await audit({ actorId: user.id, action: "account.deletion_requested", targetType: "user", targetId: user.id });
  await svc.from("deletion_requests").insert({ user_id: user.id, scope: "account" });
  // Personal workspaces (and their businesses) are removed with the account; shared orgs keep their data.
  const { data: orgs } = await svc.from("organizations").select("id").eq("created_by", user.id).eq("is_personal", true);
  if (orgs?.length) await svc.from("organizations").delete().in("id", orgs.map((o) => o.id));
  const { error } = await svc.auth.admin.deleteUser(user.id);
  if (error) return { error: "Account delete nahi hua. Support se rabta karein." };
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/?deleted=1");
}
