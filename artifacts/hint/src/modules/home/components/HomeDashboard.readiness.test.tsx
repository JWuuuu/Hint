/** @vitest-environment jsdom */
import { act, cleanup, fireEvent, render, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { decorationsCovered } from "../../../lib/decorationCover";
import { getAnonId } from "../../../lib/identity";
import { saveLocalDailyReading } from "../../readings/localDailyReadings";
import { HomeDashboard } from "./HomeDashboard";
import { translateText } from "../../../lib/LocalizedText";
import { LANGUAGE_OPTIONS, LanguageProvider } from "../../../lib/i18n";
import { getDailyPullById } from "../data/dailyPulls";
const state = vi.hoisted(() => ({ day: "2026-11-10", restore: vi.fn(), open: vi.fn(), saved: null as Record<string, unknown> | null }));
vi.mock("../../../lib/useDailyTarotDay", () => ({ useDailyTarotDay: () => state.day }));
vi.mock("../../../lib/useProfile", () => ({ useProfile: () => ({ profile: null }) }));
vi.mock("../../../lib/dailyReceipts", () => ({ getOrCreateDailyReceipt: () => state.restore(), openDailyReceipt: () => state.open(), getCachedDailyReceipt: () => null, getSavedOpenedDailyReceipt: () => state.saved, subscribeToDailyReceiptFallbacks: () => () => undefined, parseServerDailyKey: (day: string) => new Date(`${day}T12:00:00`) }));
vi.mock("../../../components/mascot/HintGuide", () => ({ HintGuideSlot: () => null, useHintGuideGesture: () => undefined }));
vi.mock("../../../components/mascot/RoomCompanion", () => ({ HintCorner: () => null }));
vi.mock("../../../components/mascot/useDailyDelivery", () => ({ useDailyDelivery: () => ({ active: false, delivered: false, target: { current: null }, handoff: 1, materialVisible: true }) }));
vi.mock("../../../components/mascot/useDailyReveal", () => ({ useDailyReveal: () => ({ flipped: false, detailsReady: false, rotation: 0, flip: () => undefined }) }));
vi.mock("../../../lib/feedback", () => ({ triggerFeedback: () => undefined }));
vi.mock("../../../lib/motionPolicy", () => ({ useMotionPolicy: () => ({ reduced: true, pageVisible: true }) }));
vi.mock("../../../lib/mobile/appLifecycle", () => ({ addNativeAppStateListener: async () => async () => undefined }));
vi.mock("../../receipt-printer/DailyReceiptButton", () => ({ DailyReceiptButton: () => null }));
function receipt(opened = false, day = state.day) { return { id: "fictional", anonId: "reader", dailyKey: day, assignedCardId: "17-star", source: "server", openedAt: opened ? `${day}T12:00:00Z` : null, syncStatus: "synced" }; }
function deferred() { let resolve!: (v: ReturnType<typeof receipt>) => void; const promise = new Promise<ReturnType<typeof receipt>>(r => { resolve = r; }); return { promise, resolve }; }
const theme = () => document.querySelector(".hint-home-theme-title")!.textContent!.trim();
const mount = () => render(<LanguageProvider><HomeDashboard /></LanguageProvider>);
beforeEach(() => { localStorage.clear(); state.saved = null; state.day = "2026-11-10"; state.restore.mockReset(); state.open.mockReset(); vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} }); vi.stubGlobal("IntersectionObserver", class { observe() {} unobserve() {} disconnect() {} }); });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

it.each(LANGUAGE_OPTIONS)("labels the Today card before and after opening in $code", async ({ code }) => {
  localStorage.setItem("hint-language", code);
  state.restore.mockResolvedValue(receipt(false));
  const sealed = mount();
  const trigger = await sealed.findByRole("button", { name: translateText("Reveal Today’s Hint", code) });
  expect(trigger.dataset.testid).toBe("home-reveal-action");
  expect(sealed.queryAllByRole("button", { name: "" })).toHaveLength(0);
  sealed.unmount();
  state.restore.mockResolvedValue(receipt(true));
  const opened = mount();
  expect(await opened.findByRole("button", { name: translateText("View card again", code) })).toBeTruthy();
  expect(opened.queryAllByRole("link", { name: "" })).toHaveLength(0);
});

it.each([false, true])("does not publish a provisional theme before authoritative restore (opened=%s)", async opened => {
  const pending = deferred(); state.restore.mockReturnValue(pending.promise); const view = mount();
  expect(theme()).toBe(""); expect(view.getByText("Checking today's signal...")).toBeTruthy();
  await act(async () => pending.resolve(receipt(opened)));
  // An unturned card keeps its theme to itself; see the sealed-energy test below.
  if (!opened) { expect(theme()).toBe(""); return; }
  expect(theme()).toBe("Hope"); expect(document.querySelector(".hint-home-theme-copy")!.textContent).toBe("Let one hopeful action be enough.");
});
it("shows no energy, theme or scores until today's card is turned", async () => {
  state.restore.mockResolvedValue(receipt(false)); const view = mount();
  await view.findByText("Flip today’s card to see your energy.");
  expect(theme()).toBe("");
  expect(document.querySelector(".hint-home-energy")!.getAttribute("data-sealed")).toBe("true");
  expect(document.querySelector(".hint-home-energy-value")!.textContent).toBe("–/100");
  expect([...document.querySelectorAll(".hint-home-score-number")].map(node => node.textContent)).toEqual(["–", "–", "–", "–", "–"]);
  expect((view.getByRole("button", { name: "See details" }) as HTMLButtonElement).disabled).toBe(true);
});
it("shows the energy once the card has been turned", async () => {
  state.restore.mockResolvedValue(receipt(true)); const view = mount();
  await waitFor(() => expect(theme()).toBe("Hope"));
  expect(document.querySelector(".hint-home-energy")!.hasAttribute("data-sealed")).toBe(false);
  expect(document.querySelector(".hint-home-energy-value")!.textContent).toMatch(/^\d+\/100$/);
  expect((view.getByRole("button", { name: "See details" }) as HTMLButtonElement).disabled).toBe(false);
});
it("keeps unavailable copy accurate and restores the theme after reconnect", async () => {
  state.restore.mockRejectedValueOnce(new Error("offline")).mockResolvedValue(receipt(true)); const view = mount();
  await view.findByText("We couldn't connect to Today's Hint. Reconnect to load your card."); expect(theme()).toBe("");
  expect(view.queryByText("Checking today's signal...")).toBeNull();
  expect(view.queryByText("Preparing Today’s Hint")).toBeNull();
  expect(view.queryByText("Preparing")).toBeNull();
  expect(view.getByRole("button", { name: "Retry" })).toBeTruthy();
  await act(async () => window.dispatchEvent(new Event("online"))); await waitFor(() => expect(theme()).toBe("Hope"));
});
it("uses the first Japanese keyword for the compact theme without changing the full card copy", async () => {
  localStorage.setItem("hint-language", "ja"); state.restore.mockResolvedValue(receipt(true));
  mount(); await waitFor(() => expect(theme()).toBe("希望"));
  expect(getDailyPullById("17-star", "ja")!.keyword).toBe("希望・再生・ひらめき");
});
it("does not expose yesterday's theme during rollover or accept its late response", async () => {
  state.restore.mockResolvedValueOnce(receipt(true)); const view = mount(); await waitFor(() => expect(theme()).toBe("Hope"));
  const pending = deferred(); state.restore.mockReturnValue(pending.promise); state.day = "2026-11-11";
  view.rerender(<LanguageProvider><HomeDashboard /></LanguageProvider>); expect(theme()).toBe("");
  await act(async () => pending.resolve(receipt(false, "2026-11-10"))); expect(theme()).toBe("");
});

it("keeps an opened cached card visible after an offline relaunch", async () => {
  state.saved = { ...receipt(true), displayOnly: true };
  state.restore.mockRejectedValue(new Error("offline")); const view = mount();
  await view.findByText("Saved on this phone. Reconnect to refresh.");
  expect(theme()).toBe("Hope");
  expect((view.getByTestId("home-reveal-trigger") as HTMLButtonElement).disabled).toBe(false);
  expect(state.open).not.toHaveBeenCalled();
});

it("offers a working retry to a fresh offline reader", async () => {
  state.restore.mockRejectedValueOnce(new Error("offline")).mockResolvedValue(receipt(false));
  const view = mount(); await view.findByText("We couldn't connect to Today's Hint. Reconnect to load your card.");
  fireEvent.click(view.getByRole("button", { name: "Retry" }));
  await waitFor(() => expect((view.getByTestId("home-reveal-action") as HTMLButtonElement).disabled).toBe(false));
  expect(state.restore).toHaveBeenCalledTimes(2);
  expect(state.open).not.toHaveBeenCalled();
});

it("shows the same next letter offline and online until the local day changes", async () => {
  state.saved = { ...receipt(true), displayOnly: true };
  state.restore.mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce(receipt(true));
  const view = mount();
  await view.findByText("Saved on this phone. Reconnect to refresh.");
  expect(view.getByText(/Next letter/).getAttribute("datetime")).toBe(new Date("2026-11-11T00:00:00").toISOString());
  await act(async () => { window.dispatchEvent(new Event("online")); });
  expect(view.queryByText(/Saved on this phone/)).toBeNull();
  expect(view.getByText(/Next letter/).getAttribute("datetime")).toBe(new Date("2026-11-11T00:00:00").toISOString());
  state.day = "2026-11-11";
  state.saved = null;
  state.restore.mockResolvedValue(receipt(false));
  await act(async () => { view.rerender(<LanguageProvider><HomeDashboard /></LanguageProvider>); });
  expect(view.queryByText(/Next letter/)).toBeNull();
  expect(state.open).not.toHaveBeenCalled();
});

it("keeps the original line until this reader has an earlier letter, then replaces it only while sealed", async () => {
  const other = { id: "daily-2026-11-09", anonId: "another-reader", cardId: "19-sun", createdAt: "2026-11-09T18:00:00Z" };
  localStorage.setItem("hint_local_daily_readings", JSON.stringify([
    other, { ...other, anonId: getAnonId(), cardId: "not-a-card" },
  ]));
  state.restore.mockResolvedValueOnce(receipt()).mockResolvedValue(receipt(true));
  const view = mount();
  await view.findByTestId("home-reveal-action");
  const line = () => view.container.querySelector(".hint-home-card-copy")!.textContent;
  expect(line()).toBe("The universe left you a little note.");
  act(() => {
    saveLocalDailyReading(getDailyPullById("19-sun"), new Date(2026, 10, 7, 12));
    saveLocalDailyReading(getDailyPullById("17-star"), new Date(2026, 10, 8, 12));
    saveLocalDailyReading(getDailyPullById("19-sun"), new Date(2026, 10, 10, 12));
    saveLocalDailyReading(getDailyPullById("19-sun"), new Date(2026, 10, 11, 12));
  });
  expect(line()).toBe("Your last letter: The Star, Nov 8");
  expect(view.container.querySelector(".hint-home-card-copy time")?.getAttribute("datetime")).toBe("2026-11-08");
  expect(theme()).toBe("");
  await act(async () => { window.dispatchEvent(new Event("focus")); });
  expect(line()).not.toContain("Your last letter");
  expect(state.open).not.toHaveBeenCalled();
});

it.each(LANGUAGE_OPTIONS)("uses the saved day and the current language for yesterday's card in $code", async ({ code }) => {
  localStorage.setItem("hint-language", code);
  const letter = { id: "daily-2025-12-31", anonId: getAnonId(), cardId: "19-sun", createdAt: "2026-01-01T03:00:00Z" };
  localStorage.setItem("hint_local_daily_readings", JSON.stringify([letter]));
  state.restore.mockResolvedValue(receipt());
  const view = mount();
  await view.findByTestId("home-reveal-action");
  const line = view.container.querySelector(".hint-home-card-copy")!;
  expect(line.textContent).toContain(getDailyPullById("19-sun", code).cardName);
  expect(line.querySelector("time")?.getAttribute("datetime")).toBe("2025-12-31");
  expect(line.textContent).toContain("2025");
  if (code !== "en") expect(line.textContent).not.toContain("Your last letter");
  localStorage.setItem(`hint_history_cleared_v1:${getAnonId()}`, "2026-01-01");
  act(() => { window.dispatchEvent(new Event("storage")); });
  expect(line.querySelector("time")).toBeNull();
  expect(state.open).not.toHaveBeenCalled();
});

it("retries preparation without opening a card and ignores the superseded read", async () => {
  const first = deferred();
  state.restore.mockReturnValueOnce(first.promise).mockResolvedValue(receipt(false));
  const view = mount();
  expect(view.getByRole("button", { name: "Preparing · Retry" })).toBeTruthy();
  fireEvent.click(view.getByRole("button", { name: "Retry" }));
  await view.findByTestId("home-reveal-action");
  await act(async () => first.resolve(receipt(true)));
  expect(state.restore).toHaveBeenCalledTimes(2);
  expect(view.queryByRole("button", { name: "Retry" })).toBeNull();
  expect(theme()).toBe("");
  expect(state.open).not.toHaveBeenCalled();
});

it("lets the calendar retry offline and keeps reveal a separate tap", async () => {
  state.restore.mockRejectedValueOnce(new Error("offline")).mockResolvedValue(receipt());
  const view = mount();
  await view.findByRole("button", { name: "Offline · Retry" });
  fireEvent.click(view.getByRole("button", { name: "Your check-in calendar" }));
  const calendar = within(view.getByRole("dialog"));
  expect(decorationsCovered()).toBe(true);
  fireEvent.click(calendar.getByRole("button", { name: "Offline · Retry" }));
  await calendar.findByRole("button", { name: "Reveal +1" });
  fireEvent.click(calendar.getByRole("button", { name: "Close" }));
  await waitFor(() => expect(decorationsCovered()).toBe(false));
  expect(state.restore).toHaveBeenCalledTimes(2);
  expect(state.open).not.toHaveBeenCalled();
});

it("always offers refresh with a display-only letter, even before the restore times out", async () => {
  state.saved = { ...receipt(true), displayOnly: true };
  state.restore.mockReturnValueOnce(deferred().promise).mockResolvedValue(receipt(true));
  const view = mount();
  await view.findByText("Saved on this phone. Reconnect to refresh.");
  fireEvent.click(view.getByRole("button", { name: "Retry" }));
  await waitFor(() => expect(view.queryByText(/Saved on this phone/)).toBeNull());
  expect(theme()).toBe("Hope");
  expect(state.restore).toHaveBeenCalledTimes(2);
  expect(state.open).not.toHaveBeenCalled();
});
