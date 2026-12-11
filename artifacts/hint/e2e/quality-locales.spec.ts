import { test, expect, type Page } from "./fixtures";
import { CLOSED_ROOMS_REASON, CLOSED_ROOMS_SHOWN } from "./closedRooms";

async function inFront(page: Page, testId: string) {
  const control = page.getByTestId(testId);
  // A fully visible element can still sit beneath fixed app navigation. Settle
  // layout, then make the same centering scroll a person can make in the page.
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all(document.getAnimations().filter(animation => Number.isFinite(Number(animation.effect?.getTiming().iterations))).map(animation => animation.finished.catch(() => {})));
  });
  await control.evaluate(element => element.scrollIntoView({ block: "center", behavior: "instant" }));
  await expect(control).toBeInViewport();
  await expect.poll(() => control.evaluate(element => {
    const box = element.getBoundingClientRect();
    const front = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
    return front === element || element.contains(front);
  })).toBe(true);
}

for (const [locale, theme] of [["ja", "bright"], ["ko", "dark"]]) {
  test(`${locale} ${theme}: a pending document navigation defers the old Daily retry`, async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", error => errors.push(error.message));
    await page.addInitScript(({ locale, theme }) => {
      localStorage.setItem("hint_onboarding_complete_v3", "1");
      localStorage.setItem("hint-language", locale);
      localStorage.setItem("hint-theme", theme);
      localStorage.setItem("hint.preferences.v1", JSON.stringify({ reduceMotion: false, soundAndHaptics: false }));
    }, { locale, theme });
    await page.route("**/api/profile**", route => route.fulfill({ json: null }));
    let requests = 0;
    await page.route("**/api/reading-days?**", route => {
      requests++;
      return route.fulfill({ status: 503, json: { error: "Isolated calendar unavailable" } });
    });
    const first = page.waitForResponse(response => response.url().includes("/api/reading-days"));
    await page.goto("/app/daily?hintPreview=embedded");
    await first;
    let release!: () => void, entered!: () => void;
    const held = new Promise<void>(resolve => { release = resolve; });
    const navigationStarted = new Promise<void>(resolve => { entered = resolve; });
    await page.route("**/app/astrology?**", async route => { entered(); await held; await route.continue(); });
    const navigation = page.goto("/app/astrology?tab=signs&hintPreview=embedded");
    try {
      await navigationStarted;
      // Deliberately keep the replacement document pending across the existing
      // 1-second retry deadline. The old document must not attempt fetch.
      await page.evaluate(() => new Promise(resolve => setTimeout(resolve, 1600)));
      expect(requests).toBe(1);
      expect(errors).toEqual([]);
    } finally { release(); await navigation; }
    await expect(page.getByRole("heading").first()).toBeVisible();
    expect(errors).toEqual([]);
  });

  test(`${locale} ${theme}: Daily keeps its retry when document navigation returns no content`, async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", error => errors.push(error.message));
    await page.addInitScript(({ locale, theme }) => {
      localStorage.setItem("hint_onboarding_complete_v3", "1");
      localStorage.setItem("hint-language", locale);
      localStorage.setItem("hint-theme", theme);
    }, { locale, theme });
    await page.route("**/api/profile**", route => route.fulfill({ json: null }));
    let requests = 0;
    await page.route("**/api/reading-days?**", route => route.fulfill(++requests === 1
      ? { status: 503, json: { error: "Isolated calendar unavailable" } }
      : { json: ["2026-12-03"] }));
    const first = page.waitForResponse(response => response.url().includes("/api/reading-days"));
    await page.goto("/app/daily?hintPreview=embedded");
    await first;
    const successfulRetry = page.waitForResponse(response => response.url().includes("/api/reading-days") && response.status() === 200);
    await page.route("**/app/astrology?**", async route => {
      // Keep the same visible document and focus after the browser began leaving.
      await new Promise(resolve => setTimeout(resolve, 200));
      await route.fulfill({ status: 204 });
    });
    await page.goto("/app/astrology?tab=signs&hintPreview=embedded").catch(error => {
      expect(String(error)).toMatch(/aborted|ERR_ABORTED/i);
    });
    expect(await (await successfulRetry).json()).toEqual(["2026-12-03"]);
    expect(requests).toBe(2);
    await expect(page).toHaveURL(/\/app\/daily\?/);
    await expect(page.getByRole("heading").first()).toBeVisible();
    expect(errors).toEqual([]);
  });
}

for (const locale of ["en", "zh", "es", "ja", "ko"]) for (const theme of ["bright", "dark"]) for (const reducedMotion of [false, true]) for (const systemReduced of [false, true]) {
  test(`${locale} ${theme} appMotion=${reducedMotion} systemMotion=${systemReduced}: quiz edit, preview and mobile layout`, async ({ page }, info) => {
    test.skip(!CLOSED_ROOMS_SHOWN, CLOSED_ROOMS_REASON);
    const errors: string[] = [];
    page.on("pageerror", error => errors.push(error.message));
    await page.addInitScript(({ locale, theme, reducedMotion }) => {
      localStorage.setItem("hint_onboarding_complete_v3", "1");
      localStorage.setItem("hint-language", locale);
      localStorage.setItem("hint-theme", theme);
      localStorage.setItem("hint.preferences.v1", JSON.stringify({ reduceMotion: reducedMotion, soundAndHaptics: false }));
    }, { locale, theme, reducedMotion });
    await page.emulateMedia({ reducedMotion: systemReduced ? "reduce" : "no-preference" });
    await page.route("**/api/**", route => route.fulfill({ status: 503, json: { error: "Isolated fixture" } }));
    await page.route("**/api/profile**", route => route.fulfill({ json: null }));
    await page.goto("/app/personalities?hintPreview=embedded");
    for (let i = 0; i < 6; i++) await page.getByTestId("personality-option").first().click();
    await page.getByTestId("personality-edit").click();
    await page.getByTestId("personality-option").nth(1).click();
    for (let i = 1; i < 6; i++) await page.getByTestId("personality-option").first().click();
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem(`hint_personality_progress_v3:${encodeURIComponent(localStorage.getItem("hint_anon_id")!)}`)!).answers[0])).toBe("delulu");
    await inFront(page, "personality-share");
    await page.screenshot({ path: info.outputPath("personality-result.png") });
    await page.getByTestId("personality-share").click();
    await expect(page.getByRole("dialog").locator("img")).toBeVisible();
    await inFront(page, "personality-download");
    await page.screenshot({ path: info.outputPath("personality-preview.png") });
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).not.toBeVisible();
    for (const route of ["/app/profile", "/app/daily", "/app/astrology?tab=signs"]) {
      await page.goto(`${route}${route.includes("?") ? "&" : "?"}hintPreview=embedded`);
      await expect(page.getByRole("heading").first()).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
      await page.evaluate(async () => { await Promise.all(document.getAnimations().filter(animation => Number.isFinite(Number(animation.effect?.getTiming().iterations))).map(animation => animation.finished.catch(() => {}))); });
      await page.evaluate(async () => {
        document.querySelectorAll<HTMLElement>(".hint-app-scroll, .overflow-y-auto").forEach(element => element.scrollTo({ top: element.scrollHeight, behavior: "instant" }));
        await new Promise(requestAnimationFrame); await new Promise(requestAnimationFrame);
      });
      expect(await page.locator(".hint-app-scroll").last().evaluate(element => element.scrollHeight - element.scrollTop - element.clientHeight)).toBeLessThanOrEqual(2);
      if (locale !== "en" && route.includes("astrology")) await expect(page.locator("body")).not.toContainText("A sign is one part of a chart");
      // Artifact uploads reject "?" and other URL characters in file names.
      await page.screenshot({ path: info.outputPath(`${route.split("/").pop()!.replace(/[^a-z0-9-]/gi, "-")}-bottom.png`) });
    }
    expect(errors).toEqual([]);
  });
}
