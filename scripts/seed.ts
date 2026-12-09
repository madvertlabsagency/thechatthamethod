/**
 * Local/staging seed. Idempotent. Uses the service-role key from .env.local and must
 * never run against production without intent.
 *
 *   npm run seed
 *
 * Creates:
 *  - a founder admin account (SEED_ADMIN_EMAIL / SEED_ADMIN_PASSWORD) with platform roles
 *  - an inactive-consent mentor profile and optional portraits (SEED_PORTRAITS_DIR)
 *  - three FICTIONAL demo businesses in the founder's personal workspace only
 *  - the example draft principle META-SCALE-001 (status: draft, NOT published)
 *
 * It does NOT record mentor consent: consent must be recorded by a person, with evidence,
 * in Admin > Mentor Profile & Consent.
 */
import { config } from "dotenv";
import { createHash, randomBytes } from "node:crypto";
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { join } from "node:path";
import { createClient } from "@supabase/supabase-js";

config({ path: ".env.local" });
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) throw new Error("NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required (.env.local)");
if (!/127\.0\.0\.1|localhost/.test(url) && process.env.SEED_ALLOW_REMOTE !== "true") {
  throw new Error(`Refusing to seed non-local Supabase (${url}). Set SEED_ALLOW_REMOTE=true to override.`);
}
const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

const ADMIN_EMAIL = (process.env.SEED_ADMIN_EMAIL ?? "founder@chhatta.local").toLowerCase();
const ADMIN_ROLES = ["platform_owner", "mentor_reviewer", "knowledge_editor"] as const;

async function must<T>(p: PromiseLike<{ data: T; error: { message: string } | null }>, what: string): Promise<T> {
  const { data, error } = await p;
  if (error) throw new Error(`${what}: ${error.message}`);
  return data;
}

async function ensureAdmin() {
  const { data: list } = await db.auth.admin.listUsers({ perPage: 1000 });
  let user = list?.users.find((u) => u.email?.toLowerCase() === ADMIN_EMAIL);
  let password: string | undefined;
  if (!user) {
    password = process.env.SEED_ADMIN_PASSWORD ?? randomBytes(12).toString("base64url");
    const { data, error } = await db.auth.admin.createUser({ email: ADMIN_EMAIL, password, email_confirm: true, user_metadata: { full_name: "Founder (local)" } });
    if (error) throw error;
    user = data.user;
  }
  for (const role of ADMIN_ROLES) await must(db.from("platform_roles").upsert({ user_id: user.id, role }), `grant ${role}`);
  const profile = await must(db.from("profiles").select("active_organization_id").eq("id", user.id).single(), "profile");
  return { id: user.id, orgId: profile!.active_organization_id as string, password };
}

const STATE_FILES: Record<string, string> = {
  welcome: "-1.png", serious: "-2.png", teaching: "-3.png", warning: "-4.png", appreciation: "-5.png", business_partner: "-6.png",
};

async function ensureMentor(adminId: string) {
  const found = await must(db.from("mentor_profiles").select("id").eq("is_active", true).limit(1).maybeSingle(), "mentor profile");
  const profile = (found ?? (await must(db.from("mentor_profiles").insert({ display_name: "Hassan Chhatta", public_title: "eCommerce mentor" }).select("id").single(), "create mentor")))!;
  const dir = process.env.SEED_PORTRAITS_DIR;
  if (!dir || !existsSync(dir)) return { profileId: profile.id, portraits: 0 };
  const files = readdirSync(dir).filter((f) => f.endsWith(".png"));
  let n = 0;
  for (const [state, suffix] of Object.entries(STATE_FILES)) {
    const file = files.find((f) => f.includes("07_01") && f.endsWith(suffix)) ?? files.find((f) => f.startsWith(`${state}.`));
    if (!file) continue;
    const bytes = readFileSync(join(dir, file));
    const sha = createHash("sha256").update(bytes).digest("hex");
    const existing = await must(db.from("mentor_assets").select("id").eq("sha256", sha).eq("state", state).eq("is_active", true).maybeSingle(), "asset lookup");
    if (existing) { n++; continue; }
    const path = `${profile.id}/${state}-${sha.slice(0, 12)}.png`;
    const up = await db.storage.from("mentor-assets").upload(path, bytes, { contentType: "image/png", upsert: true });
    if (up.error) throw up.error;
    await db.from("mentor_assets").update({ is_active: false }).eq("mentor_profile_id", profile.id).eq("state", state).eq("is_active", true);
    await must(db.from("mentor_assets").insert({
      mentor_profile_id: profile.id, state, storage_path: path, mime_type: "image/png",
      width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20), sha256: sha, uploaded_by: adminId,
    }), `asset ${state}`);
    n++;
  }
  return { profileId: profile.id, portraits: n };
}

const m = (usd: number) => Math.round(usd * 100);
const DEMO = [
  {
    brand_name: "Earthly Elementals", industry: "Health and wellness", product_category: "Herbal supplements and wellness kits", country: "Pakistan",
    target_markets: ["United States", "United Kingdom"], business_model: "D2C online store", business_stage: "launched",
    products_summary: "Herbal tea blends and wellness bundles", target_audience: "Women 28–45 interested in natural wellness",
    objectives: "Reach consistent profitable monthly sales before scaling ads", currency: "USD",
    monthly_revenue_target_minor: m(15000), monthly_marketing_budget_minor: m(3000), average_order_value_minor: m(42),
    avg_product_cost_minor: m(11), avg_shipping_cost_minor: m(7), payment_processing_pct: 3.0, return_rate_pct: 4,
    current_problems: "ROAS below break-even on cold audiences; refund rate rising", competitors: [], marketing_channels: ["Meta ads", "Instagram organic"],
    products: [{ name: "Calm Evening Tea Blend", price: 38, cost: 9 }, { name: "Daily Wellness Bundle", price: 64, cost: 18 }],
    goals: [{ title: "Reach break-even ROAS on cold traffic", metric: "ROAS", target_value: 2.6 }],
  },
  {
    brand_name: "SewLoomCraft", industry: "Crafts and hobbies", product_category: "Digital sewing patterns (PDF downloads)", country: "Pakistan",
    target_markets: ["United States", "Canada", "Australia"], business_model: "Digital products", business_stage: "growing",
    products_summary: "Printable and projector sewing patterns with video guides", target_audience: "Home sewists, beginner to intermediate",
    objectives: "Grow email list and repeat purchases", currency: "USD",
    monthly_revenue_target_minor: m(6000), monthly_marketing_budget_minor: m(800), average_order_value_minor: m(14),
    avg_product_cost_minor: m(0), avg_shipping_cost_minor: m(0), payment_processing_pct: 4.4, return_rate_pct: 1,
    current_problems: "Low average order value; most buyers purchase once", competitors: [], marketing_channels: ["Pinterest", "Etsy", "Email"],
    products: [{ name: "Wrap Dress Pattern", price: 12, cost: 0 }, { name: "Beginner Pattern Bundle", price: 29, cost: 0 }],
    goals: [{ title: "Increase average order value", metric: "AOV (USD)", target_value: 20 }],
  },
  {
    brand_name: "Markhor Patches", industry: "Custom merchandise", product_category: "Custom embroidered and PVC patches", country: "Pakistan",
    target_markets: ["United States"], business_model: "Made-to-order B2B and B2C", business_stage: "scaling",
    products_summary: "Custom patches for brands, clubs and events", target_audience: "US small businesses, teams and event organisers",
    objectives: "Scale paid search profitably while protecting turnaround times", currency: "USD",
    monthly_revenue_target_minor: m(40000), monthly_marketing_budget_minor: m(6000), average_order_value_minor: m(210),
    avg_product_cost_minor: m(62), avg_shipping_cost_minor: m(18), payment_processing_pct: 2.9, return_rate_pct: 2,
    current_problems: "Production capacity limits during peak season", competitors: [], marketing_channels: ["Google Ads", "Referrals"],
    products: [{ name: "Embroidered Patches (100 pcs)", price: 189, cost: 55 }, { name: "PVC Patches (100 pcs)", price: 249, cost: 78 }],
    goals: [{ title: "Keep turnaround under 10 days at higher volume", metric: "Days", target_value: 10 }],
  },
];

async function ensureDemoBusinesses(adminId: string, orgId: string) {
  let created = 0;
  for (const { products, goals, ...b } of DEMO) {
    const existing = await must(db.from("businesses").select("id").eq("organization_id", orgId).eq("brand_name", b.brand_name).maybeSingle(), "lookup business");
    if (existing) continue;
    const biz = (await must(db.from("businesses").insert({ ...b, organization_id: orgId, is_demo: true, created_by: adminId }).select("id").single(), `business ${b.brand_name}`))!;
    await must(db.from("business_members").upsert({ business_id: biz.id, user_id: adminId, role: "owner" }), "business member");
    await must(db.from("products").insert(products.map((p) => ({ business_id: biz.id, name: p.name, currency: "USD", price_minor: m(p.price), unit_cost_minor: m(p.cost) }))), "products");
    await must(db.from("business_goals").insert(goals.map((g) => ({ ...g, business_id: biz.id }))), "goals");
    created++;
  }
  return created;
}

async function ensureExamplePrinciple(adminId: string) {
  const existing = await must(db.from("principles").select("id, status").eq("code", "META-SCALE-001").maybeSingle(), "principle lookup");
  if (existing) return existing.status;
  await must(db.from("principles").insert({
    code: "META-SCALE-001", title: "Audience Capacity Before Scaling", category: "Meta advertising", subcategory: "Scaling",
    kind: "conditional_rule", status: "draft", visibility: "members",
    source_description: "Founder-provided recollection of an advanced eCommerce lecture. Requires mentor approval.",
    simplified_explanation: "When launching or scaling a campaign, consider whether the intended audience has sufficient capacity for future growth. An overly restrictive audience may create scaling limitations and require restructuring.",
    applies_when: ["Launching or scaling a campaign"],
    may_not_apply_when: ["A large audience alone is not proof that scaling is safe"],
    ai_diagnostic_extensions: [
      "What is your potential audience size?", "What is your current audience reach?", "What is your frequency?",
      "What is your customer acquisition cost?", "Are acquisition costs deteriorating?", "Do you have enough creative variation?",
      "Can inventory and fulfillment support the increased demand?",
    ],
    relevant_metrics: ["Audience size", "Reach", "Frequency", "CAC"],
    created_by: adminId, updated_by: adminId,
  }), "insert principle");
  return "draft (created)";
}

async function main() {
  const admin = await ensureAdmin();
  const mentor = await ensureMentor(admin.id);
  const businesses = await ensureDemoBusinesses(admin.id, admin.orgId);
  const principle = await ensureExamplePrinciple(admin.id);
  console.log(JSON.stringify({
    admin: { email: ADMIN_EMAIL, roles: ADMIN_ROLES, password: admin.password ?? "(unchanged: existing account)" },
    mentorProfile: mentor.profileId, portraitsActive: mentor.portraits, mentorConsent: "not recorded (record it in Admin > Mentor Profile & Consent)",
    demoBusinessesCreated: businesses, examplePrinciple: `META-SCALE-001: ${principle}`,
  }, null, 2));
}

main().catch((e) => { console.error(e); process.exit(1); });
