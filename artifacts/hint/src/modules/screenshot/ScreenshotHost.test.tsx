/** @vitest-environment jsdom */
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { LanguageProvider } from "../../lib/i18n";
import { getAnonId } from "../../lib/identity";
import { MotionPolicyProvider } from "../../lib/motionPolicy";
import { getDailyReport } from "../home/data/dailyReport";
import { DailyReceiptButton } from "../receipt-printer/DailyReceiptButton";
import * as sharing from "../tarot/logic/shareReceipt";
import { PROMPT_MS, ScreenshotHost } from "./ScreenshotHost";
import { receiveResult } from "./resultLink";

const bridge = vi.hoisted(() => ({
  addListener: vi.fn(), takeImage: vi.fn(), discard: vi.fn(), remove: vi.fn(),
}));
vi.mock("@capacitor/core", async importOriginal => {
  const core = await importOriginal<typeof import("@capacitor/core")>();
  return { ...core, registerPlugin: (name: string) => name === "HintScreenshot" ? bridge : core.registerPlugin(name) };
});

const base = "https://www.mydailyhint.com";
const report = getDailyReport({ anonId: "fixture", date: new Date("2026-10-30T12:00:00") });
function mount(card = false) {
  return render(<LanguageProvider><MotionPolicyProvider>
    {card && <DailyReceiptButton report={report} />}
    <ScreenshotHost />
  </MotionPolicyProvider></LanguageProvider>);
}
function take(id: string) {
  expect(bridge.addListener.mock.calls.at(-1)?.[0]).toBe("screenshotTaken");
  act(() => bridge.addListener.mock.calls.at(-1)![1]({ id }));
}
beforeEach(() => {
  localStorage.clear();
  localStorage.setItem("hint_anon_id", getAnonId());
  vi.stubEnv("VITE_HINT_PUBLIC_URL", base);
  vi.stubEnv("VITE_HINT_DOWNLOAD_URL", base + "/download");
  bridge.addListener.mockResolvedValue({ remove: bridge.remove });
  bridge.takeImage.mockResolvedValue({ base64: "AQID" });
  bridge.discard.mockResolvedValue(undefined);
  vi.stubGlobal("matchMedia", () => ({ matches: true, addEventListener() {}, removeEventListener() {} }));
  vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
    font: "", measureText: (text: string) => ({ width: text.length * 10 }),
  } as unknown as CanvasRenderingContext2D);
  Object.defineProperty(URL, "createObjectURL", { configurable: true, value: vi.fn(() => "blob:shot") });
  Object.defineProperty(URL, "revokeObjectURL", { configurable: true, value: vi.fn() });
  vi.spyOn(sharing, "createTarotReceiptBlob").mockResolvedValue(new Blob(["png"]));
  vi.spyOn(sharing, "shareTarotReceipt").mockResolvedValue("cancelled");
  vi.spyOn(sharing, "saveTarotReceipt").mockResolvedValue("photos");
});
afterEach(() => {
  cleanup(); receiveResult(null); vi.useRealTimers(); vi.clearAllMocks(); vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.unstubAllEnvs();
});

it("shows the first screenshot once across remounts and lets the later prompt expire without fetching pixels", async () => {
  const view = mount();
  take("first");
  await screen.findByAltText("Share screenshot", {}, { timeout: 5000 });
  expect(bridge.takeImage).toHaveBeenCalledWith({ id: "first" });
  expect(sharing.shareTarotReceipt).not.toHaveBeenCalled();
  expect(sharing.saveTarotReceipt).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Back" }));
  expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:shot");
  view.unmount();
  await waitFor(() => expect(bridge.remove).toHaveBeenCalledOnce());
  vi.useFakeTimers();
  mount();
  take("second");
  expect(screen.queryByRole("dialog")).toBeNull();
  act(() => vi.advanceTimersByTime(PROMPT_MS - 1));
  take("third");
  act(() => vi.advanceTimersByTime(1));
  expect(screen.getByRole("button", { name: "Share screenshot" })).toBeTruthy();
  act(() => vi.advanceTimersByTime(PROMPT_MS));
  expect(screen.queryByRole("button", { name: "Share screenshot" })).toBeNull();
  expect(bridge.discard).toHaveBeenCalledWith({ id: "third" });
  expect(bridge.takeImage).toHaveBeenCalledOnce();
});

it("opens the tapped photo only and offers the same printer on a screen without cards", async () => {
  localStorage.setItem("hint_screenshot_share_seen_v1", "1");
  mount();
  take("old"); take("new");
  fireEvent.click(screen.getByRole("button", { name: "Share screenshot" }));
  await screen.findByAltText("Share screenshot");
  expect(bridge.takeImage).toHaveBeenCalledExactlyOnceWith({ id: "new" });
  fireEvent.click(screen.getByText("Print as receipt"));
  expect(document.querySelector(".receipt-printer")?.getAttribute("data-phase")).toBe("complete");
  expect(document.querySelector(".hint-shot-print")?.getAttribute("src")).toBe("blob:shot");
});

it("shares only the Daily receipt with its result link and prints the displayed card", async () => {
  mount(true);
  take("daily");
  await screen.findByAltText("Your receipt as it will be shared");
  expect(screen.getByRole("dialog").hasAttribute("aria-describedby")).toBe(false);
  expect(bridge.takeImage).not.toHaveBeenCalled();
  expect(bridge.discard).toHaveBeenCalledWith({ id: "daily" });
  fireEvent.click(screen.getByText("Share to…"));
  await waitFor(() => expect(sharing.shareTarotReceipt).toHaveBeenCalledWith(expect.any(Blob), "hint.png",
    expect.objectContaining({ url: base + "/download#cards=v1.2026-10-30.daily." + report.card.cardId })));
  fireEvent.click(screen.getByText("Print as receipt"));
  expect(await screen.findByTestId("daily-receipt-paper")).toBeTruthy();
  expect(vi.mocked(sharing.createTarotReceiptBlob).mock.calls[0][0].cards[0].name).toBe(report.card.cardName);
});

it("allows closing a failed screenshot without sending or substituting a newer image", async () => {
  bridge.takeImage.mockRejectedValueOnce(new Error("expired"));
  mount(); take("missing");
  await screen.findByText(/screenshot is unavailable/);
  expect((screen.getByText("Share to…").closest("button") as HTMLButtonElement).disabled).toBe(true);
  fireEvent.click(screen.getByRole("button", { name: "Back" }));
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(sharing.shareTarotReceipt).not.toHaveBeenCalled();
});

it("renders the public result even if a cold link arrived before mount", async () => {
  receiveResult({ date: "2026-12-01", spread: "daily", cards: [{ cardId: "19-sun", orientation: "upright" }] });
  mount();
  expect(await screen.findByText("The Sun")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Back" }));
  expect(screen.queryByRole("dialog")).toBeNull();
});

it("shares a received letter instead of the person's own card behind it", async () => {
  localStorage.setItem("hint_screenshot_share_seen_v1", "1");
  mount(true);
  act(() => receiveResult({ date: "2026-12-01", spread: "daily", cards: [{ cardId: "19-sun", orientation: "upright" }] }));
  await screen.findByText("The Sun");
  take("received");
  fireEvent.click(screen.getByRole("button", { name: "Share screenshot" }));
  await screen.findByAltText("Your receipt as it will be shared");
  expect(bridge.takeImage).not.toHaveBeenCalled();
  expect(vi.mocked(sharing.createTarotReceiptBlob).mock.calls[0][0].cards[0].name).toBe("The Sun");
  fireEvent.click(screen.getByText("Share to…"));
  await waitFor(() => expect(sharing.shareTarotReceipt).toHaveBeenCalledWith(expect.any(Blob), "hint.png",
    expect.objectContaining({ url: base + "/download#cards=v1.2026-12-01.daily.19-sun" })));
  fireEvent.click(screen.getByRole("button", { name: "Back" }));
  expect(await screen.findByText("The Sun")).toBeTruthy();
});

it("can print again after tapping a later screenshot taken inside the first printer", async () => {
  mount(true);
  take("card");
  await screen.findByAltText("Your receipt as it will be shared");
  fireEvent.click(screen.getByText("Print as receipt"));
  await screen.findByTestId("daily-receipt-paper");
  take("printer");
  fireEvent.click(screen.getByRole("button", { name: "Share screenshot" }));
  await screen.findByAltText("Your receipt as it will be shared");
  fireEvent.click(screen.getByText("Print as receipt"));
  expect(await screen.findByTestId("daily-receipt-paper")).toBeTruthy();
  expect(screen.getAllByRole("dialog")).toHaveLength(1);
});
