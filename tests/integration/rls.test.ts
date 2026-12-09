import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { admin, anon, cleanupUsers, makeUser, type TestUser } from "./helpers";

let alice: TestUser, bob: TestUser, owner: TestUser, editor: TestUser;
let aliceBiz: string, aliceConv: string;

beforeAll(async () => {
  [alice, bob, owner, editor] = await Promise.all([makeUser(), makeUser(), makeUser(["platform_owner", "platform_admin"]), makeUser(["knowledge_editor"])]);
  const b = await alice.client.from("businesses").insert({ organization_id: alice.orgId, brand_name: "Alice Store", created_by: alice.id }).select("id").single();
  if (b.error) throw b.error;
  aliceBiz = b.data.id;
  const c = await alice.client.from("conversations").insert({ user_id: alice.id, organization_id: alice.orgId, business_id: aliceBiz, title: "Private" }).select("id").single();
  if (c.error) throw c.error;
  aliceConv = c.data.id;
  await admin.from("messages").insert({ conversation_id: aliceConv, role: "user", content: "my secret margins" });
});
afterAll(cleanupUsers);

describe("tenant isolation", () => {
  it("each user gets a personal workspace", () => {
    expect(alice.orgId).toBeTruthy();
    expect(alice.orgId).not.toBe(bob.orgId);
  });
  it("another user cannot read, update or delete a business", async () => {
    expect((await bob.client.from("businesses").select("id").eq("id", aliceBiz)).data).toEqual([]);
    await bob.client.from("businesses").update({ brand_name: "pwned" }).eq("id", aliceBiz);
    await bob.client.from("businesses").delete().eq("id", aliceBiz);
    const { data } = await admin.from("businesses").select("brand_name").eq("id", aliceBiz).single();
    expect(data?.brand_name).toBe("Alice Store");
  });
  it("another user cannot create a business in someone else's workspace", async () => {
    const r = await bob.client.from("businesses").insert({ organization_id: alice.orgId, brand_name: "x", created_by: bob.id });
    expect(r.error).not.toBeNull();
  });
  it("conversations and messages are private to their owner", async () => {
    expect((await alice.client.from("messages").select("content").eq("conversation_id", aliceConv)).data).toHaveLength(1);
    expect((await bob.client.from("conversations").select("id").eq("id", aliceConv)).data).toEqual([]);
    expect((await bob.client.from("messages").select("id").eq("conversation_id", aliceConv)).data).toEqual([]);
  });
  it("platform owners do NOT automatically see private businesses or conversations", async () => {
    expect((await owner.client.from("businesses").select("id").eq("id", aliceBiz)).data).toEqual([]);
    expect((await owner.client.from("conversations").select("id").eq("id", aliceConv)).data).toEqual([]);
    expect((await owner.client.from("messages").select("id").eq("conversation_id", aliceConv)).data).toEqual([]);
  });
  it("users cannot write messages directly (server-only)", async () => {
    const r = await alice.client.from("messages").insert({ conversation_id: aliceConv, role: "assistant", content: "forged" });
    expect(r.error).not.toBeNull();
  });
});

describe("role permissions", () => {
  it("regular users cannot read raw knowledge or drafts", async () => {
    expect((await alice.client.from("knowledge_sources").select("id")).data).toEqual([]);
    expect((await alice.client.from("principles").select("id")).data).toEqual([]);
  });
  it("regular users cannot grant themselves platform roles", async () => {
    const r = await alice.client.from("platform_roles").insert({ user_id: alice.id, role: "platform_owner" });
    expect(r.error).not.toBeNull();
  });
  it("editors can create drafts but not insert as published", async () => {
    const ok = await editor.client.from("principles").insert({ code: `TEST-RLS-${Date.now() % 100000}`.replace(/-(\d+)$/, (_, n) => `-${String(n).padStart(3, "0")}`), title: "Draft by editor", category: "Test", created_by: editor.id });
    expect(ok.error).toBeNull();
    const bad = await editor.client.from("principles").insert({ code: "TEST-RLS-999", title: "Sneaky publish", category: "Test", status: "published" });
    expect(bad.error).not.toBeNull();
  });
  it("only the owner can change feature flags and budgets", async () => {
    await editor.client.from("feature_flags").update({ enabled: true }).eq("key", "public_signup");
    expect((await admin.from("feature_flags").select("enabled").eq("key", "public_signup").single()).data?.enabled).toBe(false);
    expect((await alice.client.from("budget_limits").select("*")).data).toEqual([]);
  });
  it("anonymous visitors can join the waitlist but not read it", async () => {
    const email = `wl-${Date.now()}@test.local`;
    expect((await anon.from("waitlist_entries").insert({ email })).error).toBeNull();
    expect((await anon.from("waitlist_entries").select("id")).data).toEqual([]);
    await admin.from("waitlist_entries").delete().eq("email", email);
  });
  it("usage functions cannot be called by end users", async () => {
    const r = await alice.client.rpc("reserve_ai_usage", { p_user: alice.id, p_org: null, p_feature: "chat", p_estimated_micro_usd: 1 });
    expect(r.error).not.toBeNull();
  });
});
