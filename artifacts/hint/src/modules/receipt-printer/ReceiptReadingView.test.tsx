/** @vitest-environment jsdom */
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { LanguageProvider } from "../../lib/i18n";
import { MotionPolicyProvider } from "../../lib/motionPolicy";
import { getAnonId } from "../../lib/identity";
import { getDailyTarotDay } from "../../lib/dailyReceipts";
import { getDailyReport } from "../home/data/dailyReport";
import { saveLocalTarotReading } from "../readings/localTarotReadings";
import { createHiddenDeck } from "../tarot/logic/createHiddenDeck";
import * as sharing from "../tarot/logic/shareReceipt";
import { ReceiptShareDialog, type ReceiptSource } from "./ReceiptShareDialog";

beforeEach(() => {
  localStorage.clear(); localStorage.setItem("hint_anon_id", getAnonId());
  // Reduced motion completes the print at once, as on a device with Reduce Motion on.
  vi.stubGlobal("matchMedia", () => ({ matches: true, addEventListener() {}, removeEventListener() {} }));
  vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({ font: "", measureText: (text: string) => ({ width: text.length * 10 }) } as unknown as CanvasRenderingContext2D);
  Object.defineProperty(URL, "createObjectURL", { configurable: true, value: vi.fn(() => "blob:fixture") });
  Object.defineProperty(URL, "revokeObjectURL", { configurable: true, value: vi.fn() });
  vi.spyOn(sharing, "createTarotReceiptBlob").mockResolvedValue(new Blob(["png"], { type: "image/png" }));
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

// The receipt prints today's scores only for the current daily key, which follows the UTC day. The report is
// made for that key, as the Today and Daily screens make it, not for the local calendar day: the two differ
// for part of every day in most time zones.
const dailyReport = () => getDailyReport({ anonId: getAnonId(), language: "en", date: new Date(`${getDailyTarotDay()}T12:00:00`) });
const mount = (source: ReceiptSource) => render(<LanguageProvider><MotionPolicyProvider><ReceiptShareDialog source={source} onClose={vi.fn()} /></MotionPolicyProvider></LanguageProvider>);
const ready = () => waitFor(() => expect((screen.getByText("Share receipt", { selector: "button" }) as HTMLButtonElement).disabled).toBe(false));
const printer = () => document.querySelector<HTMLElement>(".receipt-printer")!;
const stage = () => document.querySelector<HTMLElement>(".receipt-share-printer-stage")!;
const letter = () => screen.queryByTestId("receipt-reading-letter");

it("offers the reading view only once the letter has printed and its image is ready", async () => {
  vi.mocked(sharing.createTarotReceiptBlob).mockReturnValueOnce(new Promise(() => {}));
  mount({ kind: "daily", report: dailyReport() });
  await waitFor(() => expect(printer()).toBeTruthy());
  expect(screen.queryByRole("button", { name: "Read letter" })).toBeNull();
  expect(letter()).toBeNull();
});

it("shows the Daily letter as real text that can grow and reflow, without preparing or printing again", async () => {
  const report = dailyReport();
  mount({ kind: "daily", report }); await ready();
  const machine = printer();
  fireEvent.click(screen.getByRole("button", { name: "Read letter" }));
  const text = letter()!.textContent ?? "";
  for (const part of [report.card.cardName, "Upright", report.card.whisper, ...report.scores.map(score => String(score.score)), "Love", "Lucky color", "Lucky number", "A little letter from universe"]) expect(text).toContain(part);
  // Every printed word sits in a text element, never in an image or a bare container, so text size settings reach it.
  const walker = document.createTreeWalker(letter()!, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) if (node.textContent?.trim()) expect(["H2", "P", "SPAN", "STRONG", "SMALL"]).toContain(node.parentElement!.tagName);
  expect(letter()!.querySelectorAll("img[alt='']")).toHaveLength(1);
  // The printed letter stays mounted, complete and out of view; nothing is prepared or printed again.
  expect(printer()).toBe(machine);
  expect(machine.getAttribute("data-phase")).toBe("complete");
  expect(stage().style.display).toBe("none");
  expect(sharing.createTarotReceiptBlob).toHaveBeenCalledOnce();
  for (const name of ["Save image", "Share receipt"]) expect((screen.getByText(name, { selector: "button" }) as HTMLButtonElement).disabled).toBe(false);
});

it("returns to the printed receipt, and printing again leaves the reading view", async () => {
  mount({ kind: "daily", report: dailyReport() }); await ready();
  const machine = printer();
  fireEvent.click(screen.getByRole("button", { name: "Read letter" }));
  fireEvent.click(screen.getByRole("button", { name: "Show receipt" }));
  expect(letter()).toBeNull();
  expect(stage().style.display).toBe("");
  expect(printer()).toBe(machine);
  fireEvent.click(screen.getByRole("button", { name: "Read letter" }));
  fireEvent.click(screen.getByText("Print again", { selector: "button" }));
  await waitFor(() => expect(letter()).toBeNull());
  expect(stage().style.display).toBe("");
  expect(sharing.createTarotReceiptBlob).toHaveBeenCalledOnce();
});

it("keeps a Tarot question, answer and conversation out of the reading view", async () => {
  const { reading } = saveLocalTarotReading({ spreadType: "single", spreadLabel: "One card", question: "Private question", shortAnswer: "Private answer", questionMeaning: "Private meaning", cardMeanings: [], cards: [{ ...createHiddenDeck()[0], positionLabel: "Signal", keywords: [] }] });
  mount({ kind: "tarot", reading }); await ready();
  fireEvent.click(screen.getByRole("button", { name: "Read letter" }));
  const text = letter()!.textContent ?? "";
  expect(text).toContain("Tarot Reading");
  for (const secret of ["Private question", "Private answer", "Private meaning"]) expect(text).not.toContain(secret);
});
