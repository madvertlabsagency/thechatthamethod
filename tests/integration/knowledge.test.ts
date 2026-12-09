import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createHash, randomUUID } from "node:crypto";
import { admin, cleanupUsers, makeUser, type TestUser } from "./helpers";

let editor: TestUser, mentor: TestUser, member: TestUser;
let principleId: string;
const word = `zephyrcapacity${randomUUID().slice(0, 6)}`;
const code = `TEST-FLOW-${String(Math.floor(Math.random() * 900) + 100)}`;

beforeAll(async () => {
  [editor, mentor, member] = await Promise.all([makeUser(["knowledge_editor"]), makeUser(["mentor_reviewer"]), makeUser()]);
  const r = await editor.client.from("principles").insert({
    code, title: `Check ${word} before scaling`, category: "Test", visibility: "members",
    simplified_explanation: `Evaluate ${word} before increasing budget.`, created_by: editor.id,
  }).select("id").single();
  if (r.error) throw r.error;
  principleId = r.data.id;
});
afterAll(async () => {
  await admin.from("principles").delete().eq("id", principleId);
  await cleanupUsers();
});

const t = (u: TestUser, to: string) => u.client.rpc("transition_knowledge", { p_item_type: "principle", p_item_id: principleId, p_to: to, p_note: "test" });
const search = (u: TestUser) => u.client.rpc("search_knowledge", { query_text: word, match_count: 5 });

describe("review workflow, publishing and retrieval", () => {
  it("drafts are not retrievable", async () => {
    expect((await search(member)).data).toEqual([]);
  });
  it("editors cannot approve; status cannot be set directly", async () => {
    expect((await t(editor, "editorial_review")).error).toBeNull();
    expect((await t(editor, "awaiting_mentor_approval")).error).toBeNull();
    expect((await t(editor, "approved")).error).not.toBeNull();
    await editor.client.from("principles").update({ status: "published" }).eq("id", principleId);
    expect((await admin.from("principles").select("status").eq("id", principleId).single()).data?.status).toBe("awaiting_mentor_approval");
  });
  it("mentor approves, editor publishes, members can retrieve it", async () => {
    expect((await t(mentor, "approved")).error).toBeNull();
    expect((await search(member)).data).toEqual([]); // approved but not yet published
    expect((await t(editor, "published")).error).toBeNull();
    const { data } = await search(member);
    expect(data?.[0]).toMatchObject({ kind: "principle", code });
    const { data: p } = await admin.from("principles").select("published_version_id, approved_by").eq("id", principleId).single();
    expect(p?.published_version_id).toBeTruthy();
    expect(p?.approved_by).toBe(mentor.id);
  });
  it("records an audit trail of reviews", async () => {
    const { data } = await admin.from("knowledge_reviews").select("to_status").eq("item_id", principleId);
    expect(data?.map((r) => r.to_status)).toEqual(expect.arrayContaining(["approved", "published"]));
  });
  it("editing published content re-opens review but keeps the approved version live", async () => {
    await editor.client.from("principles").update({ simplified_explanation: `Edited ${word} guidance.` }).eq("id", principleId);
    const { data: p } = await admin.from("principles").select("status, version").eq("id", principleId).single();
    expect(p?.status).not.toBe("published");
    expect((await search(member)).data?.length).toBe(1);
  });
  it("mentor can withdraw the live version while the edit is in review; it disappears from retrieval", async () => {
    expect((await t(mentor, "withdrawn")).error).toBeNull();
    expect((await search(member)).data).toEqual([]);
    const { data: p } = await admin.from("principles").select("status, published_version_id").eq("id", principleId).single();
    expect(p).toEqual({ status: "withdrawn", published_version_id: null });
  });
});

describe("source deduplication", () => {
  it("rejects a second file with the same SHA-256", async () => {
    const src = await admin.from("knowledge_sources").insert({ title: "Dedupe test", source_type: "text" }).select("id").single();
    const sha = createHash("sha256").update(randomUUID()).digest("hex");
    const row = { source_id: src.data!.id, storage_path: "x", file_name: "a.txt", mime_type: "text/plain", size_bytes: 1, sha256: sha };
    expect((await admin.from("source_files").insert(row)).error).toBeNull();
    const dup = await admin.from("source_files").insert({ ...row, storage_path: "y" });
    expect(dup.error?.code).toBe("23505");
    await admin.from("knowledge_sources").delete().eq("id", src.data!.id);
  });
});
