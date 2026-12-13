// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { DailyPull, DailyPullResult } from "@workspace/api-client-react";
import { DailyPullView } from "./DailyPullView";
import { getDailyReport } from "../home/data/dailyReport";
import { readTextDraft, textDraftKey, writeTextDraft } from "../../lib/textDraft";

const state = vi.hoisted(() => ({ day: "2026-09-10", read: vi.fn(), failures: [] as Array<(error?: unknown) => void>, draws: [] as Array<(pull: DailyPullResult) => void>, update: vi.fn(), receipt: null as Record<string, unknown> | null, offline: false, open: vi.fn(), days: [] as string[] }));
vi.mock("@workspace/api-client-react", () => ({
  useGetOrCreateDailyPull: () => ({ mutate: (request: unknown, callbacks: { onSuccess: (pull: DailyPullResult) => void; onError: (error?: unknown) => void }) => {
    state.read(request);
    state.draws.push(callbacks.onSuccess);
    state.failures.push(error => callbacks.onError?.(error));
  } }),
  useUpdateDailyPull: () => ({ mutateAsync: state.update, isPending: false }),
}));
vi.mock("../../lib/useReadingDays", () => ({ useReadingDays: () => ({ data: state.days }) }));
vi.mock("../../lib/useProfile", () => ({ useProfile: () => ({ profile: null }) }));
vi.mock("../../lib/useDailyTarotDay", () => ({ useDailyTarotDay: () => state.day }));
vi.mock("../../lib/dailyReceipts", () => ({
  getCachedDailyReceipt: (_: string, options: { dailyKey?: string }) => options?.dailyKey === state.receipt?.dailyKey ? state.receipt : null,
  getSavedOpenedDailyReceipt: () => null,
  getOrCreateDailyReceipt: () => {
    if (state.offline) return Promise.reject(new Error("offline"));
    return state.receipt ? Promise.resolve(state.receipt) : new Promise(() => {});
  },
  openDailyReceipt: state.open,
  subscribeToDailyReceiptFallbacks: () => () => {},
}));
vi.mock("../receipt-printer/DailyReceiptButton", () => ({ DailyReceiptButton: () => <button>Keep card</button> }));
vi.mock("../../lib/i18n", async importOriginal => {
  const original = await importOriginal<typeof import("../../lib/i18n")>();
  return { ...original, useLanguage: () => ({ language: "en", t: (key: string) => original.TRANSLATIONS.en[key] ?? key }) };
});

const pull = (note: string, date = "2026-09-10") => ({
  anonId: "note-recovery-fixture", pullDate: date, cardId: "0-fool", cardName: "The Fool", whisper: "A beginning", note,
  isFlipped: true, createdAt: "2026-09-10T12:00:00Z",
}) as DailyPull;
const draftKey = textDraftKey("daily", "note-recovery-fixture", "2026-09-10");

beforeEach(() => {
  localStorage.clear(); sessionStorage.clear(); localStorage.setItem("hint_anon_id", "note-recovery-fixture");
  state.day = "2026-09-10";
  state.read.mockReset();
  state.days = [];
  state.receipt = null; state.offline = false; state.open.mockReset();
  state.failures.length = 0; state.draws.length = 0; state.update.mockReset();
});
afterEach(cleanup);

it("does not display an assigned card until the server has saved its reveal", async () => {
  render(<DailyPullView />);
  await act(async () => state.draws[0]!({ ...pull(""), isFlipped: false }));
  expect(document.querySelector(".hint-daily-report")!.getAttribute("data-daily-card-id")).toBeNull();
  expect(screen.getByRole("link", { name: "Go to Today" }).getAttribute("href")).toBe("/app");
  await act(async () => state.draws[0]!(pull("")));
  expect(document.querySelector(".hint-daily-report")!.getAttribute("data-daily-card-id")).toBe("0-fool");
  expect(screen.queryByText(/still sealed/)).toBeNull();
  expect(screen.queryByText(/Checking today's signal/)).toBeNull();
});

it("a late initial Daily response cannot replace a newer successfully saved note", async () => {
  state.update.mockResolvedValue(pull("My newly saved note"));
  render(<DailyPullView />);
  const note = screen.getByTestId("input-pull-note") as HTMLTextAreaElement;
  fireEvent.change(note, { target: { value: "My newly saved note" } });
  fireEvent.blur(note);
  await waitFor(() => expect(readTextDraft(draftKey)).toBeNull());
  await act(async () => state.draws[0]!(pull("Old server note")));
  expect(note.value).toBe("My newly saved note");
  fireEvent.blur(note);
  expect(state.update).toHaveBeenCalledTimes(1);
});

it("a late initial response and save acknowledgment preserve text edited while saving", async () => {
  let finish!: (value: DailyPull) => void;
  state.update.mockImplementation(() => new Promise<DailyPull>(resolve => { finish = resolve; }));
  render(<DailyPullView />);
  const note = screen.getByTestId("input-pull-note") as HTMLTextAreaElement;
  fireEvent.change(note, { target: { value: "First version" } }); fireEvent.blur(note);
  fireEvent.change(note, { target: { value: "Second version" } });
  await act(async () => finish(pull("First version")));
  await act(async () => state.draws[0]!(pull("Old server note")));
  expect(note.value).toBe("Second version");
  expect(readTextDraft(draftKey)?.text).toBe("Second version");
});

it("the initial server note still hydrates an untouched note field", async () => {
  render(<DailyPullView />);
  await act(async () => state.draws[0]!(pull("Previously saved note")));
  expect((screen.getByTestId("input-pull-note") as HTMLTextAreaElement).value).toBe("Previously saved note");
  fireEvent.blur(screen.getByTestId("input-pull-note"));
  expect(state.update).not.toHaveBeenCalled();
});

it("another date's save and initial response never replace the selected date's note", async () => {
  let finish!: (value: DailyPull) => void;
  state.update.mockImplementation(() => new Promise<DailyPull>(resolve => { finish = resolve; }));
  render(<DailyPullView />);
  const note = screen.getByTestId("input-pull-note") as HTMLTextAreaElement;
  fireEvent.change(note, { target: { value: "September tenth note" } }); fireEvent.blur(note);
  fireEvent.click(screen.getByRole("button", { name: /^Previous / }));
  await act(async () => state.draws[1]!(pull("September ninth note", "2026-09-09")));
  await act(async () => finish(pull("September tenth note")));
  await act(async () => state.draws[0]!(pull("Old September tenth note")));
  expect(note.value).toBe("September ninth note");
  expect(readTextDraft(draftKey)).toBeNull();
});

it("entering Daily and focusing it again never opens today's assigned card", async () => {
  state.receipt = { dailyKey: "2026-09-10", assignedCardId: "0-fool", openedAt: null };
  render(<DailyPullView />);
  await act(async () => { await Promise.resolve(); window.dispatchEvent(new Event("focus")); });
  expect(state.open).not.toHaveBeenCalled();
  expect(document.querySelector(".hint-daily-report")!.getAttribute("data-daily-card-id")).toBeNull();
  expect(screen.getByText(/still sealed/)).toBeTruthy();
  expect(screen.getByRole("link", { name: "Go to Today" }).getAttribute("href")).toBe("/app");
  expect(screen.queryByText(/Checking today's signal/)).toBeNull();
  expect(screen.queryByText(/A saved daily card/)).toBeNull();
  expect(screen.getByText(/midnight/)).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: /^Next / }));
  expect(screen.queryByText(/still sealed/)).toBeNull();
});

it("never reveals a sealed card from a late pull, calendar visit, period change or reconnection", async () => {
  state.receipt = { dailyKey: state.day, assignedCardId: "0-fool", openedAt: null };
  state.days = [state.day];
  render(<DailyPullView />);
  await act(async () => state.draws[0]!(pull("Existing note")));
  expect(screen.getByDisplayValue("Existing note")).toBeTruthy();
  expect(screen.getByText("symbolic score")).toBeTruthy();
  expect(screen.getByText("5 symbolic signals")).toBeTruthy();
  expect(screen.getByText(/still sealed/)).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Week" }));
  expect(screen.getByText("No letters opened in this period.")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Day" }));
  fireEvent.click(screen.getByTestId("button-calendar-jump"));
  expect(document.querySelector("[data-saved-day]")).toBeNull();
  fireEvent.keyDown(document.activeElement!, { key: "Escape" });
  await act(async () => { window.dispatchEvent(new Event("online")); });
  expect(document.querySelector("[data-daily-card-id]")).toBeNull();
  expect(screen.queryByText("Keep card")).toBeNull();
  expect(state.open).not.toHaveBeenCalled();
  expect(state.update).not.toHaveBeenCalled();
  expect(localStorage.getItem("hint_local_daily_readings")).toBeNull();
});

it.each(["Week", "Month", "Year"])("%s shows only an empty line or a count until three distinct Daily letters are open", period => {
  state.days = ["2026-09-07T17:00:00Z", "2026-09-11", "2026-02-30", "2026-09-07"];
  localStorage.setItem("hint_history_cleared_v1:note-recovery-fixture", "2026-09-07");
  localStorage.setItem("hint_local_daily_readings", JSON.stringify([
    { id: "daily-2026-09-08", anonId: "different-owner", cardId: "17-star" },
    { id: "daily-2026-09-09", anonId: "note-recovery-fixture", cardId: null },
  ]));
  const view = render(<DailyPullView />);
  fireEvent.click(screen.getByRole("button", { name: period }));
  expect(screen.getByText("No letters opened in this period.")).toBeTruthy();
  for (const [day, count] of [["2026-09-08", "1 letter opened"], ["2026-09-09", "2 letters opened"]] as const) {
    state.days = [...state.days, day, day];
    view.rerender(<DailyPullView />);
    expect(screen.getByText(count)).toBeTruthy();
    expect(screen.queryByText("Best day")).toBeNull();
    expect(screen.queryByText("symbolic score")).toBeNull();
  }
  expect(state.open).not.toHaveBeenCalled();
});

it.each(["Week", "Month", "Year"])("%s averages only opened dates and chooses its best day among them", period => {
  const opened = ["2026-09-07", "2026-09-08", "2026-09-09"];
  state.days = [opened[0]!, opened[1]!, "2026-09-10T17:00:00Z", "2026-09-11"];
  // Use the saved calendar day even when the reader has moved to another time zone.
  localStorage.setItem("hint_local_daily_readings", JSON.stringify([
    { id: "daily-2026-09-08", anonId: "note-recovery-fixture", cardId: "0-fool", createdAt: "2026-09-08T10:00:00Z" },
    { id: "daily-2026-09-09", anonId: "note-recovery-fixture", cardId: "17-star", createdAt: "2026-09-10T12:00:00Z" },
  ]));
  const reports = opened.map(day => getDailyReport({ date: new Date(day + "T12:00:00"), anonId: "note-recovery-fixture" }));
  const best = reports.reduce((a, b) => a.overallScore >= b.overallScore ? a : b);
  const bestDate = new Date(best.date + "T12:00:00").toLocaleDateString("en", { month: "short", day: "numeric" });
  const average = (scores: number[]) => String(Math.round(scores.reduce((a, b) => a + b) / scores.length));
  render(<DailyPullView />);
  fireEvent.click(screen.getByRole("button", { name: period }));
  expect(screen.getByText("Days read").nextElementSibling?.textContent).toBe("3");
  expect(screen.getByText("Best day").nextElementSibling?.textContent).toBe(bestDate + " · " + best.overallScore);
  expect(screen.getByText("symbolic score").previousElementSibling?.textContent).toBe(average(reports.map(r => r.overallScore)));
  for (const [i, score] of reports[0]!.scores.entries()) {
    expect(screen.getByText(score.label).nextElementSibling?.textContent).toBe(average(reports.map(r => r.scores[i]!.score)));
  }
  expect(screen.getByText(reports[1]!.suggestion)).toBeTruthy();
  expect(screen.getByText(reports[1]!.avoid)).toBeTruthy();
  expect(state.open).not.toHaveBeenCalled();
  expect(state.draws).toHaveLength(1);
});

it("keeps an offline failure distinct from a sealed card and recovers on reconnect", async () => {
  state.offline = true;
  render(<DailyPullView />);
  expect(await screen.findByText(/daily reading is temporarily unavailable/)).toBeTruthy();
  expect(screen.queryByText(/still sealed/)).toBeNull();
  state.offline = false;
  state.receipt = { dailyKey: "2026-09-10", assignedCardId: "0-fool", openedAt: null };
  await act(async () => { window.dispatchEvent(new Event("online")); });
  expect(screen.getByText(/still sealed/)).toBeTruthy();
  expect(screen.queryByText(/temporarily unavailable/)).toBeNull();
  expect(state.open).not.toHaveBeenCalled();
});

it("restores a missing note on reconnect without leaving Daily or opening the card", async () => {
  render(<DailyPullView />);
  await act(async () => state.failures[0]!());
  await act(async () => { window.dispatchEvent(new Event("online")); window.dispatchEvent(new Event("focus")); });
  expect(state.draws).toHaveLength(2);
  await act(async () => state.draws[1]!(pull("Yesterday I was nervous.")));
  expect((screen.getByTestId("input-pull-note") as HTMLTextAreaElement).value).toBe("Yesterday I was nervous.");
  expect(state.open).not.toHaveBeenCalled();
  expect(state.update).not.toHaveBeenCalled();
});

it("keeps a local draft when a retried note arrives", async () => {
  render(<DailyPullView />);
  await act(async () => state.failures[0]!());
  const note = screen.getByTestId("input-pull-note") as HTMLTextAreaElement;
  fireEvent.change(note, { target: { value: "Written offline" } });
  fireEvent.click(screen.getByRole("button", { name: "Retry" }));
  await act(async () => state.draws[1]!(pull("Older note")));
  expect(note.value).toBe("Written offline");
  expect(readTextDraft(draftKey)?.text).toBe("Written offline");
  expect(screen.queryByText(/notes could not be loaded/)).toBeNull();
});

it("saves the last blurred edit after a slow save, even when the final edit clears the note", async () => {
  let finish!: (value: DailyPull) => void;
  state.update.mockImplementationOnce(() => new Promise<DailyPull>(resolve => { finish = resolve; }))
    .mockResolvedValueOnce(pull(""));
  render(<DailyPullView />);
  await act(async () => state.draws[0]!(pull("")));
  const note = screen.getByTestId("input-pull-note");
  for (const value of ["First", "Second", ""]) {
    fireEvent.change(note, { target: { value } });
    fireEvent.blur(note);
  }
  expect(state.update).toHaveBeenCalledTimes(1);
  await act(async () => finish(pull("First")));
  expect(state.update.mock.calls.map(([request]) => request.data.note)).toEqual(["First", ""]);
  expect(readTextDraft(draftKey)).toBeNull();
});

it("keeps the newest draft available for retry if its queued save fails", async () => {
  let finish!: (value: DailyPull) => void;
  state.update.mockImplementationOnce(() => new Promise<DailyPull>(resolve => { finish = resolve; }))
    .mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce(pull("Second"));
  render(<DailyPullView />);
  const note = screen.getByTestId("input-pull-note");
  for (const value of ["First", "Second"]) {
    fireEvent.change(note, { target: { value } });
    fireEvent.blur(note);
  }
  await act(async () => finish(pull("First")));
  expect(readTextDraft(draftKey)?.text).toBe("Second");
  const retry = screen.queryByRole("button", { name: /Retry saving/ });
  expect(retry).not.toBeNull();
  fireEvent.click(retry!);
  await waitFor(() => expect(readTextDraft(draftKey)).toBeNull());
  expect(state.update.mock.calls.map(([request]) => request.data.note)).toEqual(["First", "Second", "Second"]);
});

it("retries once if an offline read fails after reconnect, and ignores the old date after navigation", async () => {
  render(<DailyPullView />);
  await act(async () => {
    window.dispatchEvent(new Event("online"));
    window.dispatchEvent(new Event("online"));
    state.failures[0]!();
  });
  expect(state.draws).toHaveLength(2);
  await act(async () => state.failures[1]!());
  expect(state.draws).toHaveLength(2);
  fireEvent.click(screen.getByRole("button", { name: /^Previous / }));
  await act(async () => state.draws[2]!(pull("New date", "2026-09-09")));
  await act(async () => { window.dispatchEvent(new Event("online")); });
  expect(state.draws).toHaveLength(3);
  expect((screen.getByTestId("input-pull-note") as HTMLTextAreaElement).value).toBe("New date");
});

it("does not send a queued note after the local profile changes", async () => {
  let finish!: (value: DailyPull) => void;
  state.update.mockImplementationOnce(() => new Promise<DailyPull>(resolve => { finish = resolve; }));
  render(<DailyPullView />);
  const note = screen.getByTestId("input-pull-note");
  for (const value of ["First", "Second"]) {
    fireEvent.change(note, { target: { value } });
    fireEvent.blur(note);
  }
  localStorage.setItem("hint_anon_id", "another-profile");
  await act(async () => finish(pull("First")));
  expect(state.update).toHaveBeenCalledTimes(1);
  expect(readTextDraft(draftKey)?.text).toBe("Second");
});

it("keeps the newest save when Daily is reopened during an older write", async () => {
  let finish!: (value: DailyPull) => void;
  state.update.mockImplementationOnce(() => new Promise<DailyPull>(resolve => { finish = resolve; }))
    .mockImplementation(async ({ data }) => pull(data.note));
  const first = render(<DailyPullView />);
  const edit = (value: string) => {
    const field = screen.getByTestId("input-pull-note");
    fireEvent.change(field, { target: { value } });
    fireEvent.blur(field);
  };
  edit("First");
  edit("Queued");
  first.unmount();
  render(<DailyPullView />);
  edit("Newest");
  await act(async () => finish(pull("First")));
  expect(state.update.mock.calls.map(([request]) => request.data.note)).toEqual(["First", "Newest"]);
  expect((screen.getByTestId("input-pull-note") as HTMLTextAreaElement).value).toBe("Newest");
  expect(readTextDraft(draftKey)).toBeNull();
});

it("offers retry on the original date when a save fails on another day", async () => {
  let fail!: () => void;
  state.update.mockImplementationOnce(() => new Promise<DailyPull>((_, reject) => {
    fail = () => reject(new Error("offline"));
  })).mockResolvedValueOnce(pull("Keep this"));
  render(<DailyPullView />);
  const field = screen.getByTestId("input-pull-note");
  fireEvent.change(field, { target: { value: "Keep this" } });
  fireEvent.blur(field);
  fireEvent.click(screen.getByRole("button", { name: /^Next / }));
  await act(async () => fail());
  expect(screen.queryByRole("button", { name: /Retry saving/ })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: /^Previous / }));
  await act(async () => state.draws[1]!(pull("Old")));
  expect((screen.getByTestId("input-pull-note") as HTMLTextAreaElement).value).toBe("Keep this");
  const retry = screen.queryByRole("button", { name: /Retry saving/ });
  expect(retry).not.toBeNull();
  fireEvent.click(retry!);
  await waitFor(() => expect(readTextDraft(draftKey)).toBeNull());
  expect(state.update.mock.calls[1]![0].data.date).toBe("2026-09-10");
});

it.each([
  ["startup page", "<html>Loading</html>"],
  ["empty response", null],
  ["another date", pull("Keep this", "2026-09-09")],
  ["stale note", pull("Previous text")],
])("keeps the draft when a save returns %s until the correct note is confirmed", async (_, response) => {
  state.update.mockResolvedValueOnce(response).mockResolvedValueOnce(pull("Keep this"));
  render(<DailyPullView />);
  const note = screen.getByTestId("input-pull-note") as HTMLTextAreaElement;
  fireEvent.change(note, { target: { value: "Keep this" } });
  fireEvent.blur(note);
  const retry = await screen.findByRole("button", { name: /Retry saving/ });
  expect(readTextDraft(draftKey)?.text).toBe("Keep this");
  expect(state.update).toHaveBeenCalledTimes(1);
  fireEvent.click(retry);
  await waitFor(() => expect(readTextDraft(draftKey)).toBeNull());
  expect(note.value).toBe("Keep this");
  expect(state.open).not.toHaveBeenCalled();
});

it("loads and clears a saved note without revealing yesterday's sealed card", async () => {
  const saved = {
    anonId: "remote", pullDate: "2026-09-09", createdAt: "2026-09-09T23:59:59Z",
    noteOnly: true, isFlipped: false, note: "My words",
  } as const;
  state.update.mockResolvedValue({ ...saved, note: "" });
  render(<DailyPullView />);
  fireEvent.click(screen.getByRole("button", { name: /^Previous / }));
  await act(async () => state.draws[1]!(saved));
  const note = screen.getByTestId("input-pull-note") as HTMLTextAreaElement;
  expect(note.value).toBe("My words");
  expect(screen.queryByText("Keep card")).toBeNull();
  fireEvent.change(note, { target: { value: "" } });
  fireEvent.blur(note);
  await waitFor(() => expect(state.update).toHaveBeenCalledWith({
    data: expect.objectContaining({ date: state.day, historyDate: saved.pullDate, note: "", anonId: "note-recovery-fixture" }),
  }));
  await waitFor(() => expect(readTextDraft(textDraftKey("daily", "note-recovery-fixture", saved.pullDate))).toBeNull());
  expect(state.open).not.toHaveBeenCalled();
});

it("does not read or write future notes, including after reconnect", async () => {
  render(<DailyPullView />);
  fireEvent.click(screen.getByRole("button", { name: /^Next / }));
  const note = screen.getByTestId("input-pull-note") as HTMLTextAreaElement;
  expect(note.readOnly).toBe(true);
  expect(note.hidden).toBe(true);
  expect(screen.getByText(/from midnight on this date/)).toBeTruthy();
  fireEvent.change(note, { target: { value: "Tomorrow" } });
  fireEvent.blur(note);
  await act(async () => { window.dispatchEvent(new Event("online")); });
  expect(state.draws).toHaveLength(1);
  expect(state.update).not.toHaveBeenCalled();
  expect(readTextDraft(textDraftKey("daily", "note-recovery-fixture", "2026-09-11"))).toBeNull();
  expect(screen.queryByRole("button", { name: /Retry/ })).toBeNull();
});

it("preserves a future draft and enables it on its local date without opening the card", async () => {
  const tomorrow = "2026-09-11";
  const key = textDraftKey("daily", "note-recovery-fixture", tomorrow);
  writeTextDraft(key, "First day of school");
  const view = render(<DailyPullView />);
  fireEvent.click(screen.getByRole("button", { name: /^Next / }));
  const note = screen.getByDisplayValue("First day of school") as HTMLTextAreaElement;
  expect(note.readOnly).toBe(true);
  expect(note.hidden).toBe(false);
  fireEvent.blur(note);
  expect(screen.queryByRole("button", { name: /Retry/ })).toBeNull();
  expect(state.update).not.toHaveBeenCalled();
  expect(readTextDraft(key)?.text).toBe("First day of school");

  state.day = tomorrow;
  view.rerender(<DailyPullView />);
  await act(async () => state.draws[1]!({ ...pull("", tomorrow), isFlipped: false }));
  expect(note.readOnly).toBe(false);
  expect(note.value).toBe("First day of school");
  state.update.mockResolvedValue({ ...pull("I made a new friend", tomorrow), isFlipped: false });
  fireEvent.change(note, { target: { value: "I made a new friend" } });
  fireEvent.blur(note);
  await waitFor(() => expect(readTextDraft(key)).toBeNull());
  expect(state.update.mock.calls[0]![0].data.date).toBe(tomorrow);
  expect(state.open).not.toHaveBeenCalled();
});

it.each([
  [404, "DAILY_READING_NOT_FOUND"],
  [409, "DAILY_READING_EXPIRED"],
] as const)("keeps a past draft readable without offering impossible retries after %s %s", async (status, code) => {
  const key = textDraftKey("daily", "note-recovery-fixture", "2026-09-09");
  writeTextDraft(key, "Unsent");
  render(<DailyPullView />);
  fireEvent.click(screen.getByRole("button", { name: /^Previous / }));
  await act(async () => state.failures[1]!({ status, data: { code } }));
  const note = screen.getByDisplayValue("Unsent") as HTMLTextAreaElement;
  expect(note.readOnly).toBe(true);
  expect(screen.getByText(/no saved reading or note/)).toBeTruthy();
  fireEvent.blur(note);
  await act(async () => { window.dispatchEvent(new Event("online")); });
  expect(state.draws).toHaveLength(2);
  expect(state.update).not.toHaveBeenCalled();
  expect(readTextDraft(key)?.text).toBe("Unsent");
  expect(screen.queryByRole("button", { name: /Retry/ })).toBeNull();
});

it("keeps a draft when the server rejects a save for a date ahead of its clock", async () => {
  state.update.mockRejectedValueOnce({ status: 409, data: { code: "DAILY_READING_NOT_AVAILABLE" } });
  render(<DailyPullView />);
  const note = screen.getByTestId("input-pull-note") as HTMLTextAreaElement;
  fireEvent.change(note, { target: { value: "Still here" } });
  fireEvent.blur(note);
  expect(await screen.findByText(/from midnight on this date/)).toBeTruthy();
  expect(readTextDraft(draftKey)?.text).toBe("Still here");
  expect(screen.queryByRole("button", { name: /Retry/ })).toBeNull();
  fireEvent.blur(note);
  expect(state.update).toHaveBeenCalledTimes(1);
});

it.each([true, false])("respects the server history exclusion when revisiting an opened card (%s)", async historyExcluded => {
  state.receipt = {
    dailyKey: state.day, assignedCardId: "0-fool", openedAt: "2026-09-10T10:05:00Z", historyExcluded,
  };
  await act(async () => { render(<DailyPullView />); });
  const rows = JSON.parse(localStorage.getItem("hint_local_daily_readings") ?? "[]");
  expect(rows).toHaveLength(historyExcluded ? 0 : 1);
});

it.each([
  ["Week", "2026-12-06", "2026-12-07", "2026-11-23", "2026-11-29", "2026-11-30"],
  ["Month", "2026-12-31", "2027-01-01", "2026-11-01", "2026-11-30", "2026-12-01"],
  ["Year", "2026-12-31", "2027-01-01", "2025-01-01", "2025-12-31", "2026-01-01"],
])("keeps a browsed %s selected across rollover and includes both boundary dates once", (period, before, after, first, last, following) => {
  state.day = before;
  state.days = [first, first, last, following];
  const { rerender } = render(<DailyPullView />);
  fireEvent.click(screen.getByRole("button", { name: period }));
  fireEvent.click(screen.getByRole("button", { name: /^Previous / }));
  expect(screen.getByText("2 letters opened")).toBeTruthy();
  state.day = after;
  rerender(<DailyPullView />);
  expect(screen.getByText("2 letters opened")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: new RegExp("^Next " + period + "$", "i") }));
  expect(screen.getByText("1 letter opened")).toBeTruthy();
});

it("lets the current week advance when no other week was selected", () => {
  state.day = "2026-12-06";
  state.days = ["2026-12-07"];
  const { rerender } = render(<DailyPullView />);
  fireEvent.click(screen.getByRole("button", { name: "Week" }));
  expect(screen.getByText("No letters opened in this period.")).toBeTruthy();
  state.day = "2026-12-07";
  rerender(<DailyPullView />);
  expect(screen.getByText("1 letter opened")).toBeTruthy();
});

it("marks only saved daily cards, opens a past local card offline and returns to today", async () => {
  state.days = ["2026-09-01", "2026-09-02T12:00:00Z", "2026-09-12"];
  localStorage.setItem("hint_local_daily_readings", JSON.stringify([
    { id: "daily-2026-09-03", anonId: "other", cardId: "19-sun" },
    { id: "daily-2026-09-04", anonId: "note-recovery-fixture", cardId: "17-star" },
  ]));
  render(<DailyPullView />);
  const trigger = screen.getByTestId("button-calendar-jump");
  fireEvent.click(trigger);
  const calendar = screen.getByTestId("daily-calendar-jump-menu");
  const marked = Array.from(calendar.querySelectorAll("[data-saved-day]"), el => el.getAttribute("data-saved-day"));
  expect(marked).toEqual(["2026-09-01", "2026-09-04"]);
  fireEvent.click(calendar.querySelector('[data-saved-day="2026-09-04"]')!);
  await act(async () => state.failures.at(-1)!({ status: 503 }));
  expect(screen.getAllByText("The Star").length).toBeGreaterThan(0);
  expect(document.activeElement).toBe(trigger);
  fireEvent.click(screen.getByRole("button", { name: "Back to today" }));
  expect(screen.queryByText("The Star")).toBeNull();
  expect(state.open).not.toHaveBeenCalled();
});

it("uses distinct weekday labels and restores focus when the calendar is dismissed", () => {
  document.documentElement.lang = "zh-CN";
  try {
    render(<DailyPullView />);
    const trigger = screen.getByTestId("button-calendar-jump");
    fireEvent.click(trigger);
    const menu = screen.getByTestId("daily-calendar-jump-menu");
    expect(new Set(Array.from(menu.querySelectorAll("[data-weekday]"), el => el.textContent)).size).toBe(7);
    expect(menu.contains(document.activeElement)).toBe(true);
    fireEvent.keyDown(document.activeElement!, { key: "Escape" });
    expect(screen.queryByTestId("daily-calendar-jump-menu")).toBeNull();
    expect(document.activeElement).toBe(trigger);
  } finally { document.documentElement.lang = "en"; }
});

it("keeps energy task progress on return without checking tomorrow's tasks", () => {
  const view = render(<DailyPullView />);
  const task = () => document.querySelector(".hint-report-tasks button")!;
  fireEvent.click(task());
  expect(task().getAttribute("aria-pressed")).toBe("true");
  view.unmount();
  const reopened = render(<DailyPullView />);
  expect(task().getAttribute("aria-pressed")).toBe("true");
  state.day = "2026-09-11";
  reopened.rerender(<DailyPullView />);
  expect(task().getAttribute("aria-pressed")).toBe("false");
});

it("keeps checkmarks visible and explains when progress cannot be saved", () => {
  render(<DailyPullView />);
  const original = Storage.prototype.setItem;
  const storage = vi.spyOn(Storage.prototype, "setItem").mockImplementation(function(this: Storage, key, value) {
    if (!key.startsWith("hint_daily_tasks")) original.call(this, key, value);
  });
  try {
    const task = document.querySelector(".hint-report-tasks button")!;
    fireEvent.click(task);
    expect(task.getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByText(/only on this screen/i)).toBeTruthy();
  } finally { storage.mockRestore(); }
});

it.each([false, true])("keeps both adjacent weekdays and advice headings whole on iOS with enlarged text %s", large => {
  const styles = readFileSync("src/lib/mobile/ios-layout.css", "utf8");
  const type = readFileSync("src/lib/mobile/dynamic-type.css", "utf8");
  const view = render(<div data-hint-platform="ios" data-hint-large-text={large || undefined}>
    <style>{styles + type}</style>
    <DailyPullView />
  </div>);
  const strip = screen.getByTestId("daily-date-strip");
  for (const [date, name] of [["2026-09-09", "Wed"], ["2026-09-11", "Fri"]]) {
    const caption = strip.querySelector(`button[data-date="${date}"] > span`)!;
    expect(caption.textContent).toBe(name);
    expect(getComputedStyle(caption).whiteSpace).toBe("nowrap");
  }
  const advice = view.container.querySelectorAll(".hint-report-advice p:first-child");
  expect(Array.from(advice, label => label.textContent)).toEqual(["Suggest", "Avoid"]);
  for (const heading of advice) expect(getComputedStyle(heading).whiteSpace).toBe("nowrap");
});

it("keeps the selected date centered when the iPad window changes width without resetting the draft", () => {
  let resize: (() => void) | undefined;
  const disconnect = vi.fn();
  document.documentElement.dataset.hintPlatform = "ios";
  vi.stubGlobal("ResizeObserver", class {
    constructor(readonly callback: () => void) {}
    observe(element: Element) {
      if (element.getAttribute("data-testid") === "daily-date-strip") resize = this.callback;
    }
    disconnect = disconnect;
  });
  try {
    const view = render(<DailyPullView />);
    const strip = screen.getByTestId("daily-date-strip");
    const selected = strip.querySelector('[aria-pressed="true"]')!;
    const note = screen.getByTestId("input-pull-note") as HTMLTextAreaElement;
    fireEvent.change(note, { target: { value: "A thought before rotation" } });
    const dates = Array.from(strip.querySelectorAll("[data-date]"));
    expect(dates.map(date => date.getAttribute("data-distance"))).toEqual(["3", "2", "1", "0", "1", "2", "3"]);
    expect(selected.getAttribute("aria-label")).toBe("Thursday, September 10, 2026");
    expect(selected.textContent).toContain("Today");
    expect(dates[2]?.textContent).toContain("Wed");
    Object.defineProperty(strip, "clientWidth", { value: 320 });
    Object.defineProperties(selected, { offsetWidth: { value: 104 }, offsetLeft: { value: 324 } });
    resize?.();
    expect(strip.scrollLeft).toBe(216);
    expect(note.value).toBe("A thought before rotation");
    expect(state.update).not.toHaveBeenCalled();
    view.unmount();
    expect(disconnect).toHaveBeenCalled();
  } finally {
    vi.unstubAllGlobals();
    delete document.documentElement.dataset.hintPlatform;
  }
});

it("keeps the strip and request on the same local day through both March midnights and a rollback", () => {
  state.day = "2027-03-13";
  const view = render(<DailyPullView />);
  for (const day of ["2027-03-13", "2027-03-14", "2027-03-15", "2027-03-14"]) {
    state.day = day;
    view.rerender(<DailyPullView />);
    const strip = screen.getByTestId("daily-date-strip");
    expect(strip.querySelector('[aria-pressed="true"]')?.getAttribute("data-date")).toBe(day);
    expect(state.read).toHaveBeenLastCalledWith({ data: { anonId: "note-recovery-fixture", date: day } });
  }
  fireEvent.click(screen.getByRole("button", { name: /^Previous / }));
  expect(state.read).toHaveBeenLastCalledWith({ data: {
    anonId: "note-recovery-fixture", date: "2027-03-14", historyDate: "2027-03-13",
  } });
});
