/** @vitest-environment jsdom */
import { expect, it } from "vitest";
import type { HintLanguage } from "../../lib/i18n";
import { getSyncedDailyCard } from "../home/data/dailyCardSync";
import { getDailyPullById, localizeDailyPull } from "../home/data/dailyPulls";
import { getDailyReport } from "../home/data/dailyReport";
import type { DailyReport } from "../home/types/home.types";
import { buildDailyReceiptArtwork } from "./dailyReceiptArtwork";
import { buildDailyReceiptModel } from "./receiptModel";

// A letter saved on an earlier day, before the card table was reworded or renamed.
const SAVED = { pullDate: "2026-09-01", cardId: "two-pentacles", cardName: "Two of Coins", whisper: "A saved letter that the card table no longer prints." };
const measure = (value: string, size: number) => [...value].length * size * .48;

/** The snapshot exactly as the Daily page hands it to the Share button. */
function displayedReport(language: HintLanguage): DailyReport {
  const report = getDailyReport({ anonId: "wording-fixture", date: new Date(2026, 8, 1), language });
  const card = localizeDailyPull(getSyncedDailyCard(SAVED, SAVED.pullDate, language)!, language);
  return { ...report, card };
}

it("prints the saved Daily wording the reader saw, not the current card table's", () => {
  const report = displayedReport("en");
  const table = getDailyPullById(SAVED.cardId, "en");
  expect(report.card.whisper).toBe(SAVED.whisper);
  expect(table.whisper).not.toBe(SAVED.whisper);
  const model = buildDailyReceiptModel(report, "en");
  expect(model.insight).toBe(SAVED.whisper);
  expect(model.cards[0].name).toBe(SAVED.cardName);
});

it("carries the saved wording onto the printed and exported artwork", () => {
  const model = buildDailyReceiptModel(displayedReport("en"), "en");
  for (const downloadFooter of [false, true]) {
    const svg = new DOMParser().parseFromString(buildDailyReceiptArtwork(model, measure, "/card.jpg", false, { downloadFooter }).svg, "image/svg+xml");
    const printed = [...svg.querySelectorAll(".daily-receipt-insight tspan")].map(line => line.textContent).join(" ");
    expect(printed).toBe(SAVED.whisper);
    expect(svg.documentElement.textContent).not.toContain(getDailyPullById(SAVED.cardId, "en").whisper);
  }
});

it.each(["zh", "es", "ja", "ko"] as const)("prints the %s wording the reader saw for a saved letter", language => {
  const report = displayedReport(language);
  const model = buildDailyReceiptModel(report, language);
  expect(model.insight).toBe(report.card.whisper);
  expect(model.cards[0].name).toBe(report.card.cardName);
});

it("never prints one language's saved wording on another language's receipt", () => {
  const report = displayedReport("en");
  const serialized = JSON.stringify(report);
  const zh = buildDailyReceiptModel(report, "zh");
  expect(zh.insight).toBe(getDailyPullById(SAVED.cardId, "zh").whisper);
  expect(zh.cards[0].name).toBe(getDailyPullById(SAVED.cardId, "zh").cardName);
  expect(JSON.stringify(report)).toBe(serialized);
});
