import { expect, test } from "@playwright/test";
import { login } from "./helpers";

for (const path of ["/", "/login", "/privacy"]) {
  test(`no horizontal overflow on ${path} (mobile)`, async ({ page }) => {
    await page.goto(path);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  });
}

test("app shell works on mobile with a drawer", async ({ page }) => {
  await login(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  await page.getByRole("button", { name: "Open navigation" }).first().click();
  await expect(page.getByRole("link", { name: /My Businesses/ })).toBeVisible();
});
