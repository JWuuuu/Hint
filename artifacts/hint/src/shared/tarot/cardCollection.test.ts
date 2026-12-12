// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { saveLocalCollectionUnlock, getCardCollectionSummary } from "./cardCollection";
beforeEach(() => localStorage.clear());
afterEach(() => vi.restoreAllMocks());
it("does not report a successful collection save when storage is full; retry persists once", () => {
  const failure = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("full"); });
  expect(saveLocalCollectionUnlock("7-chariot", "animal", "test")).toBeNull();
  failure.mockRestore();
  expect(saveLocalCollectionUnlock("7-chariot", "animal", "test")).not.toBeNull();
  saveLocalCollectionUnlock("7-chariot", "animal", "test");
  expect(JSON.parse(localStorage.getItem("hint_local_collection_unlocks_v1")!)).toHaveLength(1);
});
it("uses the saved card identity when a daily reading has a translated name", () => {
  localStorage.setItem("hint_local_daily_readings", JSON.stringify([{ id: "daily-fixture", anonId: "test", cardId: "3-empress", cardName: "皇后", createdAt: "2026-09-09T12:00:00Z" }]));
  expect(getCardCollectionSummary("test").cards.find(card => card.cardId === "3-empress")?.unlocked).toBe(true);
});

it("only confirms Animal Tarot saves that can be read back", () => {
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {});
  expect(saveLocalCollectionUnlock("7-chariot", "animal", "test")).toBeNull();
});
it("preserves unreadable collections and allows retry", () => {
  const key = "hint_local_collection_unlocks_v1";
  localStorage.setItem(key, "[incomplete");
  expect(saveLocalCollectionUnlock("7-chariot", "animal", "test")).toBeNull();
  expect(localStorage.getItem(key)).toBe("[incomplete");
});
it("skips damaged unlocks without blocking a new save", () => {
  localStorage.setItem("hint_local_collection_unlocks_v1", "[null]");
  expect(saveLocalCollectionUnlock("7-chariot", "animal", "test")).toBeTruthy();
  expect(getCardCollectionSummary("test").cards.find(card => card.cardId === "7-chariot")?.unlocked).toBe(true);
});
