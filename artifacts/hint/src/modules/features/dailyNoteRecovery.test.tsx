// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { DailyPull } from "@workspace/api-client-react";
import { DailyPullView } from "./DailyPullView";
import { readTextDraft, textDraftKey } from "../../lib/textDraft";

const state = vi.hoisted(() => ({ draws: [] as Array<(pull: DailyPull) => void>, update: vi.fn(), receipt: null as Record<string, unknown> | null, offline: false, open: vi.fn(), days: [] as string[] }));
vi.mock("@workspace/api-client-react", () => ({
  useGetOrCreateDailyPull: () => ({ mutate: (_: unknown, callbacks: { onSuccess: (pull: DailyPull) => void }) => state.draws.push(callbacks.onSuccess) }),
  useUpdateDailyPull: () => ({ mutateAsync: state.update, isPending: false }),
}));
vi.mock("../../lib/useReadingDays", () => ({ useReadingDays: () => ({ data: state.days }) }));
vi.mock("../../lib/useProfile", () => ({ useProfile: () => ({ profile: null }) }));
vi.mock("../../lib/useDailyTarotDay", () => ({ useDailyTarotDay: () => "2026-09-10" }));
vi.mock("../../lib/dailyReceipts", () => ({
  getCachedDailyReceipt: () => null,
  getSavedOpenedDailyReceipt: () => null,
  getOrCreateDailyReceipt: () => {
    if (state.offline) return Promise.reject(new Error("offline"));
    return state.receipt ? Promise.resolve(state.receipt) : new Promise(() => {});
  },
  openDailyReceipt: state.open,
  subscribeToDailyReceiptFallbacks: () => () => {},
}));
vi.mock("../receipt-printer/ReceiptShareDialog", () => ({ DailyReceiptButton: () => <button>Keep card</button> }));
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
  state.receipt = null; state.offline = false; state.open.mockReset();
  state.draws.length = 0; state.update.mockReset();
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

it("an earlier date's save and initial response never replace the selected date's note", async () => {
  let finish!: (value: DailyPull) => void;
  state.update.mockImplementation(() => new Promise<DailyPull>(resolve => { finish = resolve; }));
  render(<DailyPullView />);
  const note = screen.getByTestId("input-pull-note") as HTMLTextAreaElement;
  fireEvent.change(note, { target: { value: "September tenth note" } }); fireEvent.blur(note);
  fireEvent.click(screen.getByRole("button", { name: /^Next / }));
  await act(async () => state.draws[1]!(pull("September eleventh note", "2026-09-11")));
  await act(async () => finish(pull("September tenth note")));
  await act(async () => state.draws[0]!(pull("Old September tenth note")));
  expect(note.value).toBe("September eleventh note");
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
  expect(screen.getByText(/00:00 UTC/)).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: /^Next / }));
  expect(screen.queryByText(/still sealed/)).toBeNull();
});

it("distinguishes the period score from saved activity even with no readings", () => {
  render(<DailyPullView />);
  fireEvent.click(screen.getByRole("button", { name: "Week" }));
  expect(screen.getByText(/symbolic scores/i)).toBeTruthy();
  expect(screen.getByText("Days read").nextElementSibling?.textContent).toBe("0");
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
