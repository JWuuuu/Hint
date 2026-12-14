// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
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

for (const [language, saved, questions, open] of [
  ["en", "Saved letters", "Questions", "Open question"],
  ["zh", "已保存的来信", "提问", "查看问题"],
  ["es", "Cartas guardadas", "Preguntas", "Abrir pregunta"],
  ["ja", "保存した手紙", "質問", "質問を見る"],
  ["ko", "저장한 편지", "질문", "질문 보기"],
] as const) {
  it(`${language} counts questions separately and hides zero letter totals`, () => {
    state.language = language;
    const view = render(<ReadingsView />);
    expect(document.querySelector(".hr-first-reading")).toBeTruthy();
    expect(document.querySelector(".hr-ledger dt")?.textContent).toBe(questions);
    expect(document.querySelectorAll(".hr-ledger dd")).toHaveLength(1);
    expect(document.querySelector('[data-stat="readings"], [data-stat="daily"]')).toBeNull();
    expect(screen.getByRole("link", { name: open }).getAttribute("href")).toBe("/app/readings/question-fixture");
    state.readings = [{ id: "server-tarot", cardName: "One card", whisper: "The original words", spreadType: "single", createdAt: "2026-09-12T12:00:00Z" }];
    view.rerender(<ReadingsView />);
    expect(document.querySelector(".hr-first-reading")).toBeNull();
    expect(document.querySelector('[data-stat="readings"] dt')?.textContent).toBe(saved);
    expect(document.querySelector('[data-stat="daily"]')).toBeNull();
    expect(document.querySelector('[data-featured] .hr-entry-text')?.textContent).toBe("The original words");
    expect(screen.queryByText("0")).toBeNull();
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
  expect(screen.getByText(/Couldn’t load History/)).toBeTruthy();
  expect(screen.getByText("No saved letters or questions on this device.")).toBeTruthy();
  expect(document.querySelector('.hr-ledger, a[href="/app/tarot"]')).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Retry" }));
  expect(state.refetch).toHaveBeenCalledOnce();
});

it.each(["pending", "error", "offline"])("remote-only detail distinguishes %s from confirmed absence", phase => {
  state.language = "en"; state.isPending = phase !== "error"; state.isError = phase === "error"; state.fetchStatus = phase === "offline" ? "paused" : phase === "pending" ? "fetching" : "idle";
  render(<ReadingDetailView />);
  expect(screen.queryByText("Saved letter not found")).toBeNull();
  expect(screen.getByRole("status")).toBeTruthy();
  if (phase !== "pending") { fireEvent.click(screen.getByRole("button", { name: "Retry" })); expect(state.refetch).toHaveBeenCalledOnce(); }
});

it("only reports missing detail after a successful empty list", () => {
  state.language = "en"; render(<ReadingDetailView />); expect(screen.getByText("Saved letter not found")).toBeTruthy();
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

it.each([
  ["en", "No saved letters yet. Today's will be your first."],
  ["zh", "还没有已保存的来信。今天的来信会是第一封。"],
  ["es", "Aún no hay cartas guardadas. La de hoy será la primera."],
  ["ja", "保存した手紙はまだありません。今日の手紙が最初の一通になります。"],
  ["ko", "아직 저장한 편지가 없어요. 오늘의 편지가 첫 번째가 될 거예요."],
] as const)("gives an empty %s archive one path into Tarot without zero totals", (language, empty) => {
  state.language = language;
  localStorage.removeItem("hint_local_question_history_v1");
  render(<ReadingsView />);
  const start = document.querySelector('a[href="/app/tarot"]');
  expect(screen.getByText(empty)).toBeTruthy();
  expect(start?.textContent).toBeTruthy();
  expect(start?.textContent).not.toContain("home.startReading");
  expect(document.querySelector(".hr-ledger, .hr-filter-count, #hr-last, #hr-recent, #hr-questions")).toBeNull();
  expect(document.querySelectorAll(".hr-filter")).toHaveLength(5);
});

it("opens the only saved letter from its dated preview before any counts or filters", () => {
  state.language = "en";
  localStorage.removeItem("hint_local_question_history_v1");
  const createdAt = "2026-09-12T12:00:00Z";
  const whisper = "Rest today.\nYour plans can wait until tomorrow.";
  state.readings = [{ id: "daily-1", cardName: "The Star", whisper, spreadType: "daily-pull", createdAt }];
  const view = render(<ReadingsView />);
  const latest = screen.getByRole("region", { name: "Latest saved letter" });
  const link = within(latest).getByRole("link", { name: /The Star/ });
  expect(link.getAttribute("href")).toBe("/app/readings/daily-1");
  expect(link.getAttribute("aria-label")).toContain("The Star");
  expect(link.getAttribute("aria-label")).toContain("Rest today. Your plans can wait until tomorrow.");
  expect(link.querySelector("time")?.textContent).toBe(new Date(createdAt).toLocaleDateString("en-US", { dateStyle: "medium" }));
  expect(link.querySelector(".hr-entry-text")?.textContent).toBe("Rest today. Your plans can wait until tomorrow.");
  expect(document.querySelector("[data-featured], .hr-ledger, .hr-filter-strip")).toBe(link);
  expect(document.querySelector('[data-stat="readings"] dd')?.textContent).toBe("1");
  expect(document.querySelector('[data-stat="daily"] dd')?.textContent).toBe("1");
  expect(document.querySelector('[data-stat="questions"], #hr-recent, .hr-first-reading')).toBeNull();
  expect(screen.queryByText("0")).toBeNull();
  fireEvent.click(link);
  expect(window.location.pathname).toBe("/app/readings/daily-1");
  view.unmount();
  render(<ReadingDetailView />);
  expect(document.querySelector(".hr-answer")?.textContent).toBe(whisper);
});

it.each([
  ["08:00", "10:00", "tarot"],
  ["17:00", "15:00", "daily"],
] as const)("uses the Daily open at %s and the Tarot save at %s to feature %s once", (opened, saved, latestKind) => {
  state.language = "en";
  localStorage.removeItem("hint_local_question_history_v1");
  const anonId = "history-copy-fixture";
  const dailyKey = "2026-09-12";
  const daily = {
    id: "daily-2026-09-12", anonId, source: "daily-pull", cardId: "17-star", cardName: "The Star",
    whisper: "Daily words", spreadType: "daily-pull", createdAt: dailyKey + "T12:00:00Z",
  };
  localStorage.setItem("hint_local_daily_readings", JSON.stringify([daily]));
  localStorage.setItem("hint_daily_receipt_fallbacks_v1", JSON.stringify([{
    id: "receipt", anonId, dailyKey, featureType: "daily-card", assignedCardId: daily.cardId,
    source: "server", syncStatus: "synced", openedAt: dailyKey + "T" + opened + ":00Z", expiresAt: "2026-09-13T00:00:00Z",
  }]));
  const { reading } = saveLocalTarotReading({
    id: "local-tarot", anonId, spreadType: "single", spreadLabel: "One card", question: "What matters today?",
    shortAnswer: "Tarot words", questionMeaning: "Pause.", cardMeanings: ["Signal: Begin."],
    cards: [{ cardId: "0-fool", name: "The Fool", orientation: "upright", positionLabel: "Signal", keywords: [] }],
    createdAt: dailyKey + "T" + saved + ":00Z",
  });
  state.readings = [
    { ...daily, id: "oldest", whisper: "First", createdAt: "2026-09-01T12:00:00Z" },
    { ...daily, whisper: "Duplicate from server" },
    { id: reading.id, cardName: "One card", whisper: "Remote words", spreadType: "single", createdAt: reading.createdAt },
    { ...daily, id: "older", whisper: "Second", createdAt: "2026-09-02T12:00:00Z" },
  ];
  render(<ReadingsView />);
  const links = [...document.querySelectorAll('a.hr-entry[data-kind="tarot"], a.hr-entry[data-kind="daily"]')];
  const newest = latestKind === "daily" ? [daily.id, reading.id] : [reading.id, daily.id];
  expect(links.map(link => link.getAttribute("href"))).toEqual([...newest, "older", "oldest"].map(id => "/app/readings/" + id));
  expect(document.querySelectorAll("[data-featured]")).toHaveLength(1);
  expect(links[0]?.getAttribute("data-featured")).toBe("true");
  expect(links[0]?.querySelector(".hr-entry-text")?.textContent).toBe(latestKind === "daily" ? "Daily words" : "Tarot words");
  expect(links[0]?.querySelector(".hr-entry-question")).toBeNull();
  expect(document.querySelector('[data-stat="readings"] dd')?.textContent).toBe("4");
  expect(document.querySelector('[data-stat="daily"] dd')?.textContent).toBe("3");
  expect(screen.getByRole("link", { name: "Open saved letter" }).getAttribute("href")).toBe("/app/readings/local-tarot");
  expect(screen.queryByText(/Remote words|Duplicate from server/)).toBeNull();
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
