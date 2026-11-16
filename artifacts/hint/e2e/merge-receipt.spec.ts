import { mockDailyTarot } from "./daily-tarot-fixture";
import { test, expect, type Page } from "./fixtures";
import { RECEIPT_LANGUAGES, expectExportedReceipt, expectPrintedSheetShowsCard, expectReceiptActionsReachable, expectReceiptAnnounced, expectReceiptCard, expectReceiptEndReachable, expectSinglePrint, receiptCopy as copy, receiptPrintRuns, recordReceiptPrintRuns } from "./receipt-paper";

async function prepare(page: Page, language = "en", theme = "bright", appReduced = true, systemReduced = true) {
  await page.clock.setFixedTime(new Date("2026-09-28T12:00:00Z"));
  await page.addInitScript(({ language, theme, appReduced }) => {
    Object.defineProperty(navigator, "share", { configurable: true, value: undefined });
    Object.defineProperty(navigator, "canShare", { configurable: true, value: undefined });
    localStorage.setItem("hint_onboarding_complete_v3", "1");
    localStorage.setItem("hint_anon_id", "three-way-merge-fixture");
    localStorage.setItem("hint-language", language);
    localStorage.setItem("hint-theme", theme);
    localStorage.setItem("hint.preferences.v1", JSON.stringify({ theme, reduceMotion: appReduced, soundAndHaptics: false }));
  }, { language, theme, appReduced });
  await page.emulateMedia({ reducedMotion: systemReduced ? "reduce" : "no-preference" });
  await mockDailyTarot(page);
  await recordReceiptPrintRuns(page);
  await page.goto("/app?hintPreview=embedded");
  await expect(page.getByTestId("home-reveal-action")).toBeEnabled();
}
async function reveal(page: Page) {
  await page.getByTestId("home-reveal-action").click();
  await expect(page.getByTestId("home-daily-reveal")).toBeVisible();
  await expect(page.getByTestId("home-daily-reveal").locator('a[href$="/app/daily"]')).toBeVisible();
  await page.getByTestId("home-daily-reveal").locator("button").last().click();
  await expect(page.getByTestId("home-daily-reveal")).toHaveCount(0);
}
/** Score and lucky rows of an English Daily receipt; a saved historical card must print none of them. */
const TODAY_ONLY_ROWS = ["Love", "Wealth", "Career", "Study", "People", "Lucky color", "Lucky number"];
for (const language of RECEIPT_LANGUAGES) {
  for (const [appReduced, systemReduced, theme, scale] of [[false, false, "bright", 100], [true, false, "dark", 100], [false, true, "bright", 200], [true, true, "dark", 200]] as const) {
    test(`merged receipt ${language} ${theme} app=${appReduced} system=${systemReduced} text=${scale}`, async ({ page }, info) => {
      await prepare(page, language, theme, appReduced, systemReduced);
      if (language !== "en") await expect(page.locator(".hint-home-sections")).not.toContainText(/Why this hint\?|Questions & spreads|Saved cards & readings|Your chart & transits/);
      await reveal(page);
      const id = await page.locator(".hint-home-hero").getAttribute("data-daily-card-id");
      const cardName = await page.locator("#hint-home-card-title").innerText();
      await page.getByRole("button", { name: copy[language].share, exact: true }).click();
      const dialog = page.getByTestId("receipt-share-dialog");
      await expect(dialog).toBeVisible();
      await expect(page.locator("html")).toHaveAttribute("data-hint-theme", theme);
      await expect(page.locator("html")).toHaveAttribute("data-hint-reduce-motion", String(appReduced || systemReduced));
      const printer = dialog.locator(".receipt-printer");
      if (!appReduced && !systemReduced) {
        // Printing starts by itself; the only control offered meanwhile is Skip.
        await expect(printer).toHaveAttribute("data-phase", "printing");
        await dialog.getByRole("button", { name: copy[language].skip, exact: true }).click();
      }
      await expect(dialog.getByRole("button", { name: copy[language].reveal, exact: true })).toHaveCount(0);
      const share = dialog.getByRole("button", { name: copy[language].share, exact: true });
      await expect(share).toBeEnabled();
      if (scale === 200) await dialog.evaluate(element => {
        const nodes = [...element.querySelectorAll<HTMLElement>("h2,p,button,span,small,label,strong")].filter(node => node.getBoundingClientRect().height > 1);
        const sizes = nodes.map(node => [node, parseFloat(getComputedStyle(node).fontSize)] as const);
        for (const [node, size] of sizes) node.style.fontSize = `${size * 2}px`;
      });
      await expectReceiptCard(dialog, id!, cardName);
      await expectReceiptAnnounced(dialog);
      await page.keyboard.press("Tab");
      expect(await dialog.evaluate(element => element.contains(document.activeElement))).toBe(true);
      await expectReceiptActionsReachable(dialog);
      await expectReceiptEndReachable(dialog);
      await page.screenshot({ path: info.outputPath("receipt-bottom.png") });
      // The printed sheet is the preview: it shows the card, and the saved file is that same receipt.
      await expectPrintedSheetShowsCard(page, dialog, theme);
      await page.screenshot({ path: info.outputPath("receipt-image.png") });
      const download = page.waitForEvent("download");
      await dialog.getByRole("button", { name: copy[language].save, exact: true }).click();
      const file = await download; await file.saveAs(info.outputPath("receipt-export.png"));
      await expectExportedReceipt(page, dialog, info.outputPath("receipt-export.png"), theme);
      const runs = await receiptPrintRuns(page);
      expect(runs, "one printer run for one opening").toHaveLength(1);
      expectSinglePrint(runs[0], appReduced || systemReduced ? "reduced" : "skipped");
      await page.keyboard.press("Escape");
      await expect(dialog).toHaveCount(0);
      await expect(page.locator(".hint-home-hero")).toHaveAttribute("data-daily-card-id", id!);
      await expect(page.getByRole("button", { name: copy[language].share, exact: true })).toBeFocused();
    });
  }
}

test("Home, Daily and receipt keep the locked card after refresh and export an actual PNG", async ({ page }, info) => {
  await prepare(page); await reveal(page);
  const id = await page.locator(".hint-home-hero").getAttribute("data-daily-card-id");
  const title = await page.locator("#hint-home-card-title").innerText();
  await page.goto("/app/daily?hintPreview=embedded");
  await expect(page.getByRole("button", { name: "Share receipt", exact: true })).toBeEnabled();
  await page.getByRole("button", { name: "Share receipt", exact: true }).click();
  const dialog = page.getByTestId("receipt-share-dialog");
  await expectReceiptCard(dialog, id!, title);
  // Today's receipt carries today's scores; the historical test below relies on this contrast.
  for (const row of TODAY_ONLY_ROWS) await expect(dialog.getByTestId("daily-receipt-paper").getByText(row, { exact: true })).toHaveCount(1);
  const download = page.waitForEvent("download");
  await dialog.getByRole("button", { name: "Share receipt", exact: true }).click();
  const file = await download; await file.saveAs(info.outputPath("daily-receipt.png"));
  expect(file.suggestedFilename()).toBe("hint-daily-2026-09-28.png");
  const exported = await expectExportedReceipt(page, dialog, info.outputPath("daily-receipt.png"), "bright");
  await info.attach("daily-receipt-export", { body: JSON.stringify(exported), contentType: "application/json" });
  await page.keyboard.press("Escape"); await page.reload();
  await page.getByRole("button", { name: "Share receipt", exact: true }).click();
  await expectReceiptCard(dialog, id!, title);
  await expectPrintedSheetShowsCard(page, dialog, "bright");
});

test("a server-confirmed historical Daily card wins over browser storage and shares without invented scores", async ({ page }) => {
  await prepare(page);
  await page.evaluate(() => {
    const owner = localStorage.getItem("hint_anon_id");
    localStorage.setItem("hint_local_daily_readings", JSON.stringify([{ id: "daily-2026-09-27", anonId: owner, source: "daily-pull", cardId: "18-moon", cardName: "The Moon", spreadType: "daily-pull", question: "daily", whisper: "A saved reflection.", createdAt: "2026-09-27T12:00:00Z" }]));
    localStorage.setItem("hint_daily_receipt_fallbacks_v1", JSON.stringify([{ anonId: owner, anonymousDeviceId: owner, featureType: "daily-card", dailyKey: "2026-09-27", assignedCardId: "17-star", assignedAt: "2026-09-27T12:00:00Z", openedAt: null, expiresAt: "2026-09-28T00:00:00Z", source: "local" }]));
  });
  await page.route("**/api/daily-pull", route => route.fulfill({ json: {
    id: "saved-historical-pull", anonId: "isolated-server-owner", pullDate: route.request().postDataJSON().date ?? "2026-09-28",
    cardId: "18-moon", cardName: "The Moon", whisper: "A saved reflection.", isFlipped: true, note: "", createdAt: "2026-09-27T12:00:00Z",
  } }));
  await page.goto("/app/daily?hintPreview=embedded");
  await page.getByRole("button", { name: "Previous Day", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Saved daily card" })).toBeVisible();
  await expect(page.locator(".hint-report-card-intro h3")).toHaveText("The Moon");
  await expect(page.locator(".hint-report-overall-score")).toHaveCount(0);
  await expect(page.locator(".hint-report-lucky-grid")).toHaveCount(0);
  await page.getByRole("button", { name: "Share receipt", exact: true }).click();
  const dialog = page.getByTestId("receipt-share-dialog");
  await expectReceiptCard(dialog, "18-moon", "The Moon");
  const paper = dialog.getByTestId("daily-receipt-paper");
  await expect(paper.locator("svg text.daily-receipt-date")).toHaveText("September 27, 2026");
  await expect(paper.locator("svg")).toHaveAttribute("aria-label", "Daily Tarot, September 27, 2026, The Moon");
  for (const row of TODAY_ONLY_ROWS) await expect(paper.getByText(row, { exact: true })).toHaveCount(0);
  // Nothing numeric is printed beyond the date: no score, no lucky number.
  expect((await paper.locator("svg text").allTextContents()).filter(text => /\d/.test(text))).toEqual(["September 27, 2026"]);
});

test("an unopened server allocation is not presented as a saved historical Daily card", async ({ page }) => {
  await prepare(page);
  await page.route("**/api/daily-pull", route => route.fulfill({ json: {
    anonId: "three-way-merge-fixture", pullDate: route.request().postDataJSON().date,
    cardId: "17-star", cardName: "The Star", whisper: "An unopened server assignment.",
    isFlipped: false, note: "A note without a revealed card.", createdAt: "2026-09-27T12:00:00Z",
  } }));
  await page.goto("/app/daily?hintPreview=embedded");
  await Promise.all([
    page.waitForResponse(response => response.url().endsWith("/api/daily-pull") && response.request().postDataJSON().date === "2026-09-27"),
    page.getByRole("button", { name: "Previous Day", exact: true }).click(),
  ]);
  await expect(page.getByTestId("input-pull-note")).toHaveValue("A note without a revealed card.");
  await expect(page.getByText("No saved card for this date.", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Share receipt", exact: true })).toHaveCount(0);
});

test("selectable iPhone frame keeps Home, Daily and receipt controls inside safe areas", async ({ page }, info) => {
  await prepare(page);
  await page.setViewportSize({ width: 1100, height: 1120 });
  await page.goto("/app?hintPreview=frame");
  await page.getByRole("combobox", { name: "Preview device" }).selectOption(info.project.name);
  const phone = page.frameLocator(".hint-preview-screen");
  const safeBottom = info.project.name === "iphone-se" ? 0 : 34;
  await expect(phone.getByTestId("home-reveal-action")).toBeEnabled();
  await page.screenshot({ path: info.outputPath("phone-home.png") });
  await phone.getByTestId("home-reveal-action").click();
  await expect(phone.getByTestId("home-daily-reveal")).toBeVisible();
  await expect(phone.getByTestId("home-daily-reveal").locator('a[href$="/app/daily"]')).toBeVisible();
  await phone.getByTestId("home-daily-reveal").locator("button").last().click();
  await expect(phone.getByText("Saved on this device; waiting to sync.", { exact: true })).toHaveCount(0);
  const controlTop = await phone.getByTestId("home-reveal-trigger").evaluate(element => element.getBoundingClientRect().top);
  expect(controlTop, "the confirmed card control stays below the iPhone status bar / island").toBeGreaterThanOrEqual(info.project.name === "iphone-se" ? 20 : 59);
  await phone.getByRole("button", { name: "Share receipt", exact: true }).click();
  const dialog = phone.getByTestId("receipt-share-dialog");
  await expect(dialog.getByRole("button", { name: "Share receipt", exact: true })).toBeEnabled();
  await expectReceiptActionsReachable(dialog, safeBottom);
  const back = await dialog.locator(".receipt-share-header button").evaluate(button => { const rect = button.getBoundingClientRect(); return { top: rect.top, width: rect.width, height: rect.height }; });
  expect(back.top, "Back stays below the iPhone status bar / island").toBeGreaterThanOrEqual(info.project.name === "iphone-se" ? 20 : 59);
  expect(Math.min(back.width, back.height)).toBeGreaterThanOrEqual(44);
  await expectPrintedSheetShowsCard(page, dialog, "bright");
  await page.screenshot({ path: info.outputPath("phone-printer.png") });
  await expectReceiptEndReachable(dialog);
  await page.screenshot({ path: info.outputPath("phone-receipt-bottom.png") });
  await page.keyboard.press("Escape");
  await phone.locator('.hint-mascot-dock a[href$="/app/daily"]').click();
  await expect(phone.getByTestId("daily-date-strip")).toBeVisible();
  await page.screenshot({ path: info.outputPath("phone-daily.png") });
});

test("the receipt prints by itself exactly once per opening and once per replay", async ({ page }) => {
  test.setTimeout(120_000);
  await prepare(page, "en", "bright", false, false); await reveal(page);
  const trigger = page.getByRole("button", { name: "Share receipt", exact: true });
  const dialog = page.getByTestId("receipt-share-dialog");
  const printer = dialog.locator(".receipt-printer");
  const printsWithoutATap = async () => {
    await expect(printer).toHaveAttribute("data-phase", "printing");
    await expect(dialog.getByRole("button", { name: "Tap to reveal", exact: true })).toHaveCount(0);
    await expect(dialog.getByRole("button", { name: "Skip", exact: true })).toBeVisible();
    await expect(dialog.getByText("Printing your letter…", { exact: true })).toHaveCount(1);
    // Save and Share are withheld until the letter has finished printing.
    await expect(dialog.locator(".receipt-share-footer")).toHaveAttribute("aria-hidden", "true");
    await expect(dialog.locator(".receipt-share-footer")).toBeHidden();
    await expect(printer).toHaveAttribute("data-phase", "complete", { timeout: 20_000 });
    await expect(dialog.getByRole("button", { name: "Skip", exact: true })).toHaveCount(0);
    await expect(dialog.getByRole("button", { name: "Share receipt", exact: true })).toBeEnabled();
    await expect(dialog.getByText("Ready to share.", { exact: true })).toBeVisible();
  };
  await trigger.click();
  await printsWithoutATap();
  expect(await receiptPrintRuns(page), "first opening").toHaveLength(1);
  await dialog.getByRole("button", { name: "Print again", exact: true }).click();
  await printsWithoutATap();
  expect(await receiptPrintRuns(page), "one replay").toHaveLength(2);
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await trigger.click();
  await printsWithoutATap();
  await expectPrintedSheetShowsCard(page, dialog, "bright");
  const runs = await receiptPrintRuns(page);
  expect(runs, "two openings and one replay are three runs, never more").toHaveLength(3);
  runs.forEach((run, index) => expectSinglePrint(run, "animated", ["first opening", "replay", "second opening"][index]));
  await page.keyboard.press("Escape");
  await expect(trigger).toBeFocused();
});

test("Daily receipt sharing recovers from a cancelled share sheet and from a failed share", async ({ page }) => {
  await prepare(page);
  // Registered after prepare's "no share sheet" script, so this browser offers file sharing.
  await page.addInitScript(() => {
    const outcomes = ["cancel", "fail", "ok"];
    const calls: { outcome: string; name?: string; type?: string; size?: number }[] = [];
    Object.assign(window, { receiptShareCalls: calls });
    Object.defineProperty(navigator, "canShare", { configurable: true, value: (data?: ShareData) => Boolean(data?.files?.length) });
    Object.defineProperty(navigator, "share", { configurable: true, value: async (data: ShareData) => {
      const outcome = outcomes[calls.length] ?? "ok", file = data.files?.[0];
      calls.push({ outcome, name: file?.name, type: file?.type, size: file?.size });
      if (outcome === "cancel") throw new DOMException("Share canceled", "AbortError");
      if (outcome === "fail") throw new Error("Share target failed");
    } });
  });
  await page.reload();
  await expect(page.getByTestId("home-reveal-action")).toBeEnabled();
  await reveal(page);
  let downloads = 0; page.on("download", () => { downloads++; });
  await page.getByRole("button", { name: "Share receipt", exact: true }).click();
  const dialog = page.getByTestId("receipt-share-dialog");
  const share = dialog.getByRole("button", { name: "Share receipt", exact: true });
  const shareCalls = () => page.evaluate(() => (window as unknown as { receiptShareCalls: { outcome: string; name?: string; type?: string; size?: number }[] }).receiptShareCalls);

  await share.click();
  await expect.poll(async () => (await shareCalls()).length).toBe(1);
  // Dismissing the share sheet is not an error and leaves the receipt ready.
  await expect(share).toBeEnabled();
  await expect(dialog.getByText("Ready to share.", { exact: true })).toBeVisible();
  await expect(dialog.getByRole("alert")).toHaveCount(0);
  await expect(dialog.getByText("Shared", { exact: true })).toHaveCount(0);

  await share.click();
  await expect(dialog.getByRole("alert")).toContainText("Sharing did not finish. Try again.");
  await expect(dialog.getByText("Shared", { exact: true })).toHaveCount(0);
  const retry = dialog.getByRole("alert").getByRole("button", { name: "Try again", exact: true });
  const box = (await retry.boundingBox())!;
  expect(Math.min(box.width, box.height), "Try again is a full-size touch target").toBeGreaterThanOrEqual(44);
  await retry.click();
  await expect(dialog.getByText("Shared", { exact: true })).toBeVisible();
  await expect(dialog.getByRole("alert")).toHaveCount(0);

  const calls = await shareCalls();
  expect(calls.map(call => call.outcome)).toEqual(["cancel", "fail", "ok"]);
  for (const call of calls) {
    expect(call.name).toBe("hint-daily-2026-09-28.png");
    expect(call.type).toBe("image/png");
    expect(call.size).toBeGreaterThan(50_000);
  }
  expect(downloads, "a share sheet replaces the download fallback").toBe(0);
  expect(await receiptPrintRuns(page), "sharing never reprints the letter").toHaveLength(1);
});

test("printer frame sample: preparation, printing and replay stay responsive", async ({ page }, info) => {
  test.skip(info.project.name !== "iphone-17-pro-max", "Sequential primary browser performance run");
  await prepare(page, "en", "bright", false, false); await reveal(page);
  await page.evaluate(() => {
    const state = window as Window & { printerFrames: number[]; printerRaf: number; printerStart: number; printerFeedback: number };
    state.printerFrames = []; state.printerFeedback = 0;
    let previous = performance.now();
    const tick = (now: number) => { state.printerFrames.push(now - previous); previous = now; state.printerRaf = requestAnimationFrame(tick); };
    state.printerRaf = requestAnimationFrame(tick);
    document.querySelector(".receipt-share-trigger")!.addEventListener("click", () => {
      state.printerStart = performance.now();
      const observer = new MutationObserver(() => {
        if (document.querySelector(".receipt-share-dialog")) {
          observer.disconnect(); requestAnimationFrame(() => { state.printerFeedback = performance.now() - state.printerStart; });
        }
      });
      observer.observe(document.body, { subtree: true, childList: true });
    }, { once: true });
  });
  await page.getByRole("button", { name: "Share receipt", exact: true }).click();
  const dialog = page.getByTestId("receipt-share-dialog");
  await expect(dialog.locator(".receipt-printer")).toHaveAttribute("data-phase", "printing");
  await expect(dialog.getByRole("button", { name: "Share receipt", exact: true })).toBeEnabled();
  await dialog.getByRole("button", { name: "Print again", exact: true }).click();
  await expect(dialog.locator(".receipt-printer")).toHaveAttribute("data-phase", "printing");
  await expect(dialog.locator(".receipt-printer")).toHaveAttribute("data-phase", "complete");
  const metrics = await page.evaluate(() => {
    const state = window as Window & { printerFrames: number[]; printerRaf: number; printerFeedback: number };
    cancelAnimationFrame(state.printerRaf);
    const frames = state.printerFrames.slice(1), ordered = [...frames].sort((a,b) => a-b);
    let run = 0, longestStallRun = 0;
    for (const gap of frames) { run = gap >= 100 ? run + 1 : 0; longestStallRun = Math.max(run, longestStallRun); }
    return { browserOnly: true, samples: frames.length, p95: ordered[Math.floor(ordered.length * .95)], max: ordered.at(-1), over100: frames.filter(gap => gap >= 100).length, longestStallRun, clickToFrame: state.printerFeedback };
  });
  await info.attach("printer-web-frames", { body: JSON.stringify(metrics, null, 2), contentType: "application/json" });
  expect(metrics.samples).toBeGreaterThan(100);
  expect(metrics.p95).toBeLessThan(90);
  expect(metrics.longestStallRun).toBeLessThan(2);
  await page.keyboard.press("Escape");
  await expect(page.locator(".receipt-printer")).toHaveCount(0);
  expect(await page.evaluate(() => document.getAnimations().filter(animation => (animation.effect as KeyframeEffect | null)?.target instanceof Element && ((animation.effect as KeyframeEffect).target as Element).closest(".receipt-printer")).length)).toBe(0);
});
