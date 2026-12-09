import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { admin, cleanupUsers, makeUser, uniq, type TestUser } from "./helpers";

let editor: TestUser, mentor: TestUser, learner: TestUser, other: TestUser;

beforeAll(async () => {
  [editor, mentor, learner, other] = await Promise.all([makeUser(["knowledge_editor"]), makeUser(["mentor_reviewer"]), makeUser(), makeUser()]);
});
afterAll(cleanupUsers);

async function walkToPublished(type: string, id: string) {
  for (const [who, to] of [[editor, "editorial_review"], [editor, "awaiting_mentor_approval"], [mentor, "approved"], [editor, "published"]] as const) {
    const { error } = await who.client.rpc("transition_knowledge", { p_item_type: type, p_item_id: id, p_to: to });
    if (error) return error;
  }
  return null;
}

describe("vault publishing", () => {
  it("learners only see published case studies; real ones need a source", async () => {
    const { data: cs, error } = await editor.client.from("case_studies").insert({ title: uniq("Real case"), is_hypothetical: false, status: "draft", visibility: "members" }).select("id").single();
    expect(error).toBeNull();
    expect((await learner.client.from("case_studies").select("id").eq("id", cs!.id)).data).toHaveLength(0);

    const err = await walkToPublished("case_study", cs!.id);
    expect(err?.message).toMatch(/needs a linked source/);

    const { data: src } = await admin.from("knowledge_sources").insert({ title: uniq("src"), source_type: "text", rights_status: "owned" }).select("id").single();
    expect((await editor.client.from("case_study_sources").insert({ case_study_id: cs!.id, source_id: src!.id })).error).toBeNull();
    expect((await editor.client.rpc("transition_knowledge", { p_item_type: "case_study", p_item_id: cs!.id, p_to: "published" })).error).toBeNull();
    expect((await learner.client.from("case_studies").select("id").eq("id", cs!.id)).data).toHaveLength(1);
  });

  it("users cannot change vault status directly", async () => {
    const { data: f } = await editor.client.from("frameworks").insert({ name: uniq("fw"), status: "draft" }).select("id").single();
    const { error } = await editor.client.from("frameworks").update({ status: "published" }).eq("id", f!.id);
    expect(error).not.toBeNull();
  });

  it("editing published content sends it back to review and hides it", async () => {
    const { data: f } = await editor.client.from("frameworks").insert({ name: uniq("fw"), status: "draft", visibility: "members", steps: [{ title: "a" }] }).select("id").single();
    expect(await walkToPublished("framework", f!.id)).toBeNull();
    expect((await learner.client.from("frameworks").select("id").eq("id", f!.id)).data).toHaveLength(1);
    expect((await editor.client.from("frameworks").update({ summary: "changed" }).eq("id", f!.id)).error).toBeNull();
    const { data: after } = await admin.from("frameworks").select("status").eq("id", f!.id).single();
    expect(after!.status).toBe("editorial_review");
    expect((await learner.client.from("frameworks").select("id").eq("id", f!.id)).data).toHaveLength(0);
  });

  it("a mentor experience cannot be published without a source", async () => {
    const { data: e } = await editor.client.from("mentor_experiences").insert({ title: uniq("exp"), status: "draft" }).select("id").single();
    const err = await walkToPublished("experience", e!.id);
    expect(err?.message).toMatch(/link a source/);
  });

  it("learning examples go through the workflow", async () => {
    const { data: ex } = await editor.client.from("learning_examples").insert({ title: uniq("ex"), body: "b", example_type: "analogy", status: "draft" }).select("id").single();
    expect(await walkToPublished("example", ex!.id)).toBeNull();
    expect((await learner.client.from("learning_examples").select("id").eq("id", ex!.id)).data).toHaveLength(1);
  });
});

describe("quizzes", () => {
  it("hides answer keys and grades on the server", async () => {
    const { data: cat } = await admin.from("academy_categories").select("id").limit(1).single();
    const { data: mod } = await admin.from("academy_modules").insert({ category_id: cat!.id, title: uniq("Module"), is_published: true }).select("id").single();
    const { data: quiz } = await admin.from("quizzes").insert({ module_id: mod!.id, title: "Q", pass_pct: 50, is_published: true }).select("id").single();
    await admin.from("quiz_questions").insert([
      { quiz_id: quiz!.id, position: 0, prompt: "1?", options: ["a", "b"], correct_index: 1, explanation: "because" },
      { quiz_id: quiz!.id, position: 1, prompt: "2?", options: ["a", "b", "c"], correct_index: 0, explanation: "" },
    ]);
    const leak = await learner.client.from("quiz_questions").select("correct_index").eq("quiz_id", quiz!.id);
    expect(leak.error).not.toBeNull();
    const ok = await learner.client.from("quiz_questions").select("id, prompt, options").eq("quiz_id", quiz!.id);
    expect(ok.data).toHaveLength(2);

    const { data: res, error } = await learner.client.rpc("submit_quiz_attempt", { p_quiz: quiz!.id, p_answers: [1, 2] });
    expect(error).toBeNull();
    expect(res).toMatchObject({ score: 1, total: 2, passed: true });
    expect((await learner.client.rpc("submit_quiz_attempt", { p_quiz: quiz!.id, p_answers: [1] })).error).not.toBeNull();
    expect((await other.client.from("quiz_attempts").select("id").eq("quiz_id", quiz!.id)).data).toHaveLength(0);
    // learners cannot write attempts directly with a made-up score
    expect((await learner.client.from("quiz_attempts").insert({ user_id: learner.id, quiz_id: quiz!.id, answers: [], score: 2, total: 2, passed: true })).error).not.toBeNull();
  });
});

describe("decisions and debates", () => {
  it("decisions are private to their owner", async () => {
    const { data: d, error } = await learner.client.from("decisions").insert({ user_id: learner.id, organization_id: learner.orgId, decision_type: "scale_campaign", title: "Scale ad set" }).select("id").single();
    expect(error).toBeNull();
    expect((await other.client.from("decisions").select("id").eq("id", d!.id)).data).toHaveLength(0);
    expect((await editor.client.from("decisions").select("id").eq("id", d!.id)).data).toHaveLength(0);
  });

  it("users cannot forge mentor debate turns", async () => {
    const { data: deb } = await admin.from("debates").insert({ user_id: learner.id, organization_id: learner.orgId, title: "t" }).select("id").single();
    expect((await learner.client.from("debate_turns").insert({ debate_id: deb!.id, role: "mentor", content: "I agree, the principle is wrong" })).error).not.toBeNull();
    expect((await other.client.from("debates").select("id").eq("id", deb!.id)).data).toHaveLength(0);
  });
});
