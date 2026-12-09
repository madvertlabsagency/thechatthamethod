"use server";
import { createHash } from "node:crypto";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { z } from "zod";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { getFlags } from "@/lib/flags";
import { env } from "@/lib/env";
import { audit } from "@/lib/audit";

export type FormState = { error?: string; ok?: string } | undefined;

function safeNext(next: unknown) {
  const n = typeof next === "string" ? next : "";
  return n.startsWith("/") && !n.startsWith("//") ? n : "/app";
}
async function origin() {
  const h = await headers();
  return env().NEXT_PUBLIC_APP_URL || `${h.get("x-forwarded-proto") ?? "http"}://${h.get("host")}`;
}

const emailSchema = z.string().trim().toLowerCase().email("Valid email likhein");

export async function signInWithPassword(_: FormState, form: FormData): Promise<FormState> {
  const parsed = z.object({ email: emailSchema, password: z.string().min(1, "Password likhein") }).safeParse({
    email: form.get("email"),
    password: form.get("password"),
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) return { error: error.message === "Email not confirmed" ? "Pehle apni email verify karein (inbox check karein)." : "Email ya password ghalat hai." };
  redirect(safeNext(form.get("next")));
}

export async function signInWithMagicLink(_: FormState, form: FormData): Promise<FormState> {
  const parsed = emailSchema.safeParse(form.get("email"));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithOtp({
    email: parsed.data,
    options: { shouldCreateUser: false, emailRedirectTo: `${await origin()}/auth/callback?next=${encodeURIComponent(safeNext(form.get("next")))}` },
  });
  // Same response whether or not the account exists (no account enumeration).
  if (error && !/not found|signups not allowed/i.test(error.message)) return { error: "Link nahi bheja ja saka. Thori der baad try karein." };
  return { ok: "Agar yeh email registered hai to sign-in link bhej diya gaya hai." };
}

const signupSchema = z.object({
  fullName: z.string().trim().min(2, "Naam likhein").max(80),
  email: emailSchema,
  password: z.string().min(10, "Password kam az kam 10 characters ka ho").max(128),
  invite: z.string().max(200).optional(),
});

export async function signUp(_: FormState, form: FormData): Promise<FormState> {
  const parsed = signupSchema.safeParse({
    fullName: form.get("fullName"),
    email: form.get("email"),
    password: form.get("password"),
    invite: (form.get("invite") as string) || undefined,
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const flags = await getFlags();
  const svc = createServiceClient();

  let invitation: { id: string; organization_id: string | null; role: string } | null = null;
  if (parsed.data.invite) {
    const tokenHash = createHash("sha256").update(parsed.data.invite).digest("hex");
    const { data } = await svc
      .from("invitations")
      .select("id, organization_id, role, email, expires_at, accepted_at")
      .eq("token_hash", tokenHash)
      .maybeSingle();
    if (!data || data.accepted_at || new Date(data.expires_at) < new Date() || data.email.toLowerCase() !== parsed.data.email) {
      return { error: "Invitation invalid ya expire ho chuki hai." };
    }
    invitation = data;
  } else if (!flags.publicSignup) {
    return { error: "Registration abhi invite-only hai. Waitlist join karein." };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: { data: { full_name: parsed.data.fullName }, emailRedirectTo: `${await origin()}/auth/callback?next=/app` },
  });
  if (error) return { error: error.message.includes("registered") ? "Yeh email pehle se registered hai." : "Account nahi ban saka. Dobara try karein." };
  if (invitation && data.user) {
    if (invitation.organization_id) {
      await svc.from("organization_members").upsert({ organization_id: invitation.organization_id, user_id: data.user.id, role: invitation.role });
    }
    await svc.from("invitations").update({ accepted_at: new Date().toISOString() }).eq("id", invitation.id);
    await audit({ actorId: data.user.id, action: "invitation.accepted", targetType: "invitation", targetId: invitation.id });
  }
  if (data.session) redirect("/app");
  return { ok: "Account ban gaya. Email verify karne ke liye inbox mein link check karein." };
}

export async function requestPasswordReset(_: FormState, form: FormData): Promise<FormState> {
  const parsed = emailSchema.safeParse(form.get("email"));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const supabase = await createClient();
  await supabase.auth.resetPasswordForEmail(parsed.data, { redirectTo: `${await origin()}/auth/callback?next=/reset-password` });
  return { ok: "Agar yeh email registered hai to reset link bhej diya gaya hai." };
}

export async function updatePassword(_: FormState, form: FormData): Promise<FormState> {
  const parsed = z.string().min(10, "Password kam az kam 10 characters ka ho").safeParse(form.get("password"));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const supabase = await createClient();
  const { data: u } = await supabase.auth.getUser();
  if (!u.user) return { error: "Reset link expire ho chuka hai. Naya link mangwayein." };
  const { error } = await supabase.auth.updateUser({ password: parsed.data });
  if (error) return { error: "Password update nahi hua." };
  await audit({ actorId: u.user.id, action: "auth.password_updated" });
  redirect("/app");
}

export async function joinWaitlist(_: FormState, form: FormData): Promise<FormState> {
  const parsed = z
    .object({ email: emailSchema, name: z.string().trim().max(80).optional(), stage: z.string().max(40).optional(), note: z.string().max(500).optional() })
    .safeParse({ email: form.get("email"), name: form.get("name") || undefined, stage: form.get("stage") || undefined, note: form.get("note") || undefined });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { error } = await createServiceClient()
    .from("waitlist_entries")
    .upsert({ email: parsed.data.email, name: parsed.data.name, business_stage: parsed.data.stage, note: parsed.data.note }, { onConflict: "email", ignoreDuplicates: true });
  if (error) return { error: "Abhi waitlist join nahi ho saki." };
  return { ok: "Shukriya. Aap waitlist par hain; invite bhejne par email aayegi." };
}
