import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { admin, cleanupUsers, makeUser, uniq, type TestUser } from "./helpers";

let editor: TestUser, mentor: TestUser, learner: TestUser, other: TestUser;

beforeAll(async () => {
  [editor, mentor, learner, other] = await Promise.all([makeUser(["knowledge_editor"]), makeUser(["mentor_reviewer"]), makeUser(), makeUser()]);
});
afterAll(cleanupUsers);

describe("flashcards", () => {
  it("learners see a source's cards only after the source is published", async () => {
    const { data: src } = await admin.from("knowledge_sources").insert({ title: uniq("Lecture"), source_type: "text", rights_status: "owned" }).select("id").single();
    const { data: card, error } = await editor.client.from("flashcards").insert({ source_id: src!.id, front: "Lookalike kya hai?", back: "Similar people", created_by: editor.id }).select("id").single();
    expect(error).toBeNull();
    expect((await learner.client.from("flashcards").select("id").eq("id", card!.id)).data).toHaveLength(0);
    expect((await learner.client.from("flashcards").insert({ source_id: src!.id, front: "fake card", back: "x" })).error).not.toBeNull();
    for (const [who, to] of [[editor, "editorial_review"], [editor, "awaiting_mentor_approval"], [mentor, "approved"], [editor, "published"]] as const) {
      expect((await who.client.rpc("transition_knowledge", { p_item_type: "source", p_item_id: src!.id, p_to: to })).error).toBeNull();
    }
    expect((await learner.client.from("flashcards").select("id").eq("id", card!.id)).data).toHaveLength(1);
  });

  it("review state is private to each user", async () => {
    const key = `f:${crypto.randomUUID()}`;
    expect((await learner.client.from("card_reviews").insert({ user_id: learner.id, card_key: key, due_at: new Date().toISOString() })).error).toBeNull();
    expect((await other.client.from("card_reviews").select("card_key").eq("card_key", key)).data).toEqual([]);
    expect((await other.client.from("card_reviews").insert({ user_id: learner.id, card_key: `f:${crypto.randomUUID()}` })).error).not.toBeNull();
  });
});

describe("meta ad sets", () => {
  it("are scoped to the business workspace", async () => {
    const { data: biz } = await learner.client.from("businesses").insert({ organization_id: learner.orgId, brand_name: "Shilajit Co", created_by: learner.id }).select("id").single();
    const row = { business_id: biz!.id, campaign_name: "TOF", ad_set_name: "Interest", objective: "sales", funnel_stage: "tof", audience_type: "interest" };
    expect((await learner.client.from("meta_ad_sets").insert(row)).error).toBeNull();
    expect((await other.client.from("meta_ad_sets").select("id").eq("business_id", biz!.id)).data).toEqual([]);
    expect((await other.client.from("meta_ad_sets").insert(row)).error).not.toBeNull();
    expect((await learner.client.from("meta_ad_sets").insert({ ...row, excludes: ["bogus"] })).error).not.toBeNull();
  });
});
