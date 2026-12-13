import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test("marketing site renders all sections with honest labels", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  for (const id of ["demo", "how", "principles", "intelligence", "academy", "decisions", "monitoring", "journeys", "about", "faq"]) {
    await expect(page.locator(`#${id}`)).toBeVisible();
  }
  await expect(page.getByText("Scripted sample, not a live AI response")).toBeVisible();
  await expect(page.getByText("Fictional demo data")).toBeVisible();
  await expect(page.getByRole("link", { name: "Start a Conversation" })).toBeVisible();
});

test("break-even calculator is live and deterministic", async ({ page }) => {
  await page.goto("/#intelligence");
  const form = page.getByRole("form", { name: /unit economics/i });
  await form.getByLabel("Selling price").fill("40");
  await form.getByLabel("Product cost").fill("10");
  await form.getByLabel("Shipping & fulfilment").fill("10");
  await form.getByLabel("Payment fee %").fill("0");
  await form.getByLabel("Return rate %").fill("0");
  await expect(page.locator("#intelligence")).toContainText("$20.00");
  await expect(page.locator("#intelligence dd").filter({ hasText: /^2$/ })).toBeVisible();
});

test("legal pages exist", async ({ page }) => {
  for (const [path, h] of [["/privacy", "Privacy Policy"], ["/terms", "Terms of Use"], ["/ai-disclosure", "AI Disclosure"]]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1, name: h })).toBeVisible();
  }
});

test("signup is invite-only by default and the waitlist works", async ({ page }) => {
  await page.goto("/signup");
  await expect(page.getByText(/invite-only/i).first()).toBeVisible();
  await page.goto("/waitlist");
  await page.getByLabel(/email/i).fill(`e2e-${Date.now()}@test.local`);
  await page.getByRole("button", { name: /waitlist|join/i }).click();
  await expect(page.getByRole("status")).toContainText(/waitlist/i);
});

test("protected areas redirect to login", async ({ page }) => {
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/login\?next=%2Fadmin/);
});

for (const path of ["/", "/login", "/waitlist", "/ai-disclosure"]) {
  test(`no serious accessibility violations on ${path}`, async ({ page }) => {
    // Entrance animations fade text in; measure contrast on the settled page (the app honours reduced motion).
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto(path);
    const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
    const serious = r.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
    expect(serious.map((v) => `${v.id}: ${v.nodes.length} nodes — ${v.nodes[0]?.target}`)).toEqual([]);
  });
}
