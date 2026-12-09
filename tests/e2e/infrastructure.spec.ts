import { expect, test } from "@playwright/test";

test("the built infrastructure placeholder loads", async ({ page }) => {
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Culture générale" }),
  ).toBeVisible();
  await expect(page.getByText("Infrastructure de développement")).toBeVisible();
});
