/** @vitest-environment jsdom */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { LanguageProvider } from "../../lib/i18n";
import { MotionPolicyProvider } from "../../lib/motionPolicy";
import { getAnonId } from "../../lib/identity";
import { getDailyReport } from "../home/data/dailyReport";
import * as sharing from "../tarot/logic/shareReceipt";
import { ReceiptShareDialog } from "./ReceiptShareDialog";

let shell: HTMLDivElement;
beforeEach(() => {
  localStorage.clear(); localStorage.setItem("hint_anon_id", getAnonId());
  vi.stubGlobal("matchMedia", () => ({ matches: true, addEventListener() {}, removeEventListener() {} }));
  vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({ font: "", measureText: (text: string) => ({ width: text.length * 10 }) } as unknown as CanvasRenderingContext2D);
  vi.spyOn(sharing, "createTarotReceiptBlob").mockResolvedValue(new Blob(["png"]));
  shell = document.createElement("div"); shell.className = "hint-app-shell-root"; document.body.append(shell);
});
afterEach(() => { cleanup(); shell.remove(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

it("covers the page while open, uncovers it in the closing commit and drops the marker two frames later", () => {
  const frames: FrameRequestCallback[] = [];
  vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => frames.push(callback));
  const report = getDailyReport({ anonId: getAnonId(), language: "en" });
  const view = render(<LanguageProvider><MotionPolicyProvider><ReceiptShareDialog source={{ kind: "daily", report }} onClose={vi.fn()} /></MotionPolicyProvider></LanguageProvider>);
  expect(shell.querySelector(".receipt-share-dialog")).toBeTruthy();
  expect(shell.getAttribute("data-receipt-share-open")).toBe("covered");
  frames.length = 0;
  view.unmount();
  // Focus is handed back to the opener right after this commit: the page is already uncovered, transitions still off.
  expect(shell.getAttribute("data-receipt-share-open")).toBe("releasing");
  frames.shift()!(0);
  expect(shell.getAttribute("data-receipt-share-open")).toBe("releasing");
  frames.shift()!(0);
  expect(shell.hasAttribute("data-receipt-share-open")).toBe(false);
});

it("a receipt opened during the release keeps its own cover", () => {
  const frames: FrameRequestCallback[] = [];
  vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => frames.push(callback));
  const dialog = () => <LanguageProvider><MotionPolicyProvider><ReceiptShareDialog source={{ kind: "daily", report: getDailyReport({ anonId: getAnonId(), language: "en" }) }} onClose={vi.fn()} /></MotionPolicyProvider></LanguageProvider>;
  const first = render(dialog());
  frames.length = 0;
  first.unmount();
  const release = frames.splice(0);
  render(dialog());
  release.forEach(callback => callback(0));
  expect(shell.getAttribute("data-receipt-share-open")).toBe("covered");
});

it("hides only a covered page, and nothing under the cover transitions while covered or releasing", () => {
  const css = readFileSync(join(process.cwd(), "src/modules/receipt-printer/receipt-printer.css"), "utf8");
  expect(css).toContain('.hint-app-shell-root[data-receipt-share-open="covered"] > :is([data-room-content], [data-app-tabbar]) { visibility: hidden; }');
  expect(css).toContain(".hint-app-shell-root[data-receipt-share-open] > :is([data-room-content], [data-app-tabbar]) *::after { transition-duration: 0s !important; transition-delay: 0s !important; }");
  expect(css).not.toMatch(/:has\(\s*>\s*\.receipt-share-dialog\s*\)[^{]*\{[^}]*visibility/);
});
