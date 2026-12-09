import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { admin, cleanupUsers, makeUser, type TestUser } from "./helpers";

let u: TestUser;
beforeAll(async () => {
  u = await makeUser();
  const r = await admin.from("budget_limits").insert({ scope: "user_daily", scope_id: u.id, limit_micro_usd: 10_000 });
  if (r.error) throw r.error;
});
afterAll(async () => {
  await admin.from("usage_reservations").delete().eq("user_id", u.id);
  await admin.from("usage_records").delete().eq("user_id", u.id);
  await admin.from("budget_limits").delete().eq("scope_id", u.id);
  await cleanupUsers();
});

const reserve = (amount: number) => admin.rpc("reserve_ai_usage", { p_user: u.id, p_org: null, p_feature: "chat", p_estimated_micro_usd: amount });

describe("usage reservations", () => {
  it("never over-commits the budget under concurrency", async () => {
    const results = await Promise.all(Array.from({ length: 20 }, () => reserve(1_000)));
    const ok = results.filter((r) => !r.error);
    const refused = results.filter((r) => r.error?.message.includes("budget_exceeded:user_daily"));
    expect(ok).toHaveLength(10);
    expect(refused).toHaveLength(10);
  });
  it("released reservations free budget; finalized ones count actual cost", async () => {
    const { data: rows } = await admin.from("usage_reservations").select("id").eq("user_id", u.id).eq("status", "reserved");
    for (const r of rows!.slice(0, 5)) await admin.rpc("release_ai_usage", { p_reservation: r.id });
    await admin.rpc("finalize_ai_usage", { p_reservation: rows![5].id, p_provider: "anthropic", p_model: "claude-haiku-5-5", p_input: 100, p_output: 10, p_cache_read: 0, p_units: 0, p_cost_micro_usd: 300 });
    // committed now: 4 reserved * 1000 + 300 actual = 4300 → 5700 left
    expect((await reserve(5_700)).error).toBeNull();
    expect((await reserve(1)).error?.message).toContain("budget_exceeded");
    const { data: rec } = await admin.from("usage_records").select("cost_micro_usd").eq("user_id", u.id);
    expect(rec?.map((r) => Number(r.cost_micro_usd))).toEqual([300]);
  });
});
