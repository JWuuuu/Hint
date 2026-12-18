// @vitest-environment jsdom
import { act, cleanup, renderHook } from "@testing-library/react";
import { setRequestGuard } from "@workspace/api-client-react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { saveBirthProfile } from "../../lib/astro/userBirthProfile";
import { getAnonId, getLocalDateString } from "../../lib/identity";
import { assertServiceRequestAllowed, setServiceConsent } from "../../lib/serviceConsent";
import { stubCurrentApi } from "../../test/currentApi";
import { storeChart } from "../astrology/chartState";
import { buildAskReader } from "./readerContext";
import { useAskHintChat } from "./useAskHintChat";

vi.mock("../../lib/i18n", async original => ({
  ...await original<object>(), useLanguage: () => ({ language: "en", t: (key: string) => key }),
}));

const owner = getAnonId();
const sent = vi.fn((_url: string, _init: RequestInit) => Promise.resolve(Response.json({
  message: "A reply from the older server.", createdAt: "2026-12-18T12:00:00Z",
})));
const details = { name: "Lee Park", birthDate: "1995-01-09", birthTime: "09:27", birthPlace: "Taipei",
  latitude: 25, longitude: 121.5, timezoneOffset: 8, timezone: "Asia/Taipei" };

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem("hint_anon_id", owner);
  window.history.replaceState(null, "", "/app/ask");
  setRequestGuard(assertServiceRequestAllowed);
  sent.mockClear();
  stubCurrentApi(sent);
});
afterEach(() => {
  cleanup();
  setRequestGuard(null);
  vi.unstubAllGlobals();
  localStorage.clear();
});

function saveDaily(extra: object) {
  localStorage.setItem("hint_daily_receipt_fallbacks_v1", JSON.stringify([{
    id: "receipt", anonId: owner, source: "server", syncStatus: "synced", featureType: "daily-card",
    assignedCardId: "0-fool", dailyKey: getLocalDateString(), orientation: "upright",
    openedAt: new Date().toISOString(), expiresAt: new Date(Date.now() + 86400000).toISOString(), ...extra,
  }]));
}

function reading(day: number) {
  return {
    id: String(day), anonId: owner, createdAt: new Date(2026, 11, day, 12).toISOString(),
    question: "Question " + day, spreadLabel: "One card", shortAnswer: "A line.\nAnother.",
    story: "private story", chatMessages: [{ id: "chat", role: "user", content: "private chat" }],
    cards: [{ name: "The Star", orientation: "reversed", cardId: "17-star", positionLabel: "Here" }],
  };
}

it("sends nothing before consent or after withdrawal, even with a saved profile", async () => {
  saveBirthProfile(details);
  const view = renderHook(() => useAskHintChat());
  for (const choice of ["absent", "withdrawn"]) {
    if (choice === "withdrawn") { setServiceConsent(true); setServiceConsent(false); }
    expect(buildAskReader(owner, "en")).toBeUndefined();
    await act(() => view.result.current.sendMessage("My question"));
    expect(sent).not.toHaveBeenCalled();
  }
});

it("sends only selected fields, rereads the reveal on the next turn and accepts a legacy reply", async () => {
  setServiceConsent(true);
  const profile = saveBirthProfile(details);
  saveDaily({ openedAt: null });
  localStorage.setItem("hint_local_tarot_readings_v1", JSON.stringify([
    reading(12), reading(15), reading(14), reading(13), { ...reading(17), anonId: "another" },
  ]));
  const view = renderHook(() => useAskHintChat());
  await act(() => view.result.current.sendMessage("First"));
  expect(view.result.current.messages.at(-1)?.content).toBe("A reply from the older server.");
  const first = JSON.parse(String(sent.mock.calls[0]![1].body));
  expect(first.reader).toEqual({
    language: "en", firstName: "Lee", sunSign: "capricorn",
    readings: [15, 14, 13].map(day => ({
      date: "2026-12-" + day, question: "Question " + day, spreadName: "One card", quote: "A line. Another.",
      cards: [{ name: "The Star", orientation: "reversed" }],
    })),
  });

  saveDaily({ orientation: "reversed" });
  expect(storeChart(owner, profile, {
    source: "astrologyapi", mode: "live", cached: false, fetchedAt: "2026-12-12T12:00:00Z", profileHash: "private",
    chart: { placements: [{ body: "moon", sign: "leo" }, { body: "rising", sign: "aries" }],
      houses: [], aspects: [], elementBalance: {}, modalityBalance: {} },
  })).toBe(true);
  await act(() => view.result.current.sendMessage("Second"));
  const body = String(sent.mock.calls[1]![1].body);
  expect(JSON.parse(body).reader).toEqual({
    ...first.reader, moonSign: "leo", risingSign: "aries",
    dailyCard: { name: "The Fool", orientation: "reversed", keyword: "Beginning · trust · lightness" },
  });
  expect(body).not.toMatch(/Park|1995-01-09|09:27|Taipei|121\.5|birth|timezone|private/);
  saveBirthProfile({ ...details, birthTime: "10:22" });
  expect(buildAskReader(owner, "ja")?.moonSign).toBeUndefined();
});

it("omits a prior day, a cleared card and an unknown card id", () => {
  setServiceConsent(true);
  for (const extra of [{ dailyKey: "2025-04-05" }, { openedAt: "2025-04-05T12:00:00Z" }, { historyExcluded: true }, { assignedCardId: "missing" }]) {
    saveDaily(extra);
    expect(buildAskReader(owner, "es")?.dailyCard).toBeUndefined();
  }
});

it("counts JSON escapes and drops the oldest whole reading first", () => {
  setServiceConsent(true);
  const rows = [13, 15, 14].map(day => ({ ...reading(day), shortAnswer: '"'.repeat(190) }));
  localStorage.setItem("hint_local_tarot_readings_v1", JSON.stringify(rows));
  const reader = buildAskReader(owner, "zh")!;
  expect(reader.language).toBe("zh");
  expect(reader.readings?.map(item => item.question)).toEqual(["Question 15", "Question 14"]);
  expect(JSON.stringify(reader).length).toBeLessThanOrEqual(1_500);
  expect(buildAskReader("another", "en")).toBeUndefined();
});

it("excludes saved readings that repeat a birth detail", () => {
  setServiceConsent(true);
  saveBirthProfile(details);
  localStorage.setItem("hint_local_tarot_readings_v1", JSON.stringify([
    { ...reading(13), question: details.birthDate }, { ...reading(14), shortAnswer: details.birthTime },
    { ...reading(15), question: details.birthPlace },
  ]));
  expect(buildAskReader(owner, "ko")?.readings).toBeUndefined();
});
