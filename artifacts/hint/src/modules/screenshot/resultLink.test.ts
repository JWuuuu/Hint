import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { getDailyReport } from "../home/data/dailyReport";
import type { LocalTarotReading } from "../readings/localTarotReadings";
import { parseResultLink, resultLink } from "./resultLink";
import { sharedReading } from "./sharedReading";

const base = "https://www.mydailyhint.com";
const download = base + "/download";
beforeEach(() => {
  vi.stubEnv("VITE_HINT_PUBLIC_URL", base);
  vi.stubEnv("VITE_HINT_DOWNLOAD_URL", download);
});
afterEach(() => { vi.unstubAllEnvs(); });

it("reopens the public spread in order without carrying personal copy or identifiers", () => {
  const reading: LocalTarotReading = {
    schemaVersion: 2, id: "private-id", anonId: "private-owner", source: "tarot",
    spreadType: "relationship", spreadLabel: "private-label", question: "private-question",
    chatMessages: [{ id: "1", role: "user", content: "private-chat" }], shortAnswer: "private-answer",
    questionMeaning: "private-meaning", cardMeanings: ["private-copy"], createdAt: "2026-11-17T14:00:00",
    cards: ["17-star", "ace-wands", "6-lovers"].map((cardId, i) => ({
      cardId, name: "private-name", positionLabel: "private-position", keywords: ["private-word"],
      orientation: i === 1 ? "reversed" : "upright",
    })),
  };
  const url = resultLink({ kind: "tarot", reading })!;
  expect(url).toBe(download + "#cards=v1.2026-11-17.relationship.17-star.~ace-wands.6-lovers");
  const model = sharedReading(parseResultLink(url)!, "en");
  expect(model.cards.map(card => card.name)).toEqual(["The Star", "Ace of Wands", "The Lovers"]);
  expect(model.cards[1].orientation).toBe("reversed");
  expect(JSON.stringify(model)).not.toContain("private");
  expect(model.personal).toBe(false);
});

it("reopens a saved daily card in the reader's language without drawing again", () => {
  const report = getDailyReport({ anonId: "private", date: new Date("2026-02-05T12:00:00") });
  report.card.whisper = "private-note";
  const url = resultLink({ kind: "daily", report })!;
  expect(url).toBe(download + "#cards=v1.2026-02-05.daily." + report.card.cardId);
  const model = sharedReading(parseResultLink(url)!, "zh");
  expect(model.kind).toBe("daily");
  expect(model.daily).toBeUndefined();
  expect(model.insight).not.toContain("private");
  expect(resultLink(null)).toBe(download);
});

it.each([
  "2026-02-30.daily.1-magician", "2026-02-05.daily.~1-magician",
  "2026-02-05.three.1-magician", "2026-02-05.daily.unknown",
  "2026-02-05.constructor.19-sun", "2026-02-05.single.19-sun?name=private",
  "2026-02-05.tarot.19-sun.19-sun", "2026-02-05.tarot.19-sun.%2Fapp",
])("rejects a malformed public result %s", suffix => {
  expect(parseResultLink(download + "#cards=v1." + suffix)).toBeNull();
});

it("rejects other hosts, credentials and unconfigured downloads", () => {
  const tail = "/download#cards=v1.2026-11-17.single.19-sun";
  for (const host of ["http://www.mydailyhint.com", base + ".evil.com", "https://u@www.mydailyhint.com"]) {
    expect(parseResultLink(host + tail)).toBeNull();
  }
  vi.stubEnv("VITE_HINT_DOWNLOAD_URL", "https://other.org/download");
  expect(resultLink(null)).toBeNull();
  expect(parseResultLink(base + tail)).toBeNull();
});
