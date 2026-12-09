"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { EDITORS, requireRole } from "@/lib/auth/session";
import { principleFormSchema } from "@/lib/knowledge/principle-schema";
import { codePrefix, nextCode } from "@/lib/knowledge/codes";
import { audit } from "@/lib/audit";

export type PState = { error?: string; ok?: string } | undefined;

function parse(form: FormData) {
  return principleFormSchema.safeParse(Object.fromEntries([...form.entries()].filter(([, v]) => typeof v === "string")));
}

export async function createPrinciple(_: PState, form: FormData): Promise<PState> {
  const user = await requireRole(EDITORS);
  const parsed = parse(form);
  if (!parsed.success) return { error: `${parsed.error.issues[0].path.join(".")}: ${parsed.error.issues[0].message}` };
  const supabase = await createClient();
  let code = String(form.get("code") ?? "").trim().toUpperCase();
  if (!code) {
    const prefix = codePrefix(parsed.data.category, parsed.data.subcategory);
    const { data } = await supabase.from("principles").select("code").like("code", `${prefix}-%`);
    code = nextCode(prefix, (data ?? []).map((d) => d.code));
  }
  const { data, error } = await supabase.from("principles").insert({ ...parsed.data, code, status: "draft", created_by: user.id, updated_by: user.id }).select("id").single();
  if (error) return { error: error.code === "23505" ? "Yeh code pehle se maujood hai" : error.message };
  await audit({ actorId: user.id, action: "principle.created", targetType: "principle", targetId: data.id, metadata: { code } });
  redirect(`/admin/principles/${data.id}`);
}

export async function updatePrinciple(id: string, _: PState, form: FormData): Promise<PState> {
  const user = await requireRole(EDITORS);
  const parsed = parse(form);
  if (!parsed.success) return { error: `${parsed.error.issues[0].path.join(".")}: ${parsed.error.issues[0].message}` };
  const supabase = await createClient();
  const { error } = await supabase.from("principles").update({ ...parsed.data, updated_by: user.id }).eq("id", z.string().uuid().parse(id));
  if (error) return { error: error.message };
  await audit({ actorId: user.id, action: "principle.edited", targetType: "principle", targetId: id });
  revalidatePath(`/admin/principles/${id}`);
  return { ok: "Saved. Editing approved or published content re-opens editorial review." };
}

export async function addRelationship(id: string, _: PState, form: FormData): Promise<PState> {
  const user = await requireRole(EDITORS);
  const code = String(form.get("code") ?? "").trim().toUpperCase();
  const relation = z.enum(["related", "contradicts", "supersedes", "prerequisite", "extends"]).parse(form.get("relation"));
  const supabase = await createClient();
  const { data: other } = await supabase.from("principles").select("id").eq("code", code).maybeSingle();
  if (!other) return { error: "Principle code not found" };
  const { error } = await supabase.from("principle_relationships").insert({ from_principle_id: id, to_principle_id: other.id, relation });
  if (error) return { error: error.code === "23505" ? "Relationship already exists" : error.message };
  await audit({ actorId: user.id, action: "principle.relationship_added", targetType: "principle", targetId: id, metadata: { to: code, relation } });
  revalidatePath(`/admin/principles/${id}`);
  return { ok: "Relationship added" };
}
