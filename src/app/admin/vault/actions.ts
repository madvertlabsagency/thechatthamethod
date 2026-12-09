"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { EDITORS, requireRole } from "@/lib/auth/session";
import { audit } from "@/lib/audit";
import { VAULT, VAULT_KINDS, parseCodes, parseLines, parseMetrics, type VaultKind } from "@/lib/vault/config";

export type VState = { error?: string; ok?: string } | undefined;
const uuid = z.string().uuid();

async function buildRow(kind: VaultKind, form: FormData) {
  const supabase = await createClient();
  const row: Record<string, unknown> = {};
  for (const f of VAULT[kind].fields) {
    const raw = String(form.get(f.name) ?? "").trim();
    if (f.required && !raw) return { error: `${f.label} is required` } as const;
    if (raw.length > 20000) return { error: `${f.label} is too long` } as const;
    switch (f.type) {
      case "checkbox": row[f.name] = form.get(f.name) === "on"; break;
      case "lines": row[f.name] = kind === "framework" && f.name === "steps" ? parseLines(raw).map((title) => ({ title })) : parseLines(raw); break;
      case "metrics": row[f.name] = parseMetrics(raw); break;
      case "select":
        if (!f.options?.includes(raw)) return { error: `Choose a valid ${f.label.toLowerCase()}` } as const;
        row[f.name] = raw; break;
      case "codes": {
        const codes = parseCodes(raw);
        if (f.name === "principle_id" && codes.length > 1) return { error: "Only one principle code" } as const;
        let ids: string[] = [];
        if (codes.length) {
          const { data } = await supabase.from("principles").select("id, code").in("code", codes);
          const missing = codes.filter((c) => !(data ?? []).some((d) => d.code === c));
          if (missing.length) return { error: `Unknown principle code: ${missing.join(", ")}` } as const;
          ids = (data ?? []).map((d) => d.id);
        }
        row[f.name] = f.name === "principle_id" ? (ids[0] ?? null) : ids;
        break;
      }
      default: row[f.name] = raw || null;
    }
  }
  if (kind === "case_study") row.updated_at = new Date().toISOString();
  return { row } as const;
}

export async function createVaultItem(kind: VaultKind, _: VState, form: FormData): Promise<VState> {
  const user = await requireRole(EDITORS);
  z.enum(VAULT_KINDS).parse(kind);
  const built = await buildRow(kind, form);
  if ("error" in built) return { error: built.error };
  const supabase = await createClient();
  const row = { ...built.row, status: "draft", ...(kind === "case_study" ? { created_by: user.id } : {}) };
  const { data, error } = await supabase.from(VAULT[kind].table).insert(row).select("id").single();
  if (error) return { error: error.message };
  await audit({ actorId: user.id, action: `vault.${kind}_created`, targetType: kind, targetId: data.id });
  redirect(`/admin/vault/${VAULT[kind].slug}/${data.id}`);
}

export async function updateVaultItem(kind: VaultKind, id: string, _: VState, form: FormData): Promise<VState> {
  const user = await requireRole(EDITORS);
  const built = await buildRow(z.enum(VAULT_KINDS).parse(kind), form);
  if ("error" in built) return { error: built.error };
  const supabase = await createClient();
  const { data: before } = await supabase.from(VAULT[kind].table).select("status").eq("id", uuid.parse(id)).single();
  const { data, error } = await supabase.from(VAULT[kind].table).update(built.row).eq("id", id).select("status").single();
  if (error) return { error: error.message };
  await audit({ actorId: user.id, action: `vault.${kind}_edited`, targetType: kind, targetId: id });
  revalidatePath(`/admin/vault/${VAULT[kind].slug}/${id}`);
  return { ok: before?.status !== data.status ? "Saved. Content changed, so it went back to editorial review and is hidden from learners until re-approved." : "Saved" };
}

/** Link a source as evidence: case studies use case_study_sources; other kinds hold a single source_id. */
export async function linkSource(kind: VaultKind, id: string, _: VState, form: FormData): Promise<VState> {
  const user = await requireRole(EDITORS);
  const sourceId = uuid.safeParse(form.get("source_id"));
  if (!sourceId.success) return { error: "Choose a source" };
  const supabase = await createClient();
  const { error } = kind === "case_study"
    ? await supabase.from("case_study_sources").insert({ case_study_id: uuid.parse(id), source_id: sourceId.data, reference: String(form.get("reference") ?? "").slice(0, 500) || null })
    : await supabase.from(VAULT[z.enum(VAULT_KINDS).parse(kind)].table).update({ source_id: sourceId.data }).eq("id", uuid.parse(id));
  if (error) return { error: error.code === "23505" ? "Already linked" : error.message };
  await audit({ actorId: user.id, action: `vault.${kind}_source_linked`, targetType: kind, targetId: id, metadata: { source_id: sourceId.data } });
  revalidatePath(`/admin/vault/${VAULT[kind].slug}/${id}`);
  return { ok: "Source linked" };
}

export async function deleteVaultItem(kind: VaultKind, id: string) {
  const user = await requireRole(["platform_owner", "platform_admin"]);
  const supabase = await createClient();
  const { data } = await supabase.from(VAULT[z.enum(VAULT_KINDS).parse(kind)].table).select("status").eq("id", uuid.parse(id)).single();
  if (data && !["draft", "ai_extracted", "rejected", "retired", "withdrawn"].includes(data.status)) return;
  await supabase.from(VAULT[kind].table).delete().eq("id", id);
  await audit({ actorId: user.id, action: `vault.${kind}_deleted`, targetType: kind, targetId: id });
  redirect(`/admin/vault/${VAULT[kind].slug}`);
}
