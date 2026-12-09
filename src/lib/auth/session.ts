import "server-only";
import { cache } from "react";
import { redirect, forbidden } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type PlatformRole = "platform_owner" | "platform_admin" | "mentor_reviewer" | "knowledge_editor";
export type OrgRole = "org_owner" | "org_admin" | "org_member" | "student" | "read_only";

export type SessionUser = {
  id: string;
  email: string;
  displayName: string;
  timezone: string;
  preferredLanguage: "ur" | "roman_ur" | "en";
  activeOrganizationId: string | null;
  platformRoles: PlatformRole[];
};

/** Verified current user (validated with the auth server), or null. Cached per request. */
export const getSessionUser = cache(async (): Promise<SessionUser | null> => {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) return null;
  const [{ data: profile }, { data: roles }] = await Promise.all([
    supabase.from("profiles").select("display_name, full_name, timezone, preferred_language, active_organization_id").eq("id", data.user.id).maybeSingle(),
    supabase.from("platform_roles").select("role").eq("user_id", data.user.id),
  ]);
  return {
    id: data.user.id,
    email: data.user.email ?? "",
    displayName: profile?.full_name || profile?.display_name || (data.user.email ?? "").split("@")[0],
    timezone: profile?.timezone ?? "Asia/Karachi",
    preferredLanguage: (profile?.preferred_language as SessionUser["preferredLanguage"]) ?? "roman_ur",
    activeOrganizationId: profile?.active_organization_id ?? null,
    platformRoles: (roles ?? []).map((r) => r.role as PlatformRole),
  };
});

export async function requireUser(next = "/app") {
  const user = await getSessionUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(next)}`);
  return user;
}

export function hasRole(user: SessionUser, roles: PlatformRole[]) {
  return user.platformRoles.some((r) => roles.includes(r));
}

export const KNOWLEDGE_STAFF: PlatformRole[] = ["platform_owner", "platform_admin", "mentor_reviewer", "knowledge_editor"];
export const EDITORS: PlatformRole[] = ["platform_owner", "platform_admin", "knowledge_editor"];
export const PLATFORM_STAFF: PlatformRole[] = ["platform_owner", "platform_admin"];

/** Server-side guard for admin surfaces. Independent of any UI visibility. */
export async function requireRole(roles: PlatformRole[], next = "/admin") {
  const user = await requireUser(next);
  if (!hasRole(user, roles)) forbidden();
  return user;
}

export type Membership = { organization_id: string; role: OrgRole; organizations: { id: string; name: string; is_personal: boolean } };

export const getMemberships = cache(async (): Promise<Membership[]> => {
  const supabase = await createClient();
  const user = await getSessionUser();
  if (!user) return [];
  const { data } = await supabase
    .from("organization_members")
    .select("organization_id, role, organizations(id, name, is_personal)")
    .eq("user_id", user.id);
  return (data ?? []) as unknown as Membership[];
});

/** Active organization the user belongs to (falls back to the first membership). */
export async function requireActiveOrg() {
  const user = await requireUser();
  const memberships = await getMemberships();
  const active = memberships.find((m) => m.organization_id === user.activeOrganizationId) ?? memberships[0];
  if (!active) redirect("/app/onboarding");
  return { user, membership: active, memberships };
}
