"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/lib/auth/session";
import { NEW_CARD, schedule, type Grade } from "@/lib/learning/srs";

export type LState = { error?: string; ok?: string } | undefined;
const uuid = z.string().uuid();
const cardKey = z.string().regex(/^(f|p):[0-9a-f-]{36}(:[a-z_]+)?$/);

export async function reviewCard(key: string, grade: number): Promise<{ error?: string; dueAt?: string; intervalDays?: number }> {
  const user = await requireUser();
  const k = cardKey.safeParse(key);
  if (!k.success || ![0, 1, 2, 3].includes(grade)) return { error: "Invalid review" };
  const supabase = await createClient();
  const { data: prev } = await supabase.from("card_reviews").select("ease, interval_days, repetitions, lapses, reviews").eq("user_id", user.id).eq("card_key", k.data).maybeSingle();
  const state = prev ? { ease: Number(prev.ease), intervalDays: prev.interval_days, repetitions: prev.repetitions, lapses: prev.lapses } : NEW_CARD;
  const next = schedule(state, grade as Grade, new Date());
  const { error } = await supabase.from("card_reviews").upsert({
    user_id: user.id, card_key: k.data, ease: next.ease, interval_days: next.intervalDays, repetitions: next.repetitions,
    lapses: next.lapses, reviews: (prev?.reviews ?? 0) + 1, last_grade: grade, due_at: next.dueAt.toISOString(), updated_at: new Date().toISOString(),
  });
  if (error) return { error: error.message };
  return { dueAt: next.dueAt.toISOString(), intervalDays: next.intervalDays };
}

// ---------- Meta ad structure ----------
const opt = (v: FormDataEntryValue | null) => { const s = String(v ?? "").trim(); return s === "" ? null : s; };
const num = (v: FormDataEntryValue | null) => { const s = opt(v); if (s === null) return null; const n = Number(s.replace(/,/g, "")); if (!Number.isFinite(n) || n < 0) throw new Error("number"); return n; };

const adSetSchema = z.object({
  campaign_name: z.string().trim().min(1).max(200),
  ad_set_name: z.string().trim().min(1).max(200),
  objective: z.enum(["awareness", "engagement", "traffic", "leads", "sales"]),
  funnel_stage: z.enum(["tof", "mof", "bof"]),
  audience_type: z.enum(["broad", "interest", "lookalike", "rt_view_content", "rt_add_to_cart", "rt_engagers", "rt_purchasers", "customer_list"]),
  lookalike_source: z.enum(["view_content", "add_to_cart", "purchase", "engagers", "customer_list"]).nullable(),
  excludes: z.array(z.enum(["view_content", "add_to_cart", "engagers", "purchasers", "customer_list"])),
  post_id: z.string().max(100).nullable(),
  started_on: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
  status: z.enum(["active", "paused"]),
  notes: z.string().max(1000).nullable(),
});

export async function saveAdSet(businessId: string, id: string | null, _: LState, form: FormData): Promise<LState> {
  const user = await requireUser();
  const supabase = await createClient();
  const { data: biz } = await supabase.from("businesses").select("id").eq("id", uuid.parse(businessId)).maybeSingle();
  if (!biz) return { error: "Business not found" };
  const p = adSetSchema.safeParse({
    campaign_name: form.get("campaign_name"), ad_set_name: form.get("ad_set_name"), objective: form.get("objective"),
    funnel_stage: form.get("funnel_stage"), audience_type: form.get("audience_type"), lookalike_source: opt(form.get("lookalike_source")),
    excludes: form.getAll("excludes").map(String), post_id: opt(form.get("post_id")), started_on: opt(form.get("started_on")),
    status: form.get("status") ?? "active", notes: opt(form.get("notes")),
  });
  if (!p.success) return { error: "Check the campaign name, ad set name and dropdowns." };
  let nums: Record<string, number | null>;
  try {
    nums = Object.fromEntries(["lookalike_min_pct", "lookalike_max_pct", "lookalike_source_size", "audience_size", "daily_budget", "previous_daily_budget", "frequency"].map((k) => [k, num(form.get(k))]));
  } catch {
    return { error: "Numbers must be zero or more." };
  }
  if (nums.lookalike_min_pct != null && nums.lookalike_max_pct != null && nums.lookalike_min_pct >= nums.lookalike_max_pct) return { error: "Lookalike 'from %' must be lower than 'to %'." };
  if (p.data.audience_type !== "lookalike") { p.data.lookalike_source = null; nums.lookalike_min_pct = null; nums.lookalike_max_pct = null; nums.lookalike_source_size = null; }
  const row = { ...p.data, ...nums, business_id: biz.id };
  const { error } = id
    ? await supabase.from("meta_ad_sets").update(row).eq("id", uuid.parse(id))
    : await supabase.from("meta_ad_sets").insert({ ...row, created_by: user.id });
  if (error) return { error: error.message.includes("row-level") ? "You don't have permission to edit this business." : error.message };
  revalidatePath("/app/meta-audit");
  return { ok: id ? "Ad set updated" : "Ad set added. Findings above are updated." };
}

export async function deleteAdSet(form: FormData) {
  await requireUser();
  const supabase = await createClient();
  await supabase.from("meta_ad_sets").delete().eq("id", uuid.parse(form.get("id")));
  revalidatePath("/app/meta-audit");
}

export async function toggleAdSet(form: FormData) {
  await requireUser();
  const supabase = await createClient();
  await supabase.from("meta_ad_sets").update({ status: form.get("to") === "paused" ? "paused" : "active" }).eq("id", uuid.parse(form.get("id")));
  revalidatePath("/app/meta-audit");
}
