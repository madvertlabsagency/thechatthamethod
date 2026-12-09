"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requireRole, EDITORS } from "@/lib/auth/session";
import { audit } from "@/lib/audit";

export type AState = { error?: string; ok?: string } | undefined;
const uuid = z.string().uuid();

export async function createModule(_: AState, form: FormData): Promise<AState> {
  const user = await requireRole(EDITORS);
  const p = z.object({ category_id: uuid, title: z.string().trim().min(3).max(200), summary: z.string().trim().max(2000).optional() }).safeParse(Object.fromEntries(form.entries()));
  if (!p.success) return { error: "Category and a title (3+ characters) are required" };
  const supabase = await createClient();
  const { count } = await supabase.from("academy_modules").select("id", { count: "exact", head: true }).eq("category_id", p.data.category_id);
  const { data, error } = await supabase.from("academy_modules").insert({ ...p.data, position: count ?? 0, created_by: user.id }).select("id").single();
  if (error || !data) return { error: error?.message ?? "Failed" };
  redirect(`/admin/academy/${data.id}`);
}

export async function updateModule(id: string, _: AState, form: FormData): Promise<AState> {
  await requireRole(EDITORS);
  const p = z.object({ title: z.string().trim().min(3).max(200), summary: z.string().trim().max(2000).optional(), category_id: uuid }).safeParse(Object.fromEntries(form.entries()));
  if (!p.success) return { error: "Invalid input" };
  const supabase = await createClient();
  const { error } = await supabase.from("academy_modules").update({ ...p.data, updated_at: new Date().toISOString() }).eq("id", id);
  if (error) return { error: error.message };
  revalidatePath(`/admin/academy/${id}`);
  return { ok: "Saved" };
}

export async function setPublished(form: FormData) {
  const user = await requireRole(EDITORS);
  const p = z.object({ table: z.enum(["academy_modules", "academy_lessons", "quizzes"]), id: uuid, value: z.enum(["true", "false"]), back: z.string().startsWith("/admin/academy") }).parse(Object.fromEntries(form.entries()));
  const supabase = await createClient();
  if (p.table === "quizzes" && p.value === "true") {
    const { count } = await supabase.from("quiz_questions").select("id", { count: "exact", head: true }).eq("quiz_id", p.id);
    if (!count) redirect(`${p.back}?error=empty_quiz`);
  }
  await supabase.from(p.table).update({ is_published: p.value === "true" }).eq("id", p.id);
  await audit({ actorId: user.id, action: `academy.${p.value === "true" ? "published" : "unpublished"}`, targetType: p.table, targetId: p.id });
  revalidatePath(p.back);
  revalidatePath("/app/academy", "layout");
}

/** Swap position with the neighbour above/below. */
export async function move(form: FormData) {
  await requireRole(EDITORS);
  const p = z.object({ table: z.enum(["academy_modules", "academy_lessons"]), id: uuid, dir: z.enum(["up", "down"]), back: z.string().startsWith("/admin/academy") }).parse(Object.fromEntries(form.entries()));
  const supabase = await createClient();
  const parentCol = p.table === "academy_modules" ? "category_id" : "module_id";
  const { data: me } = await supabase.from(p.table).select(`id, position, ${parentCol}`).eq("id", p.id).single();
  if (!me) return;
  const rec = me as unknown as Record<string, string | number>;
  const { data: siblings } = await supabase.from(p.table).select("id, position").eq(parentCol, rec[parentCol] as string).order("position").order("created_at");
  const list = (siblings ?? []).map((s) => s.id);
  const i = list.indexOf(p.id);
  const j = p.dir === "up" ? i - 1 : i + 1;
  if (i < 0 || j < 0 || j >= list.length) return;
  [list[i], list[j]] = [list[j], list[i]];
  await Promise.all(list.map((sid, idx) => supabase.from(p.table).update({ position: idx }).eq("id", sid)));
  revalidatePath(p.back);
}

const lessonSchema = z.object({
  title: z.string().trim().min(3).max(200),
  body: z.string().max(20000).default(""),
  principle_codes: z.string().max(2000).default(""),
  assignment: z.string().trim().max(4000).optional(),
  est_minutes: z.coerce.number().int().min(1).max(240).optional().or(z.literal("").transform(() => undefined)),
});
async function codesToIds(codes: string) {
  const list = codes.split(/[\s,]+/).map((c) => c.trim().toUpperCase()).filter(Boolean);
  if (!list.length) return { ids: [] as string[], missing: [] as string[] };
  const supabase = await createClient();
  const { data } = await supabase.from("principles").select("id, code").in("code", list);
  const found = new Set((data ?? []).map((d) => d.code));
  return { ids: (data ?? []).map((d) => d.id), missing: list.filter((c) => !found.has(c)) };
}

export async function saveLesson(moduleId: string, lessonId: string | null, _: AState, form: FormData): Promise<AState> {
  await requireRole(EDITORS);
  const p = lessonSchema.safeParse(Object.fromEntries(form.entries()));
  if (!p.success) return { error: p.error.issues[0].message };
  const { ids, missing } = await codesToIds(p.data.principle_codes);
  if (missing.length) return { error: `Unknown principle codes: ${missing.join(", ")}` };
  const supabase = await createClient();
  const row = { title: p.data.title, body: p.data.body, principle_ids: ids, assignment: p.data.assignment || null, est_minutes: p.data.est_minutes ?? null, updated_at: new Date().toISOString() };
  if (lessonId) {
    const { error } = await supabase.from("academy_lessons").update(row).eq("id", lessonId);
    if (error) return { error: error.message };
  } else {
    const { count } = await supabase.from("academy_lessons").select("id", { count: "exact", head: true }).eq("module_id", moduleId);
    const { error } = await supabase.from("academy_lessons").insert({ ...row, module_id: moduleId, position: count ?? 0 });
    if (error) return { error: error.message };
  }
  revalidatePath(`/admin/academy/${moduleId}`);
  return { ok: lessonId ? "Lesson saved" : "Lesson added (unpublished)" };
}

export async function deleteRow(form: FormData) {
  await requireRole(EDITORS);
  const p = z.object({ table: z.enum(["academy_lessons", "quiz_questions", "academy_modules", "quizzes"]), id: uuid, back: z.string().startsWith("/admin/academy") }).parse(Object.fromEntries(form.entries()));
  const supabase = await createClient();
  await supabase.from(p.table).delete().eq("id", p.id);
  revalidatePath(p.back);
  if (p.table === "academy_modules") redirect("/admin/academy");
}

export async function createQuiz(moduleId: string, _: AState, form: FormData): Promise<AState> {
  const user = await requireRole(EDITORS);
  const title = z.string().trim().min(3).max(200).safeParse(form.get("title"));
  const pass = z.coerce.number().int().min(1).max(100).safeParse(form.get("pass_pct") || 70);
  if (!title.success || !pass.success) return { error: "Title required; pass mark 1–100" };
  const supabase = await createClient();
  const { data, error } = await supabase.from("quizzes").insert({ module_id: moduleId, title: title.data, pass_pct: pass.data, created_by: user.id }).select("id").single();
  if (error || !data) return { error: error?.message ?? "Failed" };
  redirect(`/admin/academy/quiz/${data.id}`);
}

export async function addQuestion(quizId: string, _: AState, form: FormData): Promise<AState> {
  await requireRole(EDITORS);
  const options = [1, 2, 3, 4, 5, 6].map((n) => String(form.get(`option_${n}`) ?? "").trim()).filter(Boolean);
  const p = z.object({ prompt: z.string().trim().min(5).max(1000), correct: z.coerce.number().int().min(1).max(6), explanation: z.string().trim().max(2000).default(""), principle_code: z.string().trim().max(60).optional() })
    .safeParse(Object.fromEntries(form.entries()));
  if (!p.success) return { error: "Question text (5+ characters) and the correct option are required" };
  if (options.length < 2) return { error: "Give at least two options" };
  if (p.data.correct > options.length) return { error: "The correct option must be one of the filled options" };
  let principleId: string | null = null;
  if (p.data.principle_code) {
    const { ids, missing } = await codesToIds(p.data.principle_code);
    if (missing.length) return { error: `Unknown principle code ${missing[0]}` };
    principleId = ids[0] ?? null;
  }
  const supabase = await createClient();
  const { count } = await supabase.from("quiz_questions").select("id", { count: "exact", head: true }).eq("quiz_id", quizId);
  // No .select(): learners' column grants hide answers, and staff don't need the row back.
  const { error } = await supabase.from("quiz_questions").insert({ quiz_id: quizId, prompt: p.data.prompt, options, correct_index: p.data.correct - 1, explanation: p.data.explanation, principle_id: principleId, position: count ?? 0 });
  if (error) return { error: error.message };
  revalidatePath(`/admin/academy/quiz/${quizId}`);
  return { ok: "Question added" };
}
