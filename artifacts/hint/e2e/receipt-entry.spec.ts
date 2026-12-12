import { expect, test } from "@playwright/test";

test("a shared receipt leads to a usable download page without creating a session", async ({ page }) => {
  const requests: string[] = [];
  await page.route("**/api/**", route => {
    requests.push(new URL(route.request().url()).pathname);
    return route.abort();
  });
  await page.goto("/download");
  const landing = page.getByTestId("download-landing");
  await expect(landing.getByRole("heading")).toBeVisible();
  await expect(landing.getByRole("link", { name: "Privacy" })).toBeVisible();
  await expect(landing.getByRole("link", { name: "Terms" })).toBeVisible();
  await expect(landing.getByText(/private testing|Get Hint for iPhone/)).toBeVisible();
  await expect(page.getByTestId("tester-invite")).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(requests).toEqual([]);
});
