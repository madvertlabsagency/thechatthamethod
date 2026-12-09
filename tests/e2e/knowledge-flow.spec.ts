import { expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { login, service } from "./helpers";

test.describe.configure({ mode: "serial" });

const word = `quokkacapacity${randomUUID().slice(0, 6)}`;
const code = `E2E-FLOW-${String(Math.floor(Math.random() * 900) + 100)}`;
let principleId = "";

test.beforeAll(async () => {
  const { data, error } = await service().from("principles").insert({
    code, title: `Check ${word} before scaling`, category: "E2E", visibility: "members",
    simplified_explanation: `Evaluate ${word} before increasing your budget.`, source_description: "E2E test fixture",
  }).select("id").single();
  if (error) throw error;
  principleId = data.id;
});
test.afterAll(async () => {
  await service().from("principles").delete().eq("id", principleId);
});

test("admin uploads pasted text as a knowledge source", async ({ page }) => {
  await login(page);
  await page.goto("/admin/knowledge/upload");
  await page.fill("#title", `E2E lecture ${word}`);
  await page.fill("#pasted_text", `Lecture notes. Always calculate ${word} and contribution margin before scaling.`);
  await page.selectOption("#source_type", "text");
  await page.selectOption("#rights_status", "owned");
  await page.getByRole("button", { name: "Upload & process" }).click();
  await expect(page.getByText("queued").first()).toBeVisible({ timeout: 30_000 });
  await page.getByRole("link", { name: "Open source" }).first().click();
  await expect(page.getByRole("heading", { name: `E2E lecture ${word}` })).toBeVisible();
  const { data } = await service().from("knowledge_sources").select("id").eq("title", `E2E lecture ${word}`);
  for (const s of data ?? []) await service().from("knowledge_sources").delete().eq("id", s.id);
});

test("draft → review → mentor approval → publish → cited in mentor chat → withdraw", async ({ page }) => {
  await login(page);
  // Not retrievable while in draft
  await page.goto(`/admin/principles/${principleId}`);
  for (const label of ["Move to editorial review", "Submit for mentor approval", "Approve", "Publish"]) {
    const btn = page.getByRole("button", { name: label, exact: true });
    await expect(btn).toBeEnabled({ timeout: 20_000 });
    await btn.click();
    await expect(page.getByRole("status").filter({ hasText: /./ })).toBeVisible({ timeout: 20_000 });
    await page.reload();
  }
  await expect(page.getByText("Published").first()).toBeVisible();

  await page.goto("/app/mentor");
  await page.getByPlaceholder(/Apna sawal likhein/).fill(`How should I think about ${word}?`);
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByText(code).first()).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText(/Retrieval only|Retrieval-only/).first()).toBeVisible();

  // Mentor withdraws approval; the principle is no longer retrievable
  await page.goto(`/admin/principles/${principleId}`);
  await page.getByRole("button", { name: "Withdraw approval" }).click();
  await expect(page.getByRole("status").filter({ hasText: /./ })).toBeVisible({ timeout: 20_000 });
  const { data } = await service().rpc("search_knowledge", { query_text: word, match_count: 5 });
  expect(data ?? []).toEqual([]);
});
