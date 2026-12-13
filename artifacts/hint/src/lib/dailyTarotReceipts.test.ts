// @vitest-environment jsdom
import { beforeEach, afterEach, expect, it, vi } from "vitest";
const identity = vi.hoisted(() => ({ owner: "receipt-test", day: "2026-09-09" }));
vi.mock("./api", () => ({ apiUrl: (path: string) => path, apiFetch: (...args: Parameters<typeof fetch>) => fetch(...args) }));
vi.mock("./identity", () => ({ getAnonId: () => identity.owner, getLocalDateString: () => identity.day }));
let events: ReturnType<typeof vi.spyOn>;
beforeEach(() => { localStorage.clear(); vi.resetModules(); identity.owner = "receipt-test"; identity.day = "2026-09-09"; events = vi.spyOn(window, "addEventListener"); });
afterEach(() => {
  for (const [event, listener] of events.mock.calls) if (event === "online") window.removeEventListener(event, listener);
  vi.useRealTimers(); vi.restoreAllMocks(); vi.unstubAllGlobals();
});
const assigned = (extra: object = {}) => ({
  id: "server-receipt", anonymousDeviceId: "server-owner", anonId: "server-owner", dailyKey: "2026-09-09",
  featureType: "daily-card", assignedCardId: "3-empress", orientation: "upright", openedAt: null,
  assignedAt: "2026-09-09T12:00:00.000Z", serverTime: "2026-09-09T12:00:00.000Z",
  expiresAt: "2026-09-10T00:00:00.000Z", ...extra,
});
const ok = (body: unknown) => ({ ok: true, status: 200, json: async () => body });

it("ignores forged synced storage and restores the server assignment after reload", async () => {
  localStorage.setItem("hint_daily_receipt_fallbacks_v1", JSON.stringify([assigned({
    anonId: identity.owner, assignedCardId: "18-moon", openedAt: "2026-09-09T09:00:00Z", source: "server", syncStatus: "synced",
  })]));
  const fetcher = vi.fn().mockResolvedValue(ok(assigned({ openedAt: "2026-09-09T12:00:01Z" }))); vi.stubGlobal("fetch", fetcher);
  let receipts = await import("./dailyReceipts");
  expect(receipts.getCachedDailyReceipt("daily-card", { dailyKey: "2026-09-09" })).toBeNull();
  const first = await receipts.getOrCreateDailyReceipt("daily-card", { fallbackAssignedCardId: "18-moon" });
  expect(first.assignedCardId).toBe("3-empress");
  expect(JSON.parse(fetcher.mock.calls[0][1].body)).toEqual({ featureType: "daily-card", dailyKey: "2026-09-09" });
  vi.resetModules(); receipts = await import("./dailyReceipts");
  expect((await receipts.getOrCreateDailyReceipt("daily-card")).id).toBe(first.id);
  expect(fetcher).toHaveBeenCalledTimes(2);
});

it.each(["daily-card", "daily-tarot"] as const)("never fabricates an offline %s assignment or reveal", async feature => {
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
  const receipts = await import("./dailyReceipts");
  await expect(receipts.getOrCreateDailyReceipt(feature, { fallbackAssignedCardId: "18-moon" })).rejects.toThrow();
  await expect(receipts.openDailyReceipt(feature, { fallbackAssignedCardId: "18-moon" })).rejects.toThrow();
  expect(receipts.getCachedDailyReceipt(feature)).toBeNull();
  expect(localStorage.getItem("hint_daily_receipt_fallbacks_v1")).toBeNull();
});

it("waits for the saved reveal and deduplicates rapid taps without submitting a chosen card", async () => {
  let finish!: (value: unknown) => void;
  const fetcher = vi.fn().mockResolvedValueOnce(ok(assigned())).mockImplementation(() => new Promise(resolve => { finish = resolve; }));
  vi.stubGlobal("fetch", fetcher);
  const receipts = await import("./dailyReceipts");
  await receipts.getOrCreateDailyReceipt("daily-card");
  const first = receipts.openDailyReceipt("daily-card", { fallbackAssignedCardId: "18-moon", dailyKey: "2026-09-09" });
  const second = receipts.openDailyReceipt("daily-card", { fallbackAssignedCardId: "0-fool", dailyKey: "2026-09-09" });
  expect(fetcher).toHaveBeenCalledTimes(2);
  expect(receipts.getCachedDailyReceipt("daily-card")?.openedAt).toBeNull();
  expect(JSON.parse(fetcher.mock.calls[1][1].body)).toEqual({ featureType: "daily-card", dailyKey: "2026-09-09" });
  expect(fetcher.mock.calls[1][0]).toBe("/api/daily-receipts/open");
  finish(ok(assigned({ openedAt: "2026-09-09T12:00:01.000Z" })));
  expect((await first).assignedCardId).toBe("3-empress");
  expect((await second).openedAt).toBe("2026-09-09T12:00:01.000Z");
});

it("restores the committed result after a lost response and reconnect", async () => {
  let stored = assigned(); let loseResponse = true;
  const fetcher = vi.fn().mockImplementation(async (url: string) => {
    if (url.endsWith("/open")) {
      stored = assigned({ openedAt: "2026-09-09T12:00:01.000Z" });
      if (loseResponse) { loseResponse = false; throw new Error("connection lost after save"); }
    }
    return ok(stored);
  });
  vi.stubGlobal("fetch", fetcher);
  const receipts = await import("./dailyReceipts");
  await receipts.getOrCreateDailyReceipt("daily-card");
  await expect(receipts.openDailyReceipt("daily-card")).rejects.toThrow("connection lost");
  expect(receipts.getCachedDailyReceipt("daily-card")?.openedAt).toBeNull();
  await receipts.syncPendingDailyReceipts();
  expect(receipts.getCachedDailyReceipt("daily-card")?.openedAt).toBe(stored.openedAt);
  expect((await receipts.openDailyReceipt("daily-card")).id).toBe(stored.id);
  expect(fetcher.mock.calls.every(([url]) => !String(url).endsWith("/sync"))).toBe(true);
});

it("a late unopened response cannot undo a completed server reveal", async () => {
  let finish!: (value: unknown) => void;
  vi.stubGlobal("fetch", vi.fn()
    .mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }))
    .mockResolvedValueOnce(ok(assigned({ openedAt: "2026-09-09T12:00:01.000Z", serverTime: "2026-09-09T12:00:01.000Z" }))));
  const receipts = await import("./dailyReceipts");
  const read = receipts.getOrCreateDailyReceipt("daily-card");
  await receipts.openDailyReceipt("daily-card");
  finish(ok(assigned()));
  expect((await read).openedAt).toBe("2026-09-09T12:00:01.000Z");
  expect(receipts.getCachedDailyReceipt("daily-card")?.openedAt).toBe("2026-09-09T12:00:01.000Z");
});

it("sends the local date, restores an opened day after a clock rollback, and rejects stale taps", async () => {
  const fetcher = vi.fn().mockResolvedValueOnce(ok(assigned({ openedAt: "2026-09-09T23:58:00Z" })))
    .mockResolvedValueOnce(ok(assigned({ id: "tomorrow", dailyKey: "2026-09-10" })))
    .mockResolvedValueOnce(ok(assigned()));
  vi.stubGlobal("fetch", fetcher);
  const receipts = await import("./dailyReceipts");
  const first = await receipts.openDailyReceipt("daily-card");
  identity.day = "2026-09-10";
  await expect(receipts.openDailyReceipt("daily-card", { dailyKey: first.dailyKey })).rejects.toThrow("date changed");
  expect((await receipts.getOrCreateDailyReceipt("daily-card")).id).toBe("tomorrow");
  identity.day = "2026-09-09";
  expect(receipts.getCachedDailyReceipt("daily-card")).toEqual(first);
  expect((await receipts.getOrCreateDailyReceipt("daily-card")).openedAt).toEqual(first.openedAt);
  expect(fetcher.mock.calls.map(([, opts]) => JSON.parse(opts.body).dailyKey)).toEqual(["2026-09-09", "2026-09-10", "2026-09-09"]);
});

it("keeps the first confirmed letter if a refresh would replace it", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(ok(assigned({ openedAt: "2026-09-09T12:00:01Z" })))
    .mockResolvedValueOnce(ok(assigned({ id: "replacement", assignedCardId: "17-star" }))));
  const receipts = await import("./dailyReceipts");
  const first = await receipts.openDailyReceipt("daily-card");
  await expect(receipts.getOrCreateDailyReceipt("daily-card")).rejects.toThrow("changed");
  expect(receipts.getCachedDailyReceipt("daily-card")).toEqual(first);
});

it("does not replay forged storage into the authoritative sync endpoint", async () => {
  localStorage.setItem("hint_daily_receipt_fallbacks_v1", JSON.stringify([assigned({
    anonId: identity.owner, assignedCardId: "18-moon", openedAt: "2026-09-09T09:00:00Z", syncStatus: "pending",
  })]));
  const fetcher = vi.fn(); vi.stubGlobal("fetch", fetcher);
  const receipts = await import("./dailyReceipts");
  await receipts.syncPendingDailyReceipts();
  expect(fetcher).not.toHaveBeenCalled();
});

it("rejects a stale result after switching profiles", async () => {
  let finish!: (value: unknown) => void;
  vi.stubGlobal("fetch", vi.fn().mockImplementation(() => new Promise(resolve => { finish = resolve; })));
  const receipts = await import("./dailyReceipts");
  const reading = receipts.getOrCreateDailyReceipt("daily-card");
  identity.owner = "another-profile"; finish(ok(assigned()));
  await expect(reading).rejects.toThrow("owner changed");
  expect(receipts.getCachedDailyReceipt("daily-card", { dailyKey: "2026-09-09" })).toBeNull();
});

it("restores a server reading when local storage is full", async () => {
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("full"); });
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(ok(assigned({ openedAt: "2026-09-09T12:00:01.000Z" }))));
  const receipts = await import("./dailyReceipts");
  const result = await receipts.getOrCreateDailyReceipt("daily-card");
  expect(result.source).toBe("server");
  expect(receipts.getCachedDailyReceipt("daily-card")?.id).toBe(result.id);
});

it("does not deduplicate a new-day request behind a slow previous-day response", async () => {
  vi.useFakeTimers({ toFake: ["Date", "performance"] });
  let finish!: (value: unknown) => void;
  const fetcher = vi.fn()
    .mockResolvedValueOnce(ok(assigned({ serverTime: "2026-09-09T23:59:59.000Z" })))
    .mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }))
    .mockResolvedValueOnce(ok(assigned({ id: "next-day", dailyKey: "2026-09-10", serverTime: "2026-09-10T00:00:00.000Z", expiresAt: "2026-09-11T00:00:00.000Z" })));
  vi.stubGlobal("fetch", fetcher);
  const receipts = await import("./dailyReceipts");
  await receipts.getOrCreateDailyReceipt("daily-card");
  const old = receipts.getOrCreateDailyReceipt("daily-card");
  identity.day = "2026-09-10";
  expect((await receipts.getOrCreateDailyReceipt("daily-card")).id).toBe("next-day");
  finish(ok(assigned({ serverTime: "2026-09-09T23:59:59.000Z" })));
  await old;
  expect(receipts.getDailyTarotDay()).toBe("2026-09-10");
  expect(receipts.getCachedDailyReceipt("daily-card")?.id).toBe("next-day");
});

it.each(["daily-card", "daily-tarot"] as const)("reconnect recovers %s when the offline request is still pending", async feature => {
  let fail!: (reason: Error) => void;
  const fetcher = vi.fn()
    .mockImplementationOnce(() => new Promise((_resolve, reject) => { fail = reject; }))
    .mockResolvedValue(ok(assigned({ featureType: feature })));
  vi.stubGlobal("fetch", fetcher);
  const receipts = await import("./dailyReceipts");
  // Attach the rejection handler before settling the controlled offline request.
  const original = receipts.getOrCreateDailyReceipt(feature).catch(() => null);
  window.dispatchEvent(new Event("online"));
  const restored = receipts.getOrCreateDailyReceipt(feature).catch(() => null);
  expect(fetcher).toHaveBeenCalledTimes(1);
  fail(new Error("old connection failed after reconnect"));
  expect((await restored)?.id).toBe("server-receipt");
  expect((await original)?.id).toBe("server-receipt");
  expect(fetcher).toHaveBeenCalledTimes(2);
  expect(receipts.getCachedDailyReceipt(feature)?.openedAt).toBeNull();
  expect(fetcher.mock.calls.every(([url, options]) => String(url).endsWith("/get-or-create") &&
    JSON.stringify(JSON.parse(options.body)) === JSON.stringify({ featureType: feature, dailyKey: identity.day }))).toBe(true);
});

it("bounds recovery to one fresh read when the connection remains unavailable", async () => {
  let fail!: (reason: Error) => void;
  const fetcher = vi.fn()
    .mockImplementationOnce(() => new Promise((_resolve, reject) => { fail = reject; }))
    .mockRejectedValue(new Error("still offline"));
  vi.stubGlobal("fetch", fetcher);
  const receipts = await import("./dailyReceipts");
  const result = receipts.getOrCreateDailyReceipt("daily-card").catch(error => error.message);
  window.dispatchEvent(new Event("online"));
  window.dispatchEvent(new Event("online"));
  fail(new Error("old connection"));
  expect(await result).toBe("still offline");
  expect(fetcher).toHaveBeenCalledTimes(2);
  expect(receipts.getCachedDailyReceipt("daily-card")).toBeNull();
});

it("does not retry a pending read for an owner who changed during reconnect", async () => {
  let fail!: (reason: Error) => void;
  const fetcher = vi.fn().mockImplementation(() => new Promise((_resolve, reject) => { fail = reject; }));
  vi.stubGlobal("fetch", fetcher);
  const receipts = await import("./dailyReceipts");
  const result = receipts.getOrCreateDailyReceipt("daily-card").catch(error => error.message);
  window.dispatchEvent(new Event("online"));
  identity.owner = "another-profile";
  fail(new Error("old connection"));
  expect(await result).toBe("old connection");
  expect(fetcher).toHaveBeenCalledTimes(1);
});

it("reconnect does not repeat an in-flight reveal whose response is lost", async () => {
  let fail!: (reason: Error) => void;
  let opens = 0;
  const fetcher = vi.fn().mockImplementation((url: string) => {
    if (url.endsWith("/open")) {
      opens++;
      return new Promise((_resolve, reject) => { fail = reject; });
    }
    return Promise.resolve(ok(assigned()));
  });
  vi.stubGlobal("fetch", fetcher);
  const receipts = await import("./dailyReceipts");
  const result = receipts.openDailyReceipt("daily-card").catch(error => error.message);
  window.dispatchEvent(new Event("online"));
  fail(new Error("response lost"));
  expect(await result).toBe("response lost");
  expect(opens).toBe(1);
});

it("restores an opened letter after an offline reload without making it authoritative", async () => {
  const fetcher = vi.fn().mockResolvedValue(ok(assigned({ openedAt: "2026-09-09T12:01:00Z" })));
  vi.stubGlobal("fetch", fetcher);
  let receipts = await import("./dailyReceipts");
  await receipts.openDailyReceipt("daily-card");
  vi.resetModules(); receipts = await import("./dailyReceipts");
  fetcher.mockRejectedValue(new Error("offline"));
  await expect(receipts.getOrCreateDailyReceipt("daily-card")).rejects.toThrow("offline");
  expect(receipts.getSavedOpenedDailyReceipt("daily-card", { dailyKey: "2026-09-09" })).toMatchObject({ assignedCardId: "3-empress", displayOnly: true });
  expect(receipts.getCachedDailyReceipt("daily-card", { dailyKey: "2026-09-09" })).toBeNull();
  expect(receipts.getSavedOpenedDailyReceipt("daily-card", { dailyKey: "2026-09-10" })).toBeNull();
  expect(receipts.getSavedOpenedDailyReceipt("daily-card", { dailyKey: "2026-09-09", anonId: "other" })).toBeNull();
});

it.each([null, "invalid"])('never displays an unopened or malformed cached letter: %s', async openedAt => {
  localStorage.setItem("hint_daily_receipt_fallbacks_v1", JSON.stringify([assigned({ anonId: identity.owner, source: "server", syncStatus: "synced", openedAt })]));
  const receipts = await import("./dailyReceipts");
  expect(receipts.getSavedOpenedDailyReceipt("daily-card", { dailyKey: "2026-09-09" })).toBeNull();
});

it.each([
  { dailyKey: "2026-09-10" },
  { dailyKey: "2026-02-31" },
  { openedAt: "unknown" },
  { assignedCardId: 17 },
  { historyExcluded: "false" },
])("does not cache a malformed or mismatched daily reading %j", async extra => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(ok(assigned(extra))));
  const receipts = await import("./dailyReceipts");
  await expect(receipts.getOrCreateDailyReceipt("daily-card", { dailyKey: "2026-09-09" })).rejects.toThrow();
  expect(localStorage.getItem("hint_daily_receipt_fallbacks_v1")).toBeNull();
});

it("does not accept a sealed response as a confirmed reveal", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(ok(assigned())));
  const receipts = await import("./dailyReceipts");
  await expect(receipts.openDailyReceipt("daily-card")).rejects.toThrow();
  expect(receipts.getCachedDailyReceipt("daily-card", { dailyKey: "2026-09-09" })).toBeNull();
});

it("keeps a cleared receipt out of history when a stale response arrives later", async () => {
  const late = Promise.withResolvers<ReturnType<typeof ok>>();
  vi.stubGlobal("fetch", vi.fn().mockReturnValueOnce(late.promise)
    .mockResolvedValueOnce(ok(assigned({ historyExcluded: true, openedAt: "2026-09-09T12:00:02Z", serverTime: "2026-09-09T12:00:02Z" }))));
  const receipts = await import("./dailyReceipts");
  const earlier = receipts.getOrCreateDailyReceipt("daily-card");
  await receipts.openDailyReceipt("daily-card");
  late.resolve(ok(assigned({ historyExcluded: false })));
  expect((await earlier).historyExcluded).toBe(true);
  expect(receipts.getCachedDailyReceipt("daily-card")?.historyExcluded).toBe(true);
});
