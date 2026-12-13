import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { randomUUID } from "node:crypto";
import { FOUNDER, login, service } from "./helpers";

const tag = randomUUID().slice(0, 6);
let sourceId = "", bizId = "";

test.beforeAll(async () => {
  const svc = service();
  const { data: src } = await svc.from("knowledge_sources").insert({ title: `E2E lecture ${tag}`, source_type: "text", rights_status: "owned", status: "published" }).select("id").single();
  sourceId = src!.id;
  await svc.from("flashcards").insert([
    { source_id: sourceId, topic: `Meta funnel ${tag}`, front: `TOF mein retargeting audiences ka kya karna hai? ${tag}`, back: "Exclude karna hai, taake budget overlap na ho." },
    { source_id: sourceId, topic: `Meta funnel ${tag}`, front: `Purchase lookalike kab banta hai? ${tag}`, back: "Jab purchase data kaafi ho." },
  ]);
  const { data: users } = await svc.auth.admin.listUsers();
  const founder = users.users.find((u) => u.email?.toLowerCase() === FOUNDER.email.toLowerCase())!;
  const { data: prof } = await svc.from("profiles").select("active_organization_id").eq("id", founder.id).single();
  const { data: biz } = await svc.from("businesses").insert({ organization_id: prof!.active_organization_id, brand_name: `Shilajit Co ${tag}`, product_category: "Shilajit", created_by: founder.id }).select("id").single();
  bizId = biz!.id;
});
test.afterAll(async () => {
  const svc = service();
  await svc.from("knowledge_sources").delete().eq("id", sourceId);
  await svc.from("businesses").delete().eq("id", bizId);
});

test("flashcards: reveal, grade, and apply to my business", async ({ page }) => {
  await login(page);
  await page.goto(`/app/flashcards?topic=${encodeURIComponent(`Meta funnel ${tag}`)}&business=${bizId}`);
  await expect(page.getByText(`TOF mein retargeting audiences ka kya karna hai? ${tag}`)).toBeVisible();
  await page.getByRole("button", { name: "Jawab dikhao" }).click();
  await expect(page.getByText("Exclude karna hai")).toBeVisible();
  const apply = page.getByRole("link", { name: "Apply to my business" });
  await expect(apply).toHaveAttribute("href", /Shilajit/);
  expect((await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze()).violations).toEqual([]);
  await page.screenshot({ path: "test-results/flashcards.png", fullPage: true });
  await page.getByRole("button", { name: /^Theek/ }).click();
  await expect(page.getByText(`Purchase lookalike kab banta hai? ${tag}`)).toBeVisible();
});

test("meta funnel check flags a TOF ad set that doesn't exclude retargeted people", async ({ page }) => {
  await login(page);
  await page.goto(`/app/meta-audit?business=${bizId}`);
  const add = async (campaign: string, adset: string, stage: string, audience: string) => {
    await page.fill("#as-c", campaign);
    await page.fill("#as-a", adset);
    await page.selectOption("#as-f", stage);
    await page.selectOption("#as-t", audience);
    await page.getByRole("button", { name: "Add ad set" }).click();
    await expect(page.getByRole("status")).toContainText(/added/);
  };
  await add("TOF Shilajit", "Interest: fitness", "tof", "interest");
  await add("RT Shilajit", "VC 7 days", "mof", "rt_view_content");
  await expect(page.getByText("Top-of-funnel ad set doesn't exclude audiences you are retargeting")).toBeVisible();
  await expect(page.getByText(/From your lecture notes/).first()).toBeVisible();
  expect((await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze()).violations).toEqual([]);
  await page.screenshot({ path: "test-results/meta-audit.png", fullPage: true });
});
