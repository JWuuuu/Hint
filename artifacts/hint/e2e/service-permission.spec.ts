import { test, expect, type Page } from "./fixtures";

// Permission to share with the reading and chart services: asked before the
// app opens, declinable, and withdrawable from Profile.
const SHARED_SERVICE_PATHS = /\/api\/(tarot|hint|astro|ai|astrology|speech|transcribe|compatibility\/invite\/[^/]+\/complete)(\/|$)/;

async function newReader(page: Page) {
  await page.addInitScript(() => {
    if (localStorage.getItem("permission-spec-seeded")) return;
    localStorage.setItem("permission-spec-seeded", "1");
    localStorage.setItem("hint_e2e_ask_permission", "1");
    localStorage.setItem("hint_anon_id", "permission-fictional-reader");
    localStorage.setItem("hint_onboarding_complete_v3", "1");
    localStorage.setItem("hint_launch_seen_v2", "1");
    localStorage.setItem("hint-language", "en");
    localStorage.setItem("hint.preferences.v1", JSON.stringify({ reduceMotion: true, soundAndHaptics: false }));
  });
  await page.route("**/api/profile**", route => route.fulfill({ status: 404, json: { error: "PROFILE_NOT_FOUND" } }));
}

async function tappable(page: Page, testId: string) {
  const control = page.getByTestId(testId);
  await expect(control).toBeVisible();
  const box = (await control.boundingBox())!;
  expect(box.height, `${testId} height`).toBeGreaterThanOrEqual(44);
  expect(box.width, `${testId} width`).toBeGreaterThanOrEqual(44);
  expect(box.y + box.height, `${testId} is on the first screen`).toBeLessThanOrEqual(page.viewportSize()!.height);
  expect(await control.evaluate(element => {
    const r = element.getBoundingClientRect();
    return element.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
  }), `${testId} is not covered`).toBe(true);
}

test("a new reader is asked before anything opens, can decline into Profile, and enters after agreeing", async ({ page }) => {
  const sharedCalls: string[] = [];
  page.on("request", request => { if (SHARED_SERVICE_PATHS.test(new URL(request.url()).pathname)) sharedCalls.push(request.url()); });
  await newReader(page);
  await page.goto("/app?hintPreview=embedded");

  const permission = page.getByTestId("service-consent");
  await expect(permission.getByRole("heading", { level: 1, name: "Before Hint reads for you" })).toBeFocused();
  await expect(permission).toContainText("OpenAI");
  await expect(permission).toContainText("AstrologyAPI");
  await expect(permission.getByRole("link", { name: "Privacy Policy" })).toHaveAttribute("href", /\/privacy$/);
  // The app and its navigation stay closed behind the question, and both answers are on the first screen.
  await expect(page.locator("[data-app-tabbar]")).toHaveCount(0);
  await expect(page.locator(".reference-home-crisp")).toHaveCount(0);
  await tappable(page, "button-consent-agree");
  await tappable(page, "button-consent-later");

  // Declining opens Profile, with its navigation; every other page asks again.
  await page.getByTestId("button-consent-later").click();
  await expect(page).toHaveURL(/\/app\/profile$/);
  await expect(page.locator(".me-heading h1")).toHaveText("Profile");
  // Settings, behind the gear, is open too: it is where the choice is shown and changed.
  await page.getByTestId("link-open-settings").click();
  await expect(page).toHaveURL(/\/app\/profile\/settings$/);
  await expect(page.getByTestId("button-open-services").locator('[role="status"]')).toHaveText("Not allowed");
  await page.locator(".me-settings-page > .me-back").click();
  await expect(page).toHaveURL(/\/app\/profile$/);
  const dock = page.getByRole("navigation", { name: "Main navigation", exact: true });
  await dock.getByRole("link", { name: "Today", exact: true }).click();
  await expect(permission).toBeVisible();
  await expect(page.locator("[data-app-tabbar]")).toHaveCount(0);
  expect(sharedCalls, "Nothing reaches the reading or chart services before permission").toEqual([]);

  // Agreeing opens the page that was asked for, and the choice survives a reload.
  await page.getByTestId("button-consent-agree").click();
  await expect(permission).toHaveCount(0);
  await expect(page.locator(".reference-home-crisp")).toBeVisible();
  await expect(dock).toBeVisible();
  await page.reload();
  await expect(page.locator(".reference-home-crisp")).toBeVisible();
  await expect(permission).toHaveCount(0);
});

test("withdrawing permission in Profile closes the app behind the question again", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("hint_anon_id", "permission-fictional-reader");
    localStorage.setItem("hint_onboarding_complete_v3", "1");
    localStorage.setItem("hint_launch_seen_v2", "1");
    localStorage.setItem("hint-language", "en");
    localStorage.setItem("hint.preferences.v1", JSON.stringify({ reduceMotion: true, soundAndHaptics: false }));
  });
  await page.route("**/api/profile**", route => route.fulfill({ status: 404, json: { error: "PROFILE_NOT_FOUND" } }));
  await page.goto("/app/profile/settings?hintPreview=embedded");
  const row = page.getByTestId("button-open-services");
  await expect(row.locator('[role="status"]')).toHaveText("Allowed");
  await row.click();
  await expect(page.locator("#me-services-heading")).toBeFocused();
  await page.getByRole("button", { name: "Withdraw permission", exact: true }).click();
  // Keeping it changes nothing.
  await page.getByRole("button", { name: "Keep allowed", exact: true }).click();
  await expect(page.locator(".me-choice-state strong")).toHaveText("Allowed");
  await page.getByRole("button", { name: "Withdraw permission", exact: true }).click();
  await page.getByTestId("button-confirm-withdraw").click();
  await expect(page.locator(".me-choice-state strong")).toHaveText("Not allowed");
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("hint_service_consent_v1")!).granted)).toBe(false);
  // No server here: the withdrawal waits for this profile, and the page says its Together invitations are not closed yet.
  expect(await page.evaluate(() => localStorage.getItem("hint_invite_withdrawal_v2:permission-fictional-reader"))).toBe("1");
  await expect(page.locator(".me-choice [role=\"alert\"]")).toContainText("Together invitations");

  await page.locator(".me-back").click();
  await expect(row.locator('[role="status"]')).toHaveText("Not allowed");
  await page.getByRole("navigation", { name: "Main navigation", exact: true }).getByRole("link", { name: "Daily", exact: true }).click();
  await expect(page.getByTestId("service-consent")).toBeVisible();
  // Profile lets the reader allow it again without going through the question.
  await page.getByTestId("button-consent-later").click();
  await page.getByTestId("link-open-settings").click();
  await page.getByTestId("button-open-services").click();
  await page.getByTestId("button-allow-services").click();
  await expect(page.locator(".me-choice-state strong")).toHaveText("Allowed");
});

test("the old sign-in addresses go on to Profile without the question", async ({ page }) => {
  await newReader(page);
  for (const address of ["/app/login", "/app/signup", "/login"]) {
    await page.goto(`${address}?hintPreview=embedded`);
    await expect(page).toHaveURL(/\/app\/profile(\?|$)/);
    await expect(page.getByTestId("service-consent")).toHaveCount(0);
  }
});

for (const language of ["zh", "es", "ja", "ko"]) {
  test(`${language}: both answers to the permission question fit on the first screen`, async ({ page }) => {
    await newReader(page);
    await page.addInitScript(value => localStorage.setItem("hint-language", value), language);
    await page.goto("/app?hintPreview=embedded");
    await expect(page.getByTestId("service-consent")).toBeVisible();
    await tappable(page, "button-consent-agree");
    await tappable(page, "button-consent-later");
    expect(await page.locator(".hint-consent .hint-onboarding-scroll").evaluate(node => node.scrollHeight - node.clientHeight)).toBeLessThanOrEqual(1);
  });
}
