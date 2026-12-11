// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { ReadingsView, ReadingDetailView } from "./ReadingsView";
import { saveLocalTarotReading } from "./localTarotReadings";
import { DEMO_RELIABILITY_COPY } from "../../lib/demoReliabilityCopy";
import type { HintLanguage } from "../../lib/i18n";

const state = vi.hoisted(() => ({ language: "es" as HintLanguage, readings: [] as Array<Record<string, unknown>>, isError: false, isPending: false, fetchStatus: "idle", refetch: vi.fn() }));
vi.mock("./useReadingsHistory", () => ({ useReadingsHistory: () => ({ data: state.readings, isPending: state.isPending, isError: state.isError, fetchStatus: state.fetchStatus, refetch: state.refetch }) }));
vi.mock("../../lib/i18n", async importOriginal => {
  const original = await importOriginal<typeof import("../../lib/i18n")>();
  return { ...original, useLanguage: () => ({ language: state.language, t: (key: string) => original.TRANSLATIONS[state.language][key] ?? key }) };
});
beforeEach(() => {
  state.readings = []; state.isError = false; state.isPending = false; state.fetchStatus = "idle"; state.refetch.mockReset();
  window.history.replaceState({}, "", "/app/readings/remote-reading");
  vi.stubGlobal("IntersectionObserver", class { observe() {} unobserve() {} disconnect() {} });
  localStorage.clear(); sessionStorage.clear(); localStorage.setItem("hint_anon_id", "history-copy-fixture");
  localStorage.setItem("hint_local_question_history_v1", JSON.stringify([{
    id: "question-fixture", anonId: "history-copy-fixture", question: "A private question", focus: "Self", spreadType: "single", createdAt: "2026-09-10T12:00:00Z",
  }]));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

for (const [language, reads, daily, questions, open] of [
  ["zh", "阅读", "每日牌", "提问", "查看解读"],
  ["es", "Lecturas", "Cartas diarias", "Preguntas", "Abrir lectura"],
  ["ja", "リーディング", "デイリーカード", "質問", "リーディングを見る"],
  ["ko", "리딩", "오늘의 카드", "질문", "리딩 보기"],
] as const) {
  it(`${language} renders contextual history counters and an action that opens the reading`, () => {
    state.language = language; render(<ReadingsView />);
    for (const label of [reads, daily, questions]) expect(screen.getAllByText(label, { exact: true }).length).toBeGreaterThan(0);
    expect(screen.getByRole("link", { name: open }).getAttribute("href")).toBe("/app/readings/question-fixture");
    expect(screen.queryByText("Reads", { exact: true })).toBeNull();
    expect(screen.queryByText("Asks", { exact: true })).toBeNull();
  });
}

const readingLinks = () => screen.queryAllByRole("link").map(link => link.getAttribute("href")).filter(href => /^\/app\/readings\/server-/.test(href ?? ""));

it("lists each reading once in All and keeps server-only records in their own filter", () => {
  state.language = "en";
  state.readings = [
    { id: "server-tarot", cardName: "Three cards", whisper: "Saved server words", spreadType: "three", question: null, territory: "tarot", createdAt: "2026-09-12T12:00:00Z" },
    { id: "server-daily", cardName: "The Star", whisper: "Saved daily words", spreadType: "daily-pull", question: null, territory: "daily", createdAt: "2026-09-11T12:00:00Z" },
  ];
  render(<ReadingsView />);
  expect(readingLinks().sort()).toEqual(["/app/readings/server-daily", "/app/readings/server-tarot"]);

  fireEvent.click(screen.getByRole("button", { name: /^Tarot/ }));
  expect(readingLinks()).toEqual(["/app/readings/server-tarot"]);
  expect(screen.getByText("Saved server words")).toBeTruthy();

  fireEvent.click(screen.getByRole("button", { name: /^Daily/ }));
  expect(readingLinks()).toEqual(["/app/readings/server-daily"]);
});

it("a new reader with the server down sees the error and the empty History, not a blank page", () => {
  state.language = "en"; state.isError = true;
  localStorage.removeItem("hint_local_question_history_v1");
  render(<ReadingsView />);
  expect(screen.getByText("History could not be loaded. Available local records are shown below.")).toBeTruthy();
  expect(screen.getByText("No readings or questions are saved on this device.")).toBeTruthy();
  expect(document.querySelector('.hr-ledger, a[href="/app/tarot"]')).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Retry" }));
  expect(state.refetch).toHaveBeenCalledOnce();
});

it.each(["pending", "error", "offline"])("remote-only detail distinguishes %s from confirmed absence", phase => {
  state.language = "en"; state.isPending = phase !== "error"; state.isError = phase === "error"; state.fetchStatus = phase === "offline" ? "paused" : phase === "pending" ? "fetching" : "idle";
  render(<ReadingDetailView />);
  expect(screen.queryByText("Reading not found")).toBeNull();
  expect(screen.getByRole("status")).toBeTruthy();
  if (phase !== "pending") { fireEvent.click(screen.getByRole("button", { name: "Retry" })); expect(state.refetch).toHaveBeenCalledOnce(); }
});

it("only reports missing detail after a successful empty list", () => {
  state.language = "en"; render(<ReadingDetailView />); expect(screen.getByText("Reading not found")).toBeTruthy();
});

it("keeps a cached detail visible beside its recoverable refresh error", () => {
  state.language = "en"; state.isError = true;
  state.readings = [{ id: "remote-reading", cardName: "The Star", whisper: "Saved remote words", spreadType: "daily-pull", question: null, territory: "daily", createdAt: "2026-09-11T12:00:00Z" }];
  render(<ReadingDetailView />); expect(screen.getByText("Saved remote words")).toBeTruthy(); expect(screen.getByRole("button", { name: "Retry" })).toBeTruthy();
});

it("keeps local records visible while a read is pending", () => {
  state.language = "en"; state.isPending = true; state.fetchStatus = "fetching"; render(<ReadingsView />);
  expect(screen.getByText("A private question")).toBeTruthy(); expect(document.querySelector(".hr-loading")).toBeNull();
});

it("paused empty History is offline, not a claim that nothing was saved", () => {
  state.language = "en"; state.isPending = true; state.fetchStatus = "paused"; localStorage.removeItem("hint_local_question_history_v1");
  render(<ReadingsView />); expect(screen.getByText(/You’re offline/)).toBeTruthy(); expect(document.querySelector(".hr-empty")).toBeNull();
});

it.each([
  ["local", "en", true],
  ["pending", "zh", true],
  ["ready", "es", false],
  [undefined, "ja", false],
] as const)("keeps the %s interpretation label consistent in the archive and detail", (interpretationStatus, language, general) => {
  state.language = language;
  const { reading } = saveLocalTarotReading({
    id: "remote-reading", spreadType: "single", spreadLabel: "One card", interpretationStatus,
    shortAnswer: "Saved answer", questionMeaning: "Pause.", cardMeanings: ["Signal: Begin."],
    cards: [{ cardId: "0-fool", name: "The Fool", orientation: "upright", positionLabel: "Signal", keywords: [] }],
  });
  // Server summaries lack interpretation status. The detail opens the local reading for this id.
  state.readings = [{ id: reading.id, cardName: "One card", whisper: "Remote summary",
    spreadType: "single", territory: "tarot", createdAt: reading.createdAt }];
  const notice = DEMO_RELIABILITY_COPY[language]["tarot.flow.chat.fallback"]!;
  const view = render(<ReadingsView />);
  const entry = screen.getByText("Saved answer").closest("a")!;
  expect(entry.getAttribute("href")).toBe("/app/readings/remote-reading");
  expect(entry.textContent?.includes(notice)).toBe(general);
  expect(screen.queryByText("Remote summary")).toBeNull();
  view.unmount();

  render(<ReadingDetailView />);
  const answer = screen.getByText("Saved answer").parentElement!;
  expect(answer.textContent?.includes(notice)).toBe(general);
});

it.each(["en", "zh", "es", "ja", "ko"] as const)("gives an empty %s archive one path into Tarot without zero totals", language => {
  state.language = language;
  localStorage.removeItem("hint_local_question_history_v1");
  render(<ReadingsView />);
  const start = document.querySelector('a[href="/app/tarot"]');
  expect(start?.textContent).toBeTruthy();
  expect(start?.textContent).not.toContain("home.startReading");
  expect(document.querySelector(".hr-ledger, .hr-filter-count, #hr-last, #hr-recent, #hr-questions")).toBeNull();
  expect(document.querySelectorAll(".hr-filter")).toHaveLength(5);
});

it("puts the latest reading ahead of Ask and counts, without an empty earlier section", () => {
  state.language = "en";
  localStorage.removeItem("hint_local_question_history_v1");
  localStorage.setItem("hint_ask_history_v1:history-copy-fixture", JSON.stringify([{
    id: "ask-1", anonId: "history-copy-fixture", updatedAt: "2026-09-09T12:00:00Z",
    messages: [{ role: "user", id: "msg", content: "A saved conversation" }],
  }]));
  state.readings = [{ id: "server-only", cardName: "The Star", whisper: "Most recent", spreadType: "daily-pull", createdAt: "2026-09-12T12:00:00Z" }];
  render(<ReadingsView />);
  expect(document.querySelector(".hr-entry")?.getAttribute("href")).toBe("/app/readings/server-only");
  expect(screen.getByText("A saved conversation").closest("a")?.getAttribute("href")).toBe("/app/ask?conversation=ask-1");
  expect(document.querySelector("#hr-recent, #hr-questions, .hr-empty")).toBeNull();
  expect(document.querySelector('[data-stat="questions"] dd')?.textContent).toBe("1");
  expect(document.querySelector(".hr-ledger, .hr-entry")?.classList.contains("hr-entry")).toBe(true);
  expect(screen.queryByText("Saved locally")).toBeNull();
});

it.each(["error", "offline"])("keeps local daily entries labeled and usable during %s", phase => {
  state.language = "en";
  state.isError = phase === "error";
  state.isPending = phase === "offline";
  state.fetchStatus = phase === "offline" ? "paused" : "idle";
  localStorage.removeItem("hint_local_question_history_v1");
  localStorage.setItem("hint_local_daily_readings", JSON.stringify([{
    id: "saved-star", anonId: "history-copy-fixture", source: "daily-pull", cardId: "17-star",
    cardName: "The Star", whisper: "Local reflection", spreadType: "daily-pull", createdAt: "2026-09-12T12:00:00Z",
  }]));
  render(<ReadingsView />);
  const entry = screen.getByText("Local reflection").closest("a");
  expect(entry?.getAttribute("href")).toBe("/app/readings/saved-star");
  expect(entry?.textContent).toContain("Saved locally");
  expect(document.querySelector('a[href="/app/tarot"]')).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Retry" }));
  expect(state.refetch).toHaveBeenCalledOnce();
  fireEvent.click(screen.getByRole("button", { name: /^Daily/ }));
  expect(screen.getByText("Local reflection").closest("a")?.textContent).toContain("Saved locally");
});
