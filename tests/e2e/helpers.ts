import { config } from "dotenv";
import { expect, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";

config({ path: ".env.local", quiet: true });
export const FOUNDER = { email: process.env.SEED_ADMIN_EMAIL ?? "founder@chhatta.local", password: process.env.SEED_ADMIN_PASSWORD ?? "LocalDev-Only-2026" };
export const service = () => createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });

export async function login(page: Page, who = FOUNDER) {
  await page.goto("/login");
  await page.fill("#email", who.email);
  await page.fill("#password", who.password);
  await page.getByRole("button", { name: /log in|sign in/i }).click();
  await expect(page).toHaveURL(/\/app/, { timeout: 30_000 });
}
