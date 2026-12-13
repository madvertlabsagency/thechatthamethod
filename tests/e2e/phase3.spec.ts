import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { randomUUID } from "node:crypto";
import { FOUNDER, login, service } from "./helpers";

const tag = randomUUID().slice(0, 6);
let bizId = "";

test.beforeAll(async () => {
  const svc = service();
  const { data: users } = await svc.auth.admin.listUsers();
  const founder = users.users.find((u) => u.email?.toLowerCase() === FOUNDER.email.toLowerCase())!;
  const { data: prof } = await svc.from("profiles").select("active_organization_id").eq("id", founder.id).single();
  const { data: biz } = await svc.from("businesses").insert({ organization_id: prof!.active_organization_id, brand_name: `Phase3 Store ${tag}`, currency: "PKR", created_by: founder.id }).select("id").single();
  bizId = biz!.id;
});
test.afterAll(async () => { await service().from("businesses").delete().eq("id", bizId); });

test("analytics: save a day, then briefing and war room work on it", async ({ page }) => {
  await login(page);
  await page.goto(`/app/analytics?business=${bizId}`);
  await page.fill("#m-revenue", "25000");
  await page.fill("#m-orders", "10");
  await page.fill("#m-ad_spend", "8000");
  await page.getByRole("button", { name: "Save day" }).click();
  await expect(page.getByRole("status")).toContainText(/Saved/);
  await page.reload();
  await expect(page.getByText(/days have data/)).toBeVisible();
  expect((await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze()).violations).toEqual([]);

  await page.goto(`/app/briefing?business=${bizId}`);
  await page.getByRole("button", { name: "Generate today's briefing" }).click();
  await expect(page.getByRole("status")).toContainText(/Briefing updated/);
  await page.reload();
  await expect(page.getByText(/Report for/)).toBeVisible();

  await page.goto(`/app/war-room?business=${bizId}`);
  await expect(page.getByRole("heading", { name: "Business War Room" })).toBeVisible();
  await expect(page.getByText("Monitoring rules")).toBeVisible();
  expect((await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze()).violations).toEqual([]);
});

test("simulator computes and saves a scenario; tasks and experiments can be added", async ({ page }) => {
  await login(page);
  await page.goto(`/app/simulators/break-even-roas?business=${bizId}`);
  await expect(page.getByText("Break-even ROAS").last()).toBeVisible();
  await page.fill("#c-title", `Scenario ${tag}`);
  await page.getByRole("button", { name: "Save scenario" }).click();
  await expect(page.getByRole("status")).toContainText(/saved/);

  await page.goto(`/app/actions?business=${bizId}`);
  await page.fill("#t-title", `Check refunds ${tag}`);
  await page.getByRole("button", { name: "Add" }).click();
  await expect(page.getByText(`Check refunds ${tag}`)).toBeVisible();

  await page.goto(`/app/experiments?business=${bizId}`);
  await page.fill("#e-title", `Bundle test ${tag}`);
  await page.getByRole("button", { name: "Plan experiment" }).click();
  await expect(page.getByText(`Bundle test ${tag}`)).toBeVisible();

  for (const p of ["/app/orders", "/app/opportunities", "/app/notifications", "/app"]) {
    await page.goto(`${p}?business=${bizId}`);
    await expect(page.locator("h1").first()).toBeVisible();
  }
});
