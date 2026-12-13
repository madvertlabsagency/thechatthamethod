"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { requireUser } from "@/lib/auth/session";
import { toMinor } from "@/lib/business/money";
import { getTool } from "@/lib/business/tools";
import { mapMetricsCsv, mapOrdersCsv } from "@/lib/intel/csv";
import { generateBriefing, runMonitoring } from "@/lib/intel/engine";
import { userTimeZone } from "@/lib/intel/selection";
import { log } from "@/lib/log";

export type IState = { error?: string; ok?: string } | undefined;
const uuid = z.string().uuid();

/** RLS-checked: returns the business if the user can see it. Writes are additionally checked by RLS. */
async function business(id: string) {
  const supabase = await createClient();
  const { data } = await supabase.from("businesses").select("id, currency, organization_id").eq("id", uuid.parse(id)).maybeSingle();
  if (!data) throw new Error("Business not found or not accessible");
  return { supabase, biz: data as { id: string; currency: string; organization_id: string } };
}

async function monitor(businessId: string, userId: string) {
  try {
    const supabase = await createClient();
    await runMonitoring(businessId, { timeZone: await userTimeZone(supabase, userId) });
  } catch (e) {
    log("error", "monitoring.run_failed", { businessId, error: (e as Error).message });
  }
}

// ---------- Metrics ----------
const MONEY = ["revenue", "ad_spend", "refunds", "cogs", "shipping_cost"] as const;
const INTS = ["orders", "units", "refund_count", "sessions", "new_customers"] as const;

export async function saveMetrics(businessId: string, _: IState, form: FormData): Promise<IState> {
  const user = await requireUser();
  const { supabase, biz } = await business(businessId);
  const day = String(form.get("day") ?? "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return { error: "Choose a date" };
  const row: Record<string, unknown> = { business_id: biz.id, day, source: "manual", currency: biz.currency, created_by: user.id, notes: String(form.get("notes") ?? "").slice(0, 500) || null };
  try {
    for (const k of MONEY) { const v = String(form.get(k) ?? "").trim(); const m = v === "" ? null : toMinor(v, biz.currency); if (m !== null && m < 0) throw new Error(k); row[`${k}_minor`] = m; }
    for (const k of INTS) { const v = String(form.get(k) ?? "").trim(); const n = v === "" ? null : Number(v); if (n !== null && (!Number.isInteger(n) || n < 0)) throw new Error(k); row[k] = n; }
  } catch (e) {
    return { error: `Invalid value for ${(e as Error).message.replace(/_/g, " ")}` };
  }
  const { error } = await supabase.from("business_metrics_daily").upsert(row, { onConflict: "business_id,day,source" });
  if (error) return { error: error.message.includes("row-level") ? "You don't have permission to edit this business." : error.message };
  await monitor(biz.id, user.id);
  revalidatePath("/app", "layout");
  return { ok: `Saved ${day}. Monitoring checks re-ran.` };
}

export async function deleteMetric(id: string) {
  await requireUser();
  const supabase = await createClient();
  await supabase.from("business_metrics_daily").delete().eq("id", uuid.parse(id));
  revalidatePath("/app/analytics");
}

// ---------- CSV import ----------
export async function importCsv(businessId: string, kind: "metrics" | "orders", _: IState, form: FormData): Promise<IState> {
  const user = await requireUser();
  const { supabase, biz } = await business(businessId);
  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) return { error: "Choose a CSV file" };
  if (file.size > 5 * 1024 * 1024) return { error: "CSV files are limited to 5 MB" };
  if (!/\.csv$/i.test(file.name) && file.type !== "text/csv") return { error: "Only .csv files are accepted" };
  const text = await file.text();
  const svc = createServiceClient();
  let ok = 0, total = 0;
  let errors: { row: number; message: string }[] = [];

  if (kind === "metrics") {
    const r = mapMetricsCsv(text, biz.currency);
    errors = r.errors; total = r.records.length + r.errors.length;
    if (r.records.length) {
      const { error } = await supabase.from("business_metrics_daily").upsert(r.records.map((x) => ({ ...x, business_id: biz.id, source: "csv", created_by: user.id })), { onConflict: "business_id,day,source" });
      if (error) return { error: error.message.includes("row-level") ? "You don't have permission to edit this business." : error.message };
      ok = r.records.length;
    }
  } else {
    const r = mapOrdersCsv(text, biz.currency);
    errors = r.errors; total = r.orders.length + r.errors.length;
    const { data: products } = await supabase.from("products").select("id, sku").eq("business_id", biz.id).not("sku", "is", null);
    const bySku = new Map((products ?? []).map((p) => [String(p.sku).toLowerCase(), p.id as string]));
    for (let i = 0; i < r.orders.length; i += 200) {
      const chunk = r.orders.slice(i, i + 200);
      const { data: saved, error } = await supabase.from("orders").upsert(chunk.map(({ lines: _lines, ...o }) => ({ ...o, business_id: biz.id, source: "csv" })), { onConflict: "business_id,source,external_id" }).select("id, external_id");
      if (error) return { error: error.message.includes("row-level") ? "You don't have permission to edit this business." : error.message };
      const idOf = new Map((saved ?? []).map((s) => [s.external_id, s.id as string]));
      const ids = [...idOf.values()];
      if (ids.length) await supabase.from("order_lines").delete().in("order_id", ids);
      const lines = chunk.flatMap((o) => o.lines.map((l) => ({ ...l, order_id: idOf.get(o.external_id)!, business_id: biz.id, product_id: l.sku ? bySku.get(l.sku.toLowerCase()) ?? null : null })));
      if (lines.length) await supabase.from("order_lines").insert(lines);
      ok += chunk.length;
    }
  }
  await svc.from("data_imports").insert({ business_id: biz.id, kind, filename: file.name.slice(0, 200), rows_total: total, rows_ok: ok, rows_failed: errors.length, errors: errors.slice(0, 100), created_by: user.id });
  if (ok) await monitor(biz.id, user.id);
  revalidatePath("/app", "layout");
  const head = `Imported ${ok} ${kind === "orders" ? "orders" : "days"}.`;
  return errors.length ? { error: `${head} ${errors.length} rows skipped: ${errors.slice(0, 3).map((e) => `row ${e.row}: ${e.message}`).join("; ")}${errors.length > 3 ? "…" : ""}` } : { ok: head };
}

// ---------- Products / inventory ----------
export async function updateInventory(productId: string, _: IState, form: FormData): Promise<IState> {
  const user = await requireUser();
  const supabase = await createClient();
  const qty = String(form.get("inventory_quantity") ?? "").trim();
  const th = String(form.get("low_stock_threshold") ?? "").trim();
  const n = (v: string) => (v === "" ? null : Number(v));
  if ([qty, th].some((v) => v !== "" && (!Number.isInteger(Number(v)) || Number(v) < 0))) return { error: "Use whole numbers ≥ 0" };
  const { data, error } = await supabase.from("products").update({ inventory_quantity: n(qty), low_stock_threshold: n(th), updated_at: new Date().toISOString() }).eq("id", uuid.parse(productId)).select("business_id").single();
  if (error) return { error: "Could not update this product" };
  await monitor(data.business_id, user.id);
  revalidatePath("/app/orders");
  return { ok: "Saved" };
}

// ---------- Monitoring and insights ----------
export async function runChecksNow(businessId: string): Promise<IState> {
  const user = await requireUser();
  const { biz } = await business(businessId);
  const supabase = await createClient();
  const r = await runMonitoring(biz.id, { timeZone: await userTimeZone(supabase, user.id) });
  revalidatePath("/app", "layout");
  return r.skipped ? { error: r.skipped } : { ok: `Checks ran: ${r.created} new, ${r.refreshed} still current.` };
}

export async function triageInsight(form: FormData) {
  await requireUser();
  const supabase = await createClient();
  const id = uuid.parse(form.get("id"));
  const action = z.enum(["dismiss", "snooze", "resolve", "reopen", "helpful", "not_helpful", "wrong"]).parse(form.get("action"));
  const patch =
    action === "dismiss" ? { status: "dismissed" } : action === "resolve" ? { status: "resolved" } : action === "reopen" ? { status: "open", snoozed_until: null }
    : action === "snooze" ? { status: "snoozed", snoozed_until: new Date(Date.now() + 7 * 86_400_000).toISOString() } : { feedback: action };
  await supabase.from("insights").update(patch).eq("id", id);
  revalidatePath("/app", "layout");
}

export async function insightToTask(form: FormData) {
  const user = await requireUser();
  const supabase = await createClient();
  const { data: i } = await supabase.from("insights").select("id, business_id, title, recommended_action").eq("id", uuid.parse(form.get("id"))).single();
  if (!i) return;
  await supabase.from("action_items").insert({ business_id: i.business_id, title: (i.recommended_action ?? i.title).slice(0, 300), detail: i.title, source_type: "insight", source_id: i.id, created_by: user.id });
  revalidatePath("/app", "layout");
}

export async function insightToExperiment(form: FormData) {
  const user = await requireUser();
  const supabase = await createClient();
  const { data: i } = await supabase.from("insights").select("id, business_id, title, suggested_experiment, success_metrics").eq("id", uuid.parse(form.get("id"))).single();
  if (!i) return;
  const { data } = await supabase.from("experiments").insert({ business_id: i.business_id, title: i.title.slice(0, 200), hypothesis: i.suggested_experiment ?? "", metric: (i.success_metrics as string[])[0] ?? null, source_type: "insight", source_id: i.id, created_by: user.id }).select("id").single();
  redirect(`/app/experiments?business=${i.business_id}${data ? `#${data.id}` : ""}`);
}

// ---------- Action Center ----------
export async function createTask(businessId: string, _: IState, form: FormData): Promise<IState> {
  const user = await requireUser();
  const { supabase, biz } = await business(businessId);
  const title = String(form.get("title") ?? "").trim();
  const due = String(form.get("due_date") ?? "");
  if (title.length < 2) return { error: "Add a title" };
  const { error } = await supabase.from("action_items").insert({ business_id: biz.id, title: title.slice(0, 300), due_date: /^\d{4}-\d{2}-\d{2}$/.test(due) ? due : null, source_type: "manual", created_by: user.id });
  if (error) return { error: "Could not add the task" };
  revalidatePath("/app/actions");
  return { ok: "Task added" };
}

export async function setTaskStatus(form: FormData) {
  await requireUser();
  const supabase = await createClient();
  const status = z.enum(["open", "done", "dropped"]).parse(form.get("status"));
  await supabase.from("action_items").update({ status, completed_at: status === "done" ? new Date().toISOString() : null }).eq("id", uuid.parse(form.get("id")));
  revalidatePath("/app", "layout");
}

// ---------- Experiments ----------
const expSchema = z.object({
  title: z.string().trim().min(3).max(200), hypothesis: z.string().trim().max(2000).default(""), metric: z.string().trim().max(200).optional(),
  baseline: z.string().trim().max(200).optional(), target: z.string().trim().max(200).optional(),
  start_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().or(z.literal("")), end_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().or(z.literal("")),
});

export async function createExperiment(businessId: string, _: IState, form: FormData): Promise<IState> {
  const user = await requireUser();
  const { supabase, biz } = await business(businessId);
  const p = expSchema.safeParse(Object.fromEntries(form.entries()));
  if (!p.success) return { error: "Title (3+ characters) is required; dates must be valid" };
  const { start_date, end_date, ...rest } = p.data;
  const { error } = await supabase.from("experiments").insert({ ...rest, start_date: start_date || null, end_date: end_date || null, business_id: biz.id, source_type: "manual", created_by: user.id });
  if (error) return { error: "Could not save the experiment" };
  revalidatePath("/app/experiments");
  return { ok: "Experiment planned" };
}

export async function updateExperiment(id: string, _: IState, form: FormData): Promise<IState> {
  await requireUser();
  const supabase = await createClient();
  const status = z.enum(["planned", "running", "completed", "abandoned"]).parse(form.get("status"));
  const outcome = String(form.get("outcome") ?? "");
  if (status === "completed" && !["win", "loss", "inconclusive"].includes(outcome)) return { error: "Choose an outcome to complete the experiment" };
  const patch: Record<string, unknown> = {
    status, outcome: ["win", "loss", "inconclusive"].includes(outcome) ? outcome : null,
    result_notes: String(form.get("result_notes") ?? "").slice(0, 4000) || null, learnings: String(form.get("learnings") ?? "").slice(0, 4000) || null,
  };
  if (status === "running") {
    const { data: cur } = await supabase.from("experiments").select("start_date").eq("id", uuid.parse(id)).single();
    if (!cur?.start_date) patch.start_date = new Date().toISOString().slice(0, 10);
  }
  const { error } = await supabase.from("experiments").update(patch).eq("id", uuid.parse(id));
  if (error) return { error: "Could not update" };
  revalidatePath("/app/experiments");
  return { ok: "Updated" };
}

// ---------- Briefing ----------
export async function generateBriefingNow(businessId: string): Promise<IState> {
  const user = await requireUser();
  const { biz } = await business(businessId);
  const supabase = await createClient();
  const tz = await userTimeZone(supabase, user.id);
  await runMonitoring(biz.id, { timeZone: tz });
  await generateBriefing(biz.id, tz);
  revalidatePath("/app", "layout");
  return { ok: "Briefing updated" };
}

// ---------- Calculators ----------
export async function saveCalculation(businessId: string, tool: string, title: string, currency: string, inputs: Record<string, number>): Promise<IState> {
  const user = await requireUser();
  const { supabase, biz } = await business(businessId);
  const def = getTool(tool);
  if (!def) return { error: "Unknown tool" };
  if (!/^[A-Z]{3}$/.test(currency)) return { error: "Invalid currency" };
  const clean: Record<string, number> = {};
  for (const f of def.fields) {
    const v = Number(inputs[f.key]);
    if (!Number.isFinite(v)) { if (f.optional) continue; return { error: `${f.label} is required` }; }
    clean[f.key] = v;
  }
  let outputs;
  try { outputs = def.run(clean); } catch (e) { return { error: (e as Error).message }; }
  const { error } = await supabase.from("saved_calculations").insert({ business_id: biz.id, tool, title: (title.trim() || def.title).slice(0, 200), currency, inputs: clean, outputs, created_by: user.id });
  if (error) return { error: "Could not save" };
  revalidatePath(`/app/simulators/${tool}`);
  return { ok: "Scenario saved to the business" };
}

export async function deleteCalculation(form: FormData) {
  await requireUser();
  const supabase = await createClient();
  await supabase.from("saved_calculations").delete().eq("id", uuid.parse(form.get("id")));
  revalidatePath("/app/simulators", "layout");
}

// ---------- Notifications & preferences ----------
export async function markNotificationsRead() {
  const user = await requireUser();
  const supabase = await createClient();
  await supabase.from("notifications").update({ read_at: new Date().toISOString() }).eq("user_id", user.id).is("read_at", null);
  revalidatePath("/app", "layout");
}

export async function savePreferences(_: IState, form: FormData): Promise<IState> {
  const user = await requireUser();
  const tz = String(form.get("timezone") ?? "");
  try { new Intl.DateTimeFormat("en", { timeZone: tz }); } catch { return { error: "Unknown time zone" }; }
  const hour = Number(form.get("briefing_hour"));
  if (!Number.isInteger(hour) || hour < 0 || hour > 23) return { error: "Choose an hour" };
  const supabase = await createClient();
  const { error } = await supabase.from("user_preferences").upsert({ user_id: user.id, timezone: tz, briefing_hour: hour, briefing_email: form.get("briefing_email") === "on", updated_at: new Date().toISOString() });
  if (error) return { error: "Could not save" };
  revalidatePath("/app", "layout");
  return { ok: "Saved" };
}

// ---------- Monitoring rule settings ----------
export async function saveRule(businessId: string, ruleKey: string, _: IState, form: FormData): Promise<IState> {
  const user = await requireUser();
  const { RULES } = await import("@/lib/intel/rules");
  if (!(ruleKey in RULES)) return { error: "Unknown rule" };
  const { supabase, biz } = await business(businessId);
  const defaults = RULES[ruleKey as keyof typeof RULES].params as Record<string, number>;
  const params: Record<string, number> = {};
  for (const k of Object.keys(defaults)) {
    const raw = String(form.get(k) ?? "").trim();
    if (raw === "") continue;
    const n = Number(raw);
    if (!Number.isFinite(n) || n < 0) return { error: `Invalid value for ${k}` };
    params[k] = k === "limitMinor" ? (toMinor(raw, biz.currency) ?? 0) : n;
  }
  const cooldown = Number(form.get("cooldown_hours") ?? 24);
  const { error } = await supabase.from("monitoring_rules").upsert({
    business_id: biz.id, rule_key: ruleKey, enabled: form.get("enabled") === "on", params,
    cooldown_hours: Number.isInteger(cooldown) && cooldown >= 1 && cooldown <= 720 ? cooldown : 24, updated_at: new Date().toISOString(),
  }, { onConflict: "business_id,rule_key" });
  if (error) return { error: error.message.includes("row-level") ? "You don't have permission to edit this business." : error.message };
  await monitor(biz.id, user.id);
  revalidatePath("/app/war-room");
  return { ok: "Saved. Checks re-ran." };
}
