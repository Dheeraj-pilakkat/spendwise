import { expect, test } from "@playwright/test";

test.describe("SpendWise 100% Offline E2E Flows", () => {
  test("works completely locally in IndexedDB with zero online sync", async ({
    page,
    context,
  }) => {
    // 1. Landing page renders with Install button
    await page.goto("/");
    await expect(page.getByText("Take control of your money.")).toBeVisible();
    await expect(
      page.getByRole("button", { name: /Install App/i }).first()
    ).toBeVisible();

    // 2. Navigate to login and sign in with seeded Alex local demo account
    await page.goto("/login");
    await page.getByRole("button", { name: /Alex \(Pro \+ Family\)/i }).click();
    await page.getByRole("button", { name: /Sign in/i }).click();

    await expect(page).toHaveURL(/\/dashboard/, { timeout: 15_000 });
    await expect(page.getByText("Financial Overview")).toBeVisible();
    await expect(page.getByText("100% Offline")).toBeVisible();
    await expect(page.getByText("Across 3 active wallets")).toBeVisible({
      timeout: 10_000,
    });

    // Wait briefly for SW registration & route prefetching
    await page.waitForTimeout(1000);

    // 3. Simulate full browser offline mode — zero network access!
    await context.setOffline(true);

    // 4. Open Add Transaction modal and record a new expense offline
    await page.getByRole("button", { name: /Add Transaction/i }).click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await expect(page.locator("#tx-wallet")).not.toHaveValue("", {
      timeout: 5_000,
    });
    await page.locator("#tx-amount").fill("34.75");
    await page.locator("#tx-merchant").fill("Offline Espresso Bar");
    await page.getByRole("button", { name: /Save Transaction/i }).click();
    await expect(page.getByRole("dialog")).toBeHidden({ timeout: 10_000 });

    // 5. Verify it persists in IndexedDB and renders on Transactions page
    await page.getByRole("link", { name: /Transactions/i }).click();
    await expect(page.getByText("Offline Espresso Bar")).toBeVisible({
      timeout: 10_000,
    });

    // 6. Navigate across Budgets, Goals, Family, Analytics, Settings while offline
    await page.getByRole("link", { name: /Budgets/i }).click();
    await expect(page.getByText("Personal Groceries")).toBeVisible();

    await page.getByRole("link", { name: /Savings Goals/i }).click();
    await expect(page.getByText("Emergency Runway")).toBeVisible();

    await page.getByRole("link", { name: /Family/i }).click();
    await expect(page.getByText("Family Collaboration")).toBeVisible();

    await page.getByRole("link", { name: /Analytics & FX/i }).click();
    await expect(
      page.getByText("Offline Currency Converter & FX Rates")
    ).toBeVisible();

    await page.getByRole("link", { name: /Settings/i }).click();
    await expect(page.getByText("100% Offline IndexedDB")).toBeVisible();

    await context.setOffline(false);
  });

  test("redirects unauthenticated dashboard visit to login and unlocks cleanly on sign-in", async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => {
      if (m.type() === "error") errors.push(m.text());
    });

    await page.goto("/dashboard");
    await expect(page).toHaveURL(/\/login/, { timeout: 15_000 });

    await page.getByRole("button", { name: /Alex \(Pro \+ Family\)/i }).click();
    await page.getByRole("button", { name: /Sign in/i }).click();

    await expect(page).toHaveURL(/\/dashboard/, { timeout: 15_000 });
    await expect(page.getByText("Financial Overview")).toBeVisible();

    await page.getByTitle("Log out").click();
    await expect(page).toHaveURL(/\/login/, { timeout: 15_000 });

    await page.getByRole("button", { name: /System Admin/i }).click();
    await page.getByRole("button", { name: /Sign in/i }).click();
    await expect(page).toHaveURL(/\/dashboard/, { timeout: 15_000 });
    await expect(page.getByRole("link", { name: /System Admin/i })).toBeVisible();

    expect(errors).toEqual([]);
  });
});
