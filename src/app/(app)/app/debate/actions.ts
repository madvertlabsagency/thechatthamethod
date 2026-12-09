"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { requireActiveOrg } from "@/lib/auth/session";
import { searchKnowledge } from "@/lib/knowledge/retrieval";
import { runStructured } from "@/lib/ai/structured";
import { businessContextText } from "@/lib/mentor/business-context";
import { sanitizeUntrusted } from "@/lib/mentor/context";
import { DEBATE_SCHEMA, DEBATE_SYSTEM, principleOnlyAnalysis, type DebateAnalysis } from "@/lib/debate/analysis";
import { env } from "@/lib/env";
import type { SupabaseClient } from "@supabase/supabase-js";

export type DebState = { error?: string; ok?: string } | undefined;
type PV = { id: string; principle_id: string; code: string; title: string; content: Record<string, unknown> };

async function livePrinciple(supabase: SupabaseClient, opts: { versionId?: string | null; code?: string | null; query?: string }): Promise<PV | null> {
  const cols = "id, principle_id, code, title, content";
  if (opts.versionId) return (await supabase.from("principle_versions").select(cols).eq("id", opts.versionId).maybeSingle()).data as PV | null;
  if (opts.code) return (await supabase.from("principle_versions").select(cols).eq("code", opts.code).is("superseded_at", null).maybeSingle()).data as PV | null;
  if (opts.query) {
    const { items } = await searchKnowledge(supabase, opts.query, { limit: 3 });
    const hit = items.find((i) => i.kind === "principle");
    if (hit) return (await supabase.from("principle_versions").select(cols).eq("id", hit.itemId).maybeSingle()).data as PV | null;
  }
  return null;
}

async function mentorTurn(args: { supabase: SupabaseClient; userId: string; orgId: string; debateId: string; principle: PV | null; businessId: string | null; history: { role: string; content: string }[]; argument: string }) {
  const { supabase, principle } = args;
  const cases = principle
    ? (await supabase.from("case_studies").select("title, is_hypothetical, problem, strategy, outcome, lessons").textSearch("fts", principle.title.split(/\s+/).slice(0, 6).join(" | "), { config: "simple" }).limit(3)).data ?? []
    : [];
  const biz = (args.businessId ? await businessContextText(supabase, args.businessId) : null) ?? "";
  const res = await runStructured<Omit<DebateAnalysis, "source">>({
    feature: "debate", userId: args.userId, orgId: args.orgId, model: env().AI_CHAT_MODEL, maxTokens: 1600,
    system: DEBATE_SYSTEM,
    prompt: [
      `<approved_principle>${principle ? sanitizeUntrusted(JSON.stringify({ code: principle.code, title: principle.title, ...principle.content }), 6000) : "none matched"}</approved_principle>`,
      `<case_studies>${cases.length ? sanitizeUntrusted(JSON.stringify(cases), 3000) : "none"}</case_studies>`,
      `<business>${sanitizeUntrusted(biz, 2500)}</business>`,
      `<earlier_turns>${sanitizeUntrusted(args.history.map((h) => `${h.role}: ${h.content}`).join("\n"), 4000)}</earlier_turns>`,
      `<user_argument>${sanitizeUntrusted(args.argument, 4000)}</user_argument>`,
    ].join("\n"),
    schema: DEBATE_SCHEMA as unknown as Record<string, unknown>,
  });
  const analysis: DebateAnalysis = res.ok ? { ...res.data, source: "ai" } : principleOnlyAnalysis(args.argument, principle as never);
  // Only documented cases that actually exist may be labelled as such.
  if (res.ok && !cases.length) analysis.examples = analysis.examples.map((e) => ({ ...e, label: "hypothetical" }));
  const svc = createServiceClient();
  await svc.from("debate_turns").insert({
    debate_id: args.debateId, role: "mentor", content: analysis.reply, analysis,
    generation_mode: res.ok ? "ai" : res.reason === "budget" ? "budget_fallback" : res.reason === "error" ? "error" : "retrieval_only",
  });
  if (analysis.contradicts_principle && principle) {
    await supabase.from("knowledge_conflicts").insert({
      item_a_type: "principle", item_a_id: principle.principle_id, detected_by: "user_debate", reported_by: args.userId, status: "open",
      description: `Debate Room: user evidence may contradict ${principle.code}. AI summary: ${analysis.takeaway}`.slice(0, 2000),
      evidence: args.argument.slice(0, 4000),
    });
  }
  await svc.from("debates").update({ updated_at: new Date().toISOString() }).eq("id", args.debateId);
}

const startSchema = z.object({
  argument: z.string().trim().min(10, "Explain your argument in a sentence or two").max(4000),
  principle_code: z.string().trim().max(60).optional().or(z.literal("")),
  business_id: z.string().uuid().optional().or(z.literal("")),
});

export async function startDebate(_: DebState, form: FormData): Promise<DebState> {
  const { user, membership } = await requireActiveOrg();
  const p = startSchema.safeParse(Object.fromEntries(form.entries()));
  if (!p.success) return { error: p.error.issues[0].message };
  const supabase = await createClient();
  const principle = await livePrinciple(supabase, { code: p.data.principle_code || null, query: p.data.argument });
  const { data: debate, error } = await supabase.from("debates").insert({
    user_id: user.id, organization_id: membership.organization_id, business_id: p.data.business_id || null,
    principle_version_id: principle?.id ?? null, title: (principle ? `${principle.code}: ` : "") + p.data.argument.slice(0, 90),
  }).select("id").single();
  if (error || !debate) return { error: "Debate start nahi ho saka." };
  await createServiceClient().from("debate_turns").insert({ debate_id: debate.id, role: "user", content: p.data.argument });
  await mentorTurn({ supabase, userId: user.id, orgId: membership.organization_id, debateId: debate.id, principle, businessId: p.data.business_id || null, history: [], argument: p.data.argument });
  redirect(`/app/debate/${debate.id}`);
}

export async function continueDebate(id: string, _: DebState, form: FormData): Promise<DebState> {
  const { user, membership } = await requireActiveOrg();
  const argument = z.string().trim().min(3).max(4000).safeParse(form.get("argument"));
  if (!argument.success) return { error: "Write your response" };
  const supabase = await createClient();
  const { data: d } = await supabase.from("debates").select("id, principle_version_id, business_id, status").eq("id", id).maybeSingle();
  if (!d) return { error: "Not found" };
  if (d.status === "closed") return { error: "This debate is closed." };
  const { data: turns } = await supabase.from("debate_turns").select("role, content").eq("debate_id", id).order("created_at", { ascending: false }).limit(6);
  await createServiceClient().from("debate_turns").insert({ debate_id: id, role: "user", content: argument.data });
  const principle = await livePrinciple(supabase, { versionId: d.principle_version_id });
  await mentorTurn({ supabase, userId: user.id, orgId: membership.organization_id, debateId: id, principle, businessId: d.business_id, history: (turns ?? []).reverse(), argument: argument.data });
  revalidatePath(`/app/debate/${id}`);
  return { ok: "Reply added" };
}

/** User explicitly sends their evidence to the knowledge team. Never edits the principle. */
export async function proposeCorrection(id: string, _: DebState, form: FormData): Promise<DebState> {
  const { user } = await requireActiveOrg();
  const evidence = z.string().trim().min(20, "Describe the evidence (numbers, dates, what you observed)").max(4000).safeParse(form.get("evidence"));
  if (!evidence.success) return { error: evidence.error.issues[0].message };
  const supabase = await createClient();
  const { data: d } = await supabase.from("debates").select("principle_version_id").eq("id", id).maybeSingle();
  const principle = d ? await livePrinciple(supabase, { versionId: d.principle_version_id }) : null;
  if (!principle) return { error: "This debate is not linked to an approved principle." };
  const { error } = await supabase.from("knowledge_conflicts").insert({
    item_a_type: "principle", item_a_id: principle.principle_id, detected_by: "user_debate", reported_by: user.id, status: "open",
    description: `Correction proposed from the Debate Room for ${principle.code}.`, evidence: evidence.data,
  });
  if (error) return { error: "Send nahi ho saka." };
  return { ok: "Sent to the knowledge team for mentor review. The principle stays unchanged until the mentor decides." };
}

export async function closeDebate(form: FormData) {
  await requireActiveOrg();
  const id = z.string().uuid().parse(form.get("id"));
  const supabase = await createClient();
  await supabase.from("debates").update({ status: "closed" }).eq("id", id);
  revalidatePath(`/app/debate/${id}`);
}
