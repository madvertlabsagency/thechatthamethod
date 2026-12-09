import { expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { login, service } from "./helpers";

const tag = randomUUID().slice(0, 6);
let moduleId = "", quizId = "";

test.beforeAll(async () => {
  const svc = service();
  const { data: cat } = await svc.from("academy_categories").select("id").eq("slug", "unit-economics").single();
  const { data: mod } = await svc.from("academy_modules").insert({ category_id: cat!.id, title: `E2E module ${tag}`, is_published: true }).select("id").single();
  moduleId = mod!.id;
  await svc.from("academy_lessons").insert({ module_id: moduleId, title: `E2E lesson ${tag}`, body: "Contribution margin first.", is_published: true });
  const { data: quiz } = await svc.from("quizzes").insert({ module_id: moduleId, title: `E2E quiz ${tag}`, pass_pct: 50, is_published: true }).select("id").single();
  quizId = quiz!.id;
  await svc.from("quiz_questions").insert([
    { quiz_id: quizId, position: 0, prompt: "Scale before knowing margin?", options: ["Yes", "No"], correct_index: 1, explanation: "Margin first." },
    { quiz_id: quizId, position: 1, prompt: "Break-even ROAS uses?", options: ["Margin", "Likes"], correct_index: 0, explanation: "" },
  ]);
});
test.afterAll(async () => {
  await service().from("academy_modules").delete().eq("id", moduleId);
});

test("academy: complete a lesson and pass a server-graded quiz", async ({ page }) => {
  await login(page);
  await page.goto("/app/academy");
  await page.getByRole("link", { name: new RegExp(`E2E module ${tag}`) }).click();
  await page.getByRole("link", { name: new RegExp(`E2E lesson ${tag}`) }).click();
  await expect(page.getByText("Editorial notes")).toBeVisible();
  await page.getByRole("button", { name: "Mark as complete" }).click();
  await expect(page.getByRole("button", { name: /Completed/ })).toBeVisible();

  await page.goto(`/app/academy/quiz/${quizId}`);
  await page.getByLabel("No", { exact: true }).check();
  await page.getByLabel("Margin", { exact: true }).check();
  await page.getByRole("button", { name: "Submit answers" }).click();
  await expect(page.getByText("Margin first.")).toBeVisible();
  await expect(page.getByText(/2\s*\/\s*2/).first()).toBeVisible();

  await page.goto("/app/progress");
  await expect(page.getByText(`E2E quiz ${tag}`)).toBeVisible();
});

test("decision lab: critical gaps make a decision not recommended", async ({ page }) => {
  await login(page);
  await page.goto("/app/decision-lab/new");
  await page.fill("#title", `E2E double budget ${tag}`);
  await page.locator('input[name="q_margin_known"][value="no"]').check({ force: true });
  await page.locator('input[name="q_cash_buffer"][value="no"]').check({ force: true });
  await page.getByRole("button", { name: "Assess decision" }).click();
  await expect(page).toHaveURL(/\/app\/decision-lab\/[0-9a-f-]{36}/, { timeout: 30_000 });
  await expect(page.getByText("Not recommended under current assumptions").first()).toBeVisible();
  const { data } = await service().from("decisions").select("id").eq("title", `E2E double budget ${tag}`);
  for (const d of data ?? []) await service().from("decisions").delete().eq("id", d.id);
});

test("vault: a new case study starts as a draft and is hidden from learners", async ({ page }) => {
  await login(page);
  await page.goto("/admin/vault/case-studies");
  await page.fill("#f-title", `E2E case ${tag}`);
  await page.getByLabel(/Hypothetical/).check();
  await page.getByRole("button", { name: "Create case study" }).click();
  await expect(page.getByRole("heading", { name: `E2E case ${tag}` })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText("Draft").first()).toBeVisible();
  await page.goto("/app/case-studies");
  await expect(page.getByText(`E2E case ${tag}`)).toHaveCount(0);
  await service().from("case_studies").delete().eq("title", `E2E case ${tag}`);
});
