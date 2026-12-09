/**
 * Grant platform roles to an existing user by email.
 *   npm run admin:grant -- someone@example.com platform_admin knowledge_editor
 */
import { config } from "dotenv";
import { createClient } from "@supabase/supabase-js";

config({ path: ".env.local" });
const VALID = ["platform_owner", "platform_admin", "mentor_reviewer", "knowledge_editor"];
const [email, ...roles] = process.argv.slice(2);
if (!email || !roles.length || roles.some((r) => !VALID.includes(r))) {
  console.error(`Usage: npm run admin:grant -- <email> <role...>\nRoles: ${VALID.join(", ")}`);
  process.exit(1);
}
const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
const { data: profile, error } = await db.from("profiles").select("id").eq("email", email.toLowerCase()).maybeSingle();
if (error || !profile) { console.error("User not found. They must sign up first."); process.exit(1); }
for (const role of roles) {
  const { error: e } = await db.from("platform_roles").upsert({ user_id: profile.id, role });
  if (e) { console.error(e.message); process.exit(1); }
}
await db.from("audit_logs").insert({ action: "platform_role.grant_cli", target_type: "user", target_id: profile.id, metadata: { roles } });
console.log(`Granted ${roles.join(", ")} to ${email}`);
