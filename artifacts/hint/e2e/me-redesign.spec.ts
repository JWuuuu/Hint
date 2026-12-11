import { expect, test, type Locator, type Page, type TestInfo } from "./fixtures";
import { openRooms } from "./closedRooms";
import { ME_COPY } from "../src/modules/me/meCopy";
import { QUALITY_COPY } from "../src/lib/qualityCopy";
import { SERVICE_CONSENT_COPY } from "../src/lib/serviceConsentCopy";

type Language = keyof typeof ME_COPY;
const languages: Language[] = ["en", "zh", "es", "ja", "ko"];
const owner = "me-redesign-fictional-owner";
const profile = {
  anonId: owner, name: "Alexandra — fictional reader", birthDate: "1995-05-15", birthTime: "10:20",
  birthPlace: "Chicago, Illinois, United States", latitude: 41.87, longitude: -87.62,
  timezone: "America/Chicago", timezoneOffset: -5,
  createdAt: "2026-09-01T00:00:00Z", updatedAt: "2026-09-01T00:00:00Z",
};

async function seed(page: Page, language: Language = "en", theme = "bright", details = profile) {
  await page.addInitScript(({ language, theme, owner, details }) => {
    // Keep the modified fictional profile and settings on reload; never seed real data.
    if (localStorage.getItem("me-redesign-fixture-seeded")) return;
    localStorage.setItem("me-redesign-fixture-seeded", "1");
    localStorage.setItem("hint_anon_id", owner);
    localStorage.setItem("hint_onboarding_complete_v3", "1");
    localStorage.setItem("hint_launch_seen_v2", "1");
    localStorage.setItem("hint-language", language);
    localStorage.setItem("hint-theme", theme);
    localStorage.setItem("hint.preferences.v1", JSON.stringify({ reduceMotion: false, soundAndHaptics: false }));
    localStorage.setItem(`hint_profile_v2_${owner}`, JSON.stringify(details));
    localStorage.setItem(`hint_device_session_v1:${owner}`, JSON.stringify({ token: "isolated-fixture-token-000000000000000000000000000000", ownerId: "isolated-server-owner", expiresAt: "2099-01-01T00:00:00Z" }));
  }, { language, theme, owner, details });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  // fixtures.ts also blocks every unmocked API for this isolated context.
  await page.route("**/api/profile**", route => route.fulfill({ json: details }));
}

async function settle(page: Page) {
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.allSettled(document.getAnimations().filter(animation => Number.isFinite(animation.effect?.getComputedTiming().iterations ?? Infinity)).map(animation => animation.finished));
  });
}

async function reachable(control: Locator) {
  await expect(control).toBeVisible();
  await control.evaluate(element => element.scrollIntoView({ block: "center", behavior: "instant" }));
  const metrics = await control.evaluate(element => {
    const rect = element.getBoundingClientRect();
    const points = [[rect.x + rect.width / 2, rect.y + rect.height / 2], [rect.x + 4, rect.y + rect.height / 2], [rect.right - 4, rect.y + rect.height / 2], [rect.x + rect.width / 2, rect.top + 4], [rect.x + rect.width / 2, rect.bottom - 4]];
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
    let node: Node | null; let outside = false;
    while ((node = walker.nextNode())) {
      if (!node.textContent?.trim()) continue;
      const range = document.createRange(); range.selectNode(node);
      outside ||= [...range.getClientRects()].some(line => line.left < rect.left - 1 || line.right > rect.right + 1 || line.top < rect.top - 1 || line.bottom > rect.bottom + 1);
    }
    return { width: rect.width, height: rect.height, hit: points.every(([x, y]) => element.contains(document.elementFromPoint(x, y))), outside };
  });
  expect(metrics.width, "Touch target width").toBeGreaterThanOrEqual(44);
  expect(metrics.height, "Touch target height").toBeGreaterThanOrEqual(44);
  expect(metrics.hit, "Control center and edge centers remain actionable").toBe(true);
  expect(metrics.outside, "Complete control text stays inside its hitbox").toBe(false);
}

async function assertContentWidth(page: Page) {
  const overflow = await page.locator(".me-page").evaluate(root => {
    const outer = root.getBoundingClientRect();
    return [...root.querySelectorAll<HTMLElement>("h1,h2,h3,p,dt,dd,.me-link-copy,.me-row-copy,.me-setting-label,summary,button,a")]
      .filter(element => element.getClientRects().length)
      .flatMap(element => {
        const rect = element.getBoundingClientRect();
        const range = document.createRange(); range.selectNodeContents(element);
        // scrollWidth includes the clipped, invisible sparkle pseudo-element.
        // DOM ranges measure actual content, so check it against both its own
        // control/text container and the phone frame instead of that decoration.
        const textOutside = [...range.getClientRects()].some(line =>
          line.left < outer.left - 1 || line.right > outer.right + 1 ||
          line.left < rect.left - 1 || line.right > rect.right + 1);
        return rect.left < outer.left - 1 || rect.right > outer.right + 1 || textOutside
          ? [{ text: element.textContent?.trim().slice(0, 90), width: rect.width, contentOutside: textOutside }] : [];
      });
  });
  expect(overflow, "No visible text or controls exceed the phone content frame").toEqual([]);
}

/** Profile ends with its last place; Settings ends with the sign-off. */
const LAST = { profile: ".me-sky-places li:last-child a", settings: ".me-footer .me-signoff" } as const;

async function capturePositions(page: Page, info: TestInfo, label: string, where: keyof typeof LAST = "settings") {
  const scroll = page.locator(".hint-app-scroll").last();
  for (const [position, fraction] of [["top", 0], ["middle", .5], ["bottom", 1]] as const) {
    await scroll.evaluate((element, fraction) => { element.scrollTop = (element.scrollHeight - element.clientHeight) * fraction; }, fraction);
    await settle(page);
    await page.screenshot({ path: info.outputPath(`${label}-${position}.png`) });
  }
  // Help now uses separate full-width rows, followed by the sign-off. At 200%
  // text the entire help group can exceed a viewport; each link is checked by
  // expandDeviceAndHelp, and the actual final content must clear the dock.
  const last = await page.locator(LAST[where]).boundingBox();
  const dock = await page.locator("[data-app-tabbar]").boundingBox();
  expect(last, "Last page content exists").not.toBeNull();
  expect(last!.y, "The final row is inside the reachable scroll viewport").toBeGreaterThanOrEqual(0);
  expect(last!.y + last!.height, "The complete final row clears the navigation").toBeLessThanOrEqual(dock?.y ?? page.viewportSize()!.height);
}

/** Profile to Settings through the gear. */
async function openSettings(page: Page, language: Language) {
  const gear = page.getByTestId("link-open-settings");
  await reachable(gear); await gear.click();
  await expect(page).toHaveURL(/\/app\/profile\/settings/);
  await expect(page.locator("#me-settings-heading")).toHaveText(ME_COPY[language].settings);
}

/** Settings back to Profile. */
async function backToProfile(page: Page, language: Language) {
  const back = page.locator(".me-settings-page > .me-back");
  await reachable(back); await back.click();
  await expect(page).toHaveURL(/\/app\/profile(\?|$)/);
  await expect(page.locator(".me-heading h1")).toHaveText(ME_COPY[language].title);
}

/** Where the details are kept is reported on Settings: look there, then come back. */
async function expectSaved(page: Page, status: "synced" | "local", text?: string) {
  await openSettings(page, "en");
  await expect(saveStatus(page)).toHaveAttribute("data-status", status);
  if (text) await expect(saveStatus(page)).toHaveText(text);
  await backToProfile(page, "en");
}

async function expandDeviceAndHelp(page: Page, language: Language) {
  const copy = ME_COPY[language];
  // Device plumbing (local profiles, beta note) lives one step away from the personal page.
  const storage = page.getByTestId("button-open-storage");
  await reachable(storage); await storage.click();
  await expect(page.locator("#me-storage-heading")).toHaveText(copy.device);
  const localProfiles = page.locator(".me-device-content > details").filter({ has: page.locator("summary").filter({ hasText: QUALITY_COPY[language]["quality.localProfiles"] }) });
  await reachable(localProfiles.locator("summary"));
  await localProfiles.locator("summary").click();
  await reachable(localProfiles.getByRole("button", { name: QUALITY_COPY[language]["quality.newLocalProfile"], exact: true }));
  await expect(page.locator(".me-beta-note")).toHaveText(copy.beta);

  // The sign-in preview is left out of the build, so nothing here leads to it.
  await expect(page.locator(".me-access")).toHaveCount(0);
  await expect(page.locator('.me-storage-page a[href*="/login"], .me-storage-page a[href*="/signup"]')).toHaveCount(0);
  const back = page.locator(".me-back");
  await reachable(back); await back.click();
  await expect(page.locator(".me-heading h1")).toHaveText(copy.settings);

  // The sharing choice has its own page: both services, the state, and one control to change it.
  const services = page.getByTestId("button-open-services");
  await reachable(services); await expect(services.locator('[role="status"]')).toHaveText(SERVICE_CONSENT_COPY[language].allowed);
  await services.click();
  await expect(page.locator("#me-services-heading")).toHaveText(SERVICE_CONSENT_COPY[language].label);
  await expect(page.locator(".me-service")).toHaveCount(2);
  await reachable(page.locator(".me-choice-action button"));
  await reachable(page.locator(".me-back")); await page.locator(".me-back").click();
  await expect(page.locator(".me-heading h1")).toHaveText(copy.settings);

  const history = page.locator(".me-data-disclosure");
  await expect(history).not.toHaveAttribute("open", "");
  await reachable(history.locator("summary")); await history.locator("summary").click();
  const clear = page.getByTestId("button-clear-history");
  await reachable(clear); await expect(clear).toContainText(copy.clearDetail);
  // Clearing is asked about inside the page; the answer that keeps everything closes the question.
  await clear.click();
  const keep = page.locator(".me-confirm .me-secondary");
  await reachable(page.getByTestId("button-confirm-clear-history")); await reachable(keep);
  await keep.click();
  await expect(page.locator(".me-confirm")).toHaveCount(0);
  await expect(clear).toBeFocused();

  // Help links are always listed now; there is no disclosure to open.
  const help = page.locator(".me-help");
  for (const route of ["about", "contact", "privacy", "terms", "disclaimer"]) {
    const link = help.locator(`a[href$="/${route}"]`);
    await reachable(link); await expect(link).not.toBeEmpty();
  }
}

/** The profile's save state sits on the device row in Settings. */
const saveStatus = (page: Page) => page.locator('[data-testid="button-open-storage"] [role="status"]');

// Ten locale/theme definitions run on both configured phone projects: 20 combinations.
for (const language of languages) for (const theme of ["bright", "dark"]) {
  test(`Me redesign ${language} ${theme}: layout, preferences and disclosures`, async ({ page }, info) => {
    test.setTimeout(90_000);
    await seed(page, language, theme);
    const errors: string[] = []; page.on("pageerror", error => errors.push(error.message));
    const copy = ME_COPY[language];
    await page.goto("/app/me?hintPreview=embedded");
    await expect(page).toHaveURL(/\/app\/profile/);
    await expect(page.locator(".me-heading h1")).toHaveText(copy.title);
    await expect(page.locator("#me-sky-name")).toHaveText(profile.name);
    await expect(page.locator(".me-sky-born span").last()).toHaveText(profile.birthPlace);
    await settle(page);
    await capturePositions(page, info, `me-${language}-${theme}`, "profile");
    await reachable(page.getByTestId("button-edit-profile"));
    // Nothing on Profile is a boxed group, and the sign is drawn, never written.
    await expect(page.locator(".me-page :is(.me-group, .me-envelope, .me-surface)")).toHaveCount(0);
    await expect(page.locator(".me-medallion .me-constellation")).toHaveAttribute("data-sign", "taurus");
    const places = page.locator(".me-sky-places a");
    const placeLinks = openRooms(["/app/astrology?tab=chart", "/app/readings", "/app/collection"]);
    await expect(places).toHaveCount(placeLinks.length);
    for (const [index, href] of placeLinks.entries()) {
      await reachable(places.nth(index)); await expect(places.nth(index)).toHaveAttribute("href", new RegExp(href.replace("?", "\\?") + "$"));
    }
    // Their constellation (Taurus here) fills the page as real stars, with no thread to the portrait.
    await expect(page.locator(".me-sign")).toHaveAttribute("data-sign", "taurus");
    await expect(page.locator(".me-sign-star")).toHaveCount(12);
    await expect(page.locator(".me-thread-line")).toHaveCount(0);
    const clash = await page.evaluate(() => {
      // The letters themselves: each line of each text, not the blocks around them.
      const words: DOMRect[] = [];
      const walker = document.createTreeWalker(document.querySelector(".me-sky")!, NodeFilter.SHOW_TEXT);
      for (let text = walker.nextNode(); text; text = walker.nextNode()) {
        if (!text.nodeValue?.trim() || text.parentElement?.closest("svg")) continue;
        const range = document.createRange(); range.selectNodeContents(text); words.push(...range.getClientRects());
      }
      return [...document.querySelectorAll(".me-sign-place[data-shown] .me-sign-spark")].map(node => node.getBoundingClientRect())
        .filter(glow => words.some(word => glow.left < word.right && glow.right > word.left && glow.top < word.bottom && glow.bottom > word.top)).length;
    });
    expect(clash, "No shining star of the sign sits on any words").toBe(0);
    await assertContentWidth(page);
    await openSettings(page, language);

    const alternate = theme === "bright" ? "dark" : "bright";
    const themeButton = page.locator(`.me-theme-button[data-theme="${alternate}"]`);
    await reachable(themeButton); await themeButton.click();
    await expect(themeButton).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator(".me-page")).toHaveCSS("--me-ink", alternate === "dark" ? "#f3e9ed" : "#473542");
    await page.locator(`.me-theme-button[data-theme="${theme}"]`).click();

    const switches = page.locator(".me-preferences").getByRole("switch");
    await expect(switches).toHaveCount(2);
    for (const control of await switches.all()) { await reachable(control); await control.click(); await expect(control).toHaveAttribute("aria-checked", "true"); }
    await expect(page.locator(".me-page")).toHaveAttribute("data-reduced-motion", "true");
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem("hint.preferences.v1")!))).toMatchObject({ reduceMotion: true, soundAndHaptics: true });

    const languageButton = page.locator(".me-preferences").getByTestId("button-language-toggle");
    await reachable(languageButton); await languageButton.click();
    const menu = page.getByRole("listbox");
    await expect(menu).toBeVisible(); await expect(menu.getByRole("option")).toHaveCount(5);
    for (const option of await menu.getByRole("option").all()) { await expect(option).toBeInViewport(); await reachable(option); }
    await page.screenshot({ path: info.outputPath(`me-${language}-${theme}-languages.png`) });
    await page.keyboard.press("End"); await expect(menu.getByRole("option").last()).toBeFocused();
    await page.keyboard.press("Escape"); await expect(menu).toHaveCount(0); await expect(languageButton).toBeFocused();
    await languageButton.click(); await menu.locator('[aria-selected="true"]').click(); await expect(menu).toHaveCount(0);

    await expandDeviceAndHelp(page, language);
    await assertContentWidth(page);
    await capturePositions(page, info, `me-${language}-${theme}-expanded`);
    // These reversible settings survive a fresh mount without a profile/API mutation.
    await page.reload();
    await expect(page.locator("#me-settings-heading")).toHaveText(copy.settings);
    await expect(page.locator(".me-page")).toHaveAttribute("data-reduced-motion", "true");
    expect(await page.evaluate(() => localStorage.getItem("hint-language"))).toBe(language);
    await backToProfile(page, language);
    await expect(page.locator("#me-sky-name")).toHaveText(profile.name);
    expect(errors).toEqual([]);
  });
}

test("Me editor retains failed local saves, retries, and returns focus on cancel", async ({ page }, info) => {
  await seed(page);
  let saves = 0;
  await page.route("**/api/profile**", route => {
    if (route.request().method() === "POST") {
      saves++;
      return route.fulfill({ json: { ...profile, ...route.request().postDataJSON(), updatedAt: new Date().toISOString() } });
    }
    return route.fulfill({ json: profile });
  });
  await page.goto("/app/profile?hintPreview=embedded");
  const edit = page.getByTestId("button-edit-profile");
  await edit.click(); await expect(page.locator("#me-edit-heading")).toBeFocused();
  const name = page.getByTestId("input-name");
  await name.fill("Mira — a retained fictional edit");
  await page.getByTestId("input-birthdate").fill("20000229");
  await page.getByTestId("input-birthtime").fill("");
  await page.getByTestId("input-birthplace").fill("Wellington, Aotearoa New Zealand");
  await page.evaluate(() => {
    const original = Storage.prototype.setItem;
    (window as any).__restoreMeStorage = () => { Storage.prototype.setItem = original; };
    Storage.prototype.setItem = function (key: string, value: string) {
      if (key.startsWith("hint_birth_profile_v3:") || key.startsWith("hint_profile_v2_")) throw new DOMException("Isolated full storage", "QuotaExceededError");
      return original.call(this, key, value);
    };
  });
  const save = page.getByTestId("button-save-profile");
  await reachable(save); await save.click();
  await expect(page.getByRole("alert")).toContainText("Could not save your birth details");
  await expect(name).toHaveValue("Mira — a retained fictional edit");
  await expect(page.getByTestId("input-birthdate")).toHaveValue("2000-02-29");
  await expect(page.getByTestId("input-birthtime")).toHaveValue("");
  expect(saves, "Storage failure does not claim a server save").toBe(0);
  expect(await page.evaluate(owner => JSON.parse(localStorage.getItem(`hint_profile_v2_${owner}`)!).name, owner)).toBe(profile.name);
  await page.screenshot({ path: info.outputPath("me-edit-storage-failure.png") });

  await page.evaluate(() => (window as any).__restoreMeStorage());
  await save.click();
  await expect(page.locator("#me-sky-name")).toHaveText("Mira — a retained fictional edit");
  await expect(edit).toBeFocused(); expect(saves).toBe(1);
  await expectSaved(page, "synced");
  const saved = await page.evaluate(owner => JSON.parse(localStorage.getItem(`hint_profile_v2_${owner}`)!), owner);
  expect(saved.birthTime).toBeNull(); expect(saved.latitude).toBeNull(); expect(saved.longitude).toBeNull(); expect(saved.timezone).toBeNull();
  await edit.click(); await name.fill("Discard this unsaved edit");
  const cancel = page.getByRole("button", { name: "Cancel", exact: true });
  await reachable(cancel); await cancel.click();
  await expect(edit).toBeFocused(); await expect(page.locator("#me-sky-name")).toHaveText("Mira — a retained fictional edit");
  expect(saves).toBe(1);
  await page.reload(); await expect(page.locator("#me-sky-name")).toHaveText("Mira — a retained fictional edit");
  await edit.click(); await expect(page.getByTestId("input-birthtime")).toHaveValue("");
  await page.getByRole("button", { name: ME_COPY.en.back, exact: true }).click(); await expect(edit).toBeFocused();
});

test("Me editor identifies an offline save as local and keeps it after reload", async ({ page }) => {
  await seed(page);
  await page.route("**/api/profile**", route => route.fulfill({ status: 503, json: { error: "ISOLATED_OFFLINE" } }));
  await page.goto("/app/profile?hintPreview=embedded");
  await page.getByTestId("button-edit-profile").click();
  await page.getByTestId("input-name").fill("Mira — locally saved fictional reader");
  await page.getByTestId("button-save-profile").click();
  await expect(page.locator("#me-sky-name")).toHaveText("Mira — locally saved fictional reader");
  await expectSaved(page, "local", QUALITY_COPY.en["quality.savedLocal"]);
  await page.reload();
  await expect(page.locator("#me-sky-name")).toHaveText("Mira — locally saved fictional reader");
  await expectSaved(page, "local");
});

test("Me Spanish SE 200% text retains long names, places and expanded details", async ({ page }, info) => {
  test.skip(info.project.name !== "iphone-se", "200% text stress is targeted at the smaller phone; both sizes cover all locales and themes above.");
  test.setTimeout(90_000);
  const longName = "MaríaAlexandraFernándezDelValle".repeat(3);
  const longPlace = "San Cristóbal de las Casas, Chiapas — https://fictional.example/" + "longbirthplace".repeat(6);
  await seed(page, "es", "bright", { ...profile, name: longName, birthPlace: longPlace });
  await page.goto("/app/profile?hintPreview=embedded");
  await expect(page.locator("#me-sky-name")).toHaveText(longName); await settle(page);
  // Text-only web reflow: this is not a substitute for physical iOS Dynamic Type.
  const doubleText = () => page.locator(".me-page, [data-app-tabbar]").evaluateAll(roots => {
    const elements = roots.flatMap(root => [...root.querySelectorAll<HTMLElement>("p,h1,h2,h3,strong,span,summary,button,a,dt,dd,input")]).filter(element => !element.closest("svg") && !element.dataset.doubled);
    const sizes = elements.map(element => [element, parseFloat(getComputedStyle(element).fontSize)] as const);
    for (const [element, size] of sizes) { element.style.fontSize = `${size * 2}px`; element.dataset.doubled = "1"; }
  });
  await doubleText();
  await assertContentWidth(page);
  await capturePositions(page, info, "me-es-200text", "profile");
  await reachable(page.getByTestId("button-edit-profile"));
  for (const place of await page.locator(".me-sky-places a").all()) await reachable(place);
  await openSettings(page, "es");
  await doubleText();
  await expandDeviceAndHelp(page, "es");
  await doubleText();
  await assertContentWidth(page);
  await capturePositions(page, info, "me-es-200text-expanded");
  await backToProfile(page, "es");
  await expect(page.locator("#me-sky-name")).toHaveText(longName);
  await expect(page.locator(".me-sky-born span").last()).toHaveText(longPlace);
});

for (const reopen of [false, true]) {
  test(`Me delayed save preserves ${reopen ? "a reopened editor" : "newer input in the current editor"} and its focus`, async ({ page }) => {
    await seed(page);
    let releaseFirstSave!: () => void;
    const submittedNames: string[] = [];
    await page.route("**/api/profile**", async route => {
      if (route.request().method() !== "POST") return route.fulfill({ json: profile });
      const input = route.request().postDataJSON();
      submittedNames.push(input.name);
      if (submittedNames.length === 1) await new Promise<void>(resolve => { releaseFirstSave = resolve; });
      return route.fulfill({ json: { ...profile, ...input, updatedAt: new Date().toISOString() } });
    });
    await page.goto("/app/profile?hintPreview=embedded");
    const edit = page.getByTestId("button-edit-profile");
    const name = page.getByTestId("input-name");
    const save = page.getByTestId("button-save-profile");
    const firstName = "Mira — fictional submitted version A";
    const newerName = "Mira — fictional newer draft B";
    await edit.click(); await name.fill(firstName); await save.click();
    await expect.poll(() => Boolean(releaseFirstSave)).toBe(true);
    await expect(save).toBeDisabled();
    if (reopen) {
      await page.getByRole("button", { name: ME_COPY.en.back, exact: true }).click();
      await expect(page.locator("#me-sky-name")).toHaveText(firstName);
      await edit.click();
      await expect(page.locator("#me-edit-heading")).toBeFocused();
      await expect(name).toHaveValue(firstName);
    }
    await name.fill(newerName); await expect(name).toBeFocused();
    releaseFirstSave();
    // Enabled save proves the delayed mutation completed. Its completion must
    // neither dismiss this editor nor restore A over the newer unsaved B input.
    await expect(save).toBeEnabled();
    await expect(name).toHaveValue(newerName); await expect(name).toBeFocused();
    await expect(page.locator("#me-edit-heading")).toBeVisible();
    expect(submittedNames).toEqual([firstName]);
    expect(await page.evaluate(owner => JSON.parse(localStorage.getItem(`hint_profile_v2_${owner}`)!).name, owner)).toBe(firstName);
    await save.click();
    await expect(page.locator("#me-sky-name")).toHaveText(newerName);
    await expect(edit).toBeFocused();
    expect(submittedNames).toEqual([firstName, newerName]);
    await expectSaved(page, "synced");
    await page.reload(); await expect(page.locator("#me-sky-name")).toHaveText(newerName);
  });
}
