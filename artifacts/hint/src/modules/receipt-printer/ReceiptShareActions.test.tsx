/** @vitest-environment jsdom */
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { LanguageProvider } from "../../lib/i18n";
import { MotionPolicyProvider } from "../../lib/motionPolicy";
import { getAnonId } from "../../lib/identity";
import { getDailyReport } from "../home/data/dailyReport";
import * as sharing from "../tarot/logic/shareReceipt";
import { ReceiptShareDialog } from "./ReceiptShareDialog";

let rowWidth = 343;
beforeEach(() => {
  localStorage.clear(); localStorage.setItem("hint_anon_id", getAnonId());
  vi.stubGlobal("matchMedia", () => ({ matches: true, addEventListener() {}, removeEventListener() {} }));
  vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
  // Eight pixels per character: "Compartir" is 72 px wide, "receipt" 56 px. Widths below leave room for the
  // test environment's own button padding and border, so they do not depend on it.
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({ font: "", measureText: (text: string) => ({ width: text.length * 8 }) } as unknown as CanvasRenderingContext2D);
  vi.spyOn(sharing, "createTarotReceiptBlob").mockResolvedValue(new Blob(["png"]));
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockImplementation(function (this: HTMLElement) { return this.parentElement?.classList.contains("receipt-share-footer") ? rowWidth : 0; });
});
afterEach(async () => {
  cleanup();
  // The dialog's focus scope hands focus back in a timer after it unmounts. Let that timer run while this
  // file's document still exists: run after the file ends, it throws on CI and fails the whole run.
  await new Promise(resolve => setTimeout(resolve, 0));
  vi.restoreAllMocks(); vi.unstubAllGlobals();
});

function open(language: "en" | "es", width: number) {
  rowWidth = width; localStorage.setItem("hint-language", language);
  render(<LanguageProvider><MotionPolicyProvider><ReceiptShareDialog source={{ kind: "daily", report: getDailyReport({ anonId: getAnonId(), language }) }} onClose={vi.fn()} /></MotionPolicyProvider></LanguageProvider>);
  return document.querySelector<HTMLElement>(".receipt-share-footer > div")!;
}

it("stacks the three actions when a whole Spanish word cannot fit a column", async () => {
  const row = open("es", 230);
  await waitFor(() => expect(row.getAttribute("data-stacked")).toBe("true"));
  // Still the same three actions, in the same order.
  expect([...row.querySelectorAll("button")].map(button => button.textContent)).toEqual(["Volver a imprimir", "Guardar imagen", "Compartir recibo"]);
});

it("keeps the three-column row when every word fits", async () => {
  const spanish = open("es", 480);
  await screen.findByText("Compartir recibo");
  expect(spanish.hasAttribute("data-stacked")).toBe(false);
  cleanup();
  const english = open("en", 340);
  await screen.findByText("Share receipt");
  expect(english.hasAttribute("data-stacked")).toBe(false);
});
