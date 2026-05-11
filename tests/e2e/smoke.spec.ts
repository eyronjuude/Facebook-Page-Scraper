import { test, expect } from "@playwright/test";

// Smoke test: the root path redirects unauthenticated users to /login and
// the login form is rendered. Real auth flow requires a seeded DB so we keep
// this minimal — full e2e is gated behind a separate fixture pipeline.
test("login page renders", async ({ page }) => {
  await page.goto("/login");
  await expect(page.getByRole("heading", { name: /Brand Discovery Console/i })).toBeVisible();
  await expect(page.getByLabel("Email")).toBeVisible();
  await expect(page.getByLabel("Password")).toBeVisible();
});

test("unauthenticated /app/queue redirects to /login", async ({ page }) => {
  await page.goto("/app/queue");
  await expect(page).toHaveURL(/\/login/);
});
