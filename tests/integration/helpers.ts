import { config } from "dotenv";
import { randomUUID } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

config({ path: ".env.local", quiet: true });
export const URL = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const PUB = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;
const SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY!;
if (!URL || !/127\.0\.0\.1|localhost/.test(URL)) throw new Error("Integration tests only run against the local Supabase stack");

export const admin = createClient(URL, SERVICE, { auth: { persistSession: false, autoRefreshToken: false } });
export const anon = createClient(URL, PUB, { auth: { persistSession: false, autoRefreshToken: false } });

export type TestUser = { id: string; email: string; client: SupabaseClient; orgId: string };
const created: string[] = [];

export async function makeUser(roles: string[] = []): Promise<TestUser> {
  const email = `it-${randomUUID().slice(0, 8)}@test.local`;
  const password = `Pw-${randomUUID()}`;
  const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  if (error) throw error;
  created.push(data.user.id);
  for (const role of roles) {
    const r = await admin.from("platform_roles").insert({ user_id: data.user.id, role });
    if (r.error) throw r.error;
  }
  const client = createClient(URL, PUB, { auth: { persistSession: false, autoRefreshToken: false } });
  const s = await client.auth.signInWithPassword({ email, password });
  if (s.error) throw s.error;
  const { data: p } = await admin.from("profiles").select("active_organization_id").eq("id", data.user.id).single();
  return { id: data.user.id, email, client, orgId: p!.active_organization_id };
}

export async function cleanupUsers() {
  for (const id of created.splice(0)) await admin.auth.admin.deleteUser(id);
}

export const uniq = (p: string) => `${p}-${randomUUID().slice(0, 6)}`;
