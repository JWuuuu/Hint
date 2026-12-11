import { mockDailyTarot } from "./daily-tarot-fixture";
import { test, expect } from "./fixtures";
import { CLOSED_ROOMS_SHOWN } from "./closedRooms";
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("hint_onboarding_complete_v3", "1");
    localStorage.setItem("hint-language", "en");
  });
  await page.route("**/api/**", route => route.fulfill({ status: 503, json: { error: "Isolated test" } }));
  await page.route("**/api/profile**", route => route.fulfill({ json: null }));
});
test("Daily failed notes survive date changes and reload, then retry saves", async ({ page }) => {
  await mockDailyTarot(page, { cardId: "0-fool", opened: true });
  let fail = true;
  const saved = new Map<string, string>();
  await page.route("**/api/daily-pull", route => {
    const data = route.request().postDataJSON();
    data.date ??= new Date().toISOString().slice(0, 10);
    if (route.request().method() === "PATCH") {
      if (fail) return route.fulfill({ status: 503, json: { error: "offline" } });
      saved.set(data.date, data.note);
    }
    return route.fulfill({ json: { anonId: data.anonId, pullDate: data.date, cardId: "0-fool", cardName: "The Fool", whisper: "A beginning", isFlipped: true, note: saved.get(data.date) ?? "", createdAt: new Date().toISOString() } });
  });
  await page.goto("/app/daily?hintPreview=embedded");
  await expect(page.getByRole("heading", { name: "The Fool", exact: true })).toBeVisible();
  const note = page.getByTestId("input-pull-note");
  await note.fill("My recoverable note");
  await note.blur();
  await expect(page.getByRole("button", { name: "Not saved. Retry saving" })).toBeVisible();
  await page.getByRole("button", { name: /^Next / }).click();
  await expect(note).toHaveValue("");
  await page.getByRole("button", { name: /^Previous / }).click();
  await expect(note).toHaveValue("My recoverable note");
  await page.reload();
  await expect(note).toHaveValue("My recoverable note");
  fail = false;
  await note.focus(); await note.blur();
  await expect.poll(() => [...saved.values()]).toContain("My recoverable note");
  await page.reload();
  await expect(note).toHaveValue("My recoverable note");
});
test("Ask failed question is still editable after reload", async ({ page }) => {
  await page.goto("/app/ask?hintPreview=embedded");
  const question = page.getByRole("textbox");
  await question.fill("How can I make room to rest?");
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await expect(page.getByRole("button", { name: "Retry", exact: true })).toBeVisible();
  await expect(question).toHaveValue("How can I make room to rest?");
  await page.reload();
  await expect(question).toHaveValue("How can I make room to rest?");
});

test("offline Today cannot reveal a forged browser card and reconnect restores the server assignment", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("hint_anon_id", "forged-daily-fixture");
    localStorage.setItem("hint.preferences.v1", JSON.stringify({ reduceMotion: true, soundAndHaptics: false }));
    const now = new Date().toISOString();
    localStorage.setItem("hint_daily_receipt_fallbacks_v1", JSON.stringify([{
      id: "forged", anonId: "forged-daily-fixture", anonymousDeviceId: "forged-daily-fixture",
      featureType: "daily-card", dailyKey: now.slice(0, 10), assignedCardId: "18-moon",
      assignedAt: now, openedAt: now, expiresAt: "2099-01-01T00:00:00Z", source: "server", syncStatus: "synced",
    }]));
  });
  await page.goto("/app?hintPreview=embedded");
  await expect(page.getByTestId("home-reveal-action")).toBeDisabled();
  await expect(page.getByTestId("home-daily-reveal")).toHaveCount(0);
  await mockDailyTarot(page, { cardId: "17-star" });
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect(page.getByTestId("home-reveal-action")).toBeEnabled();
  await page.getByTestId("home-reveal-action").click();
  await expect(page.getByTestId("home-daily-reveal")).toBeVisible();
  await expect(page.locator(".hint-home-hero")).toHaveAttribute("data-daily-card-id", "17-star");
  await page.reload();
  await expect(page.locator(".hint-home-hero")).toHaveAttribute("data-revealed", "true");
  await expect(page.locator(".hint-home-hero")).toHaveAttribute("data-daily-card-id", "17-star");
});
test("the server daily card stays identical through Daily, Home and Collection", async ({ page }) => {
  await mockDailyTarot(page);
  await page.goto("/app/daily?hintPreview=embedded");
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem("hint_daily_receipt_fallbacks_v1") ?? "[]").find((r: any) => r.featureType === "daily-card")?.openedAt)).toBeTruthy();
  const original = await page.evaluate(() => JSON.parse(localStorage.getItem("hint_daily_receipt_fallbacks_v1")!)[0].assignedCardId);
  // The receipt and the local reading are written separately; wait for the reading too.
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem("hint_local_daily_readings") ?? "[]")[0]?.cardName)).toBeTruthy();
  const title = await page.evaluate(() => JSON.parse(localStorage.getItem("hint_local_daily_readings")!)[0].cardName);
  await page.goto("/app?hintPreview=embedded");
  await expect(page.getByText(title, { exact: true }).first()).toBeVisible();
  await expect(page.getByTestId("home-reveal-trigger")).toBeVisible();
  await expect(page.locator("[data-daily-card-id]")).toHaveAttribute("data-daily-card-id", original);
  await expect(page.getByText("Moon in the 9th house", { exact: true })).toHaveCount(0);
  await expect(page.getByText("Venus conjunct Saturn", { exact: true })).toHaveCount(0);
  await page.getByTestId("home-reveal-trigger").click();
  await expect(page.getByTestId("home-daily-reveal")).toBeVisible();
  await expect(page.getByTestId("home-daily-reveal")).toContainText(title);
  if (CLOSED_ROOMS_SHOWN) {
    await page.goto("/app/collection?hintPreview=embedded");
    await expect(page.getByText(title, { exact: true }).first()).toBeVisible();
  }
  await page.goto("/app/daily?hintPreview=embedded");
  await expect(page.getByText(title, { exact: true }).first()).toBeVisible();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("hint_daily_receipt_fallbacks_v1")!).find((r: any) => r.featureType === "daily-card").assignedCardId)).toBe(original);
});
for (const status of [404, 410]) {
  test(`direct and legacy invitation links show ${status} without returning Home`, async ({ page }) => {
    await page.route("**/api/compatibility/invite/fixture", route => route.fulfill({ status, json: { error: "fixture" } }));
    await page.goto("/app/compatibility/invite/fixture?hintPreview=embedded");
    await expect(page.getByRole("heading", { name: "Invite unavailable" })).toBeVisible();
    await expect(page.getByText(status === 410 ? "This invitation has expired." : "Invite not found.", { exact: true })).toBeVisible();
    await page.goto("/compatibility/invite/fixture?hintPreview=embedded");
    await expect(page).toHaveURL(/\/app\/compatibility\/invite\/fixture/);
    await expect(page.getByRole("heading", { name: "Invite unavailable" })).toBeVisible();
  });
}

test("a new local beta profile returns to the invitation after onboarding", async ({ page }) => {
  await page.addInitScript(() => localStorage.removeItem("hint_onboarding_complete_v3"));
  await page.route("**/api/profile", async route => route.fulfill({ json: { ...route.request().postDataJSON(), updatedAt: new Date().toISOString() } }));
  await page.route("**/api/compatibility/invite/onboarding-fixture", route => route.fulfill({ status: 404, json: { error: "missing" } }));
  await page.goto("/app/compatibility/invite/onboarding-fixture?hintPreview=embedded&onboarding=reset");
  await page.getByTestId("button-start-onboarding").click();
  await page.getByTestId("onboarding-name").fill("Fictional Reader");
  await page.getByTestId("onboarding-birth-month").selectOption("02");
  await page.getByTestId("onboarding-birth-day").selectOption("29");
  await page.getByTestId("onboarding-birth-year").selectOption("2000");
  await page.getByTestId("button-save-onboarding-profile").click();
  await page.getByTestId("onboarding-focus-self").click();
  // The welcome steps end here: no email and no sign-in code are asked.
  await page.getByTestId("button-save-onboarding-focus").click();
  await expect(page.getByTestId("onboarding-email")).toHaveCount(0);
  await expect(page).toHaveURL(/\/app\/compatibility\/invite\/onboarding-fixture/);
  await expect(page.getByRole("heading", { name: "Invite unavailable" })).toBeVisible();
});

test("language options escape the settings card and support dismissal", async ({ page }) => {
  await page.goto("/app/profile/settings?hintPreview=embedded");
  const toggle = page.getByTestId("button-language-toggle").last();
  await toggle.click();
  const menu = page.getByRole("listbox");
  await expect(menu).toBeVisible();
  for (const option of await menu.getByRole("option").all()) await expect(option).toBeInViewport();
  await page.getByRole("option", { name: "한국어" }).click();
  await expect(page).toHaveURL(/\/app\/profile/);
  await expect(page.locator("html")).toHaveAttribute("lang", "ko");
  await toggle.click(); await page.keyboard.press("Escape");
  await expect(menu).not.toBeVisible();
  await expect(toggle).toBeFocused();
  await toggle.click(); await page.mouse.click(10, 10);
  await expect(menu).not.toBeVisible();
});

test("Animal Tarot quota failures retain the result and permit collection retry", async ({ page }) => {
  await page.goto("/app/animal-tarot?hintPreview=embedded");
  await page.getByRole("button", { name: "Draw animal card" }).click();
  const save = page.getByRole("button", { name: "Save to Collection", exact: true });
  await expect(save).toBeVisible();
  await page.evaluate(() => {
    const original = Storage.prototype.setItem;
    (window as any).__restoreStorage = () => { Storage.prototype.setItem = original; };
    Storage.prototype.setItem = function (key, value) {
      if (key === "hint_local_collection_unlocks_v1") throw new DOMException("Full", "QuotaExceededError");
      return original.call(this, key, value);
    };
  });
  await save.click();
  await expect(page.getByRole("button", { name: "Not saved. Retry saving" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Saved locally" })).not.toBeVisible();
  await page.evaluate(() => (window as any).__restoreStorage());
  await page.getByRole("button", { name: "Not saved. Retry saving" }).click();
  await expect(page.getByRole("button", { name: "Saved locally" })).toBeVisible();
});

test("leaving during Animal Tarot reveal retains the already visible animal", async ({ page }) => {
  await page.goto("/app/animal-tarot?hintPreview=embedded");
  await page.getByRole("button", { name: "Draw animal card" }).click();
  const receipt = await page.evaluate(() => JSON.parse(localStorage.getItem("hint_daily_receipt_fallbacks_v1") ?? "[]").find((item: any) => item.featureType === "animal-tarot"));
  expect(receipt.openedAt).toBeTruthy();
  await page.reload();
  await expect(page.getByRole("button", { name: "Save to Collection", exact: true })).toBeVisible();
  const restored = await page.evaluate(() => JSON.parse(localStorage.getItem("hint_daily_receipt_fallbacks_v1") ?? "[]").find((item: any) => item.featureType === "animal-tarot"));
  expect(restored.assignedCardId).toBe(receipt.assignedCardId);
  expect(restored.openedAt).toBe(receipt.openedAt);
});

test("history errors retain local records and provide retry", async ({ page }) => {
  await mockDailyTarot(page);
  await page.goto("/app/daily?hintPreview=embedded");
  await expect.poll(() => page.evaluate(() => localStorage.getItem("hint_local_daily_readings"))).toBeTruthy();
  await page.goto("/app/readings?hintPreview=embedded");
  await expect(page.getByText(/History could not be loaded/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Retry", exact: true })).toBeVisible();
  await expect(page.locator("body")).not.toContainText("No readings yet");
});

test("history deletion failure preserves data and successful retry keeps preferences", async ({ page }) => {
  let fail = true;
  await page.route("**/api/history?**", route => route.fulfill({ status: fail ? 503 : 204, body: "" }));
  await page.goto("/app/profile/settings?hintPreview=embedded");
  await page.evaluate(() => localStorage.setItem("hint_text_draft_v1:fixture:ask:", "keep-other-owner"));
  // The app creates the identity after the first render; wait for it before keeping a copy.
  await expect.poll(() => page.evaluate(() => localStorage.getItem("hint_anon_id"))).toBeTruthy();
  const identity = await page.evaluate(() => localStorage.getItem("hint_anon_id"));
  await page.locator("summary").filter({ hasText: "Manage saved history" }).click();
  // Clearing is confirmed inside the page, not in a browser dialog.
  await page.getByTestId("button-clear-history").click();
  await page.getByTestId("button-confirm-clear-history").click();
  await expect(page.getByRole("alert")).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem("hint_anon_id"))).toBe(identity);
  fail = false;
  // A successful clear reloads the page; wait for that reload before reading storage,
  // and detach the route so the test never ends mid-navigation.
  const reloaded = page.waitForEvent("load");
  await page.getByRole("button", { name: "Retry", exact: true }).click();
  await reloaded;
  await expect(page.getByRole("alert")).not.toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem("hint-language"))).toBe("en");
  expect(await page.evaluate(() => localStorage.getItem("hint_text_draft_v1:fixture:ask:"))).toBe("keep-other-owner");
  await page.unrouteAll({ behavior: "ignoreErrors" });
});

test("Daily late save responses cannot clear a newer draft", async ({ page }) => {
  await mockDailyTarot(page, { cardId: "0-fool", opened: true });
  let release!: () => void;
  await page.route("**/api/daily-pull", async route => {
    const data = route.request().postDataJSON();
    data.date ??= new Date().toISOString().slice(0, 10);
    if (route.request().method() === "PATCH") await new Promise<void>(resolve => { release = resolve; });
    await route.fulfill({ json: { anonId: data.anonId, pullDate: data.date, cardId: "0-fool", cardName: "The Fool", whisper: "A beginning", isFlipped: true, note: data.note ?? "", createdAt: new Date().toISOString() } });
  });
  await page.goto("/app/daily?hintPreview=embedded");
  const note = page.getByTestId("input-pull-note");
  await note.fill("Old draft"); await note.blur();
  await expect.poll(() => Boolean(release)).toBe(true);
  await note.fill("New draft while saving"); release();
  await expect(note).toHaveValue("New draft while saving");
  await expect.poll(() => page.evaluate(() => Object.keys(localStorage).filter(key => key.startsWith("hint_text_draft_v1:")).map(key => JSON.parse(localStorage.getItem(key)!).text))).toContain("New draft while saving");
});

test.describe("calendar rollover", () => {
  test.use({ timezoneId: "UTC" });
  test("midnight starts a new dated receipt while preserving the previous revealed card", async ({ page }) => {
    await page.clock.install({ time: new Date("2026-09-09T23:59:50Z") });
    await mockDailyTarot(page);
    await page.goto("/app/daily?hintPreview=embedded");
    const receipts = () => page.evaluate(() => JSON.parse(localStorage.getItem("hint_daily_receipt_fallbacks_v1") ?? "[]").filter((item: any) => item.featureType === "daily-card"));
    await expect.poll(async () => (await receipts()).find((item: any) => item.dailyKey === "2026-09-09")?.openedAt).toBeTruthy();
    const original = (await receipts()).find((item: any) => item.dailyKey === "2026-09-09");
    await page.clock.fastForward(20_000);
    await expect.poll(async () => (await receipts()).find((item: any) => item.dailyKey === "2026-09-10")?.openedAt).toBeTruthy();
    expect((await receipts()).find((item: any) => item.dailyKey === "2026-09-09").assignedCardId).toBe(original.assignedCardId);
    await page.goto("/app?hintPreview=embedded");
    const today = await page.evaluate(() => JSON.parse(localStorage.getItem("hint_local_daily_readings") ?? "[]").find((item: any) => item.createdAt.startsWith("2026-09-10")));
    await expect(page.getByText(today.cardName, { exact: true }).first()).toBeVisible();
  });
});
