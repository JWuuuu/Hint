// @vitest-environment jsdom
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { useDailyTarotDay } from "./useDailyTarotDay";
import { getOrCreateDailyReceipt, openDailyReceipt } from "./dailyReceipts";
import { getDailyReport } from "../modules/home/data/dailyReport";
import { getAnonId } from "./identity";

vi.mock("./api", () => ({ apiUrl: (path: string) => path, apiFetch: (...args: Parameters<typeof fetch>) => fetch(...args) }));

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  localStorage.clear();
});

it("uses the phone day for assignment, reveal and report through local midnight, sleep and travel back", async () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2027-03-13T23:58:00"));
  const keys: string[] = [];
  vi.stubGlobal("fetch", async (url: string, options: RequestInit) => {
    const { dailyKey } = JSON.parse(String(options.body));
    keys.push(dailyKey);
    const now = new Date().toISOString();
    return Response.json({ id: dailyKey, featureType: "daily-card", assignedCardId: "17-star", dailyKey,
      assignedAt: now, serverTime: now, expiresAt: new Date(Date.now() + 86400000).toISOString(),
      openedAt: url.endsWith("/open") ? now : null });
  });
  const { result } = renderHook(useDailyTarotDay);
  async function check(day: string) {
    expect(result.current).toBe(day);
    expect(getDailyReport({ anonId: getAnonId(), language: "en" }).date).toBe(day);
    expect((await getOrCreateDailyReceipt("daily-card")).dailyKey).toBe(day);
    expect((await openDailyReceipt("daily-card")).dailyKey).toBe(day);
    expect(keys.slice(-2)).toEqual([day, day]);
  }
  await check("2027-03-13");
  act(() => vi.advanceTimersByTime(120_000));
  expect(result.current).toBe("2027-03-14");
  act(() => vi.advanceTimersByTime(120_000));
  await check("2027-03-14");
  for (const time of ["2027-03-14T23:58", "2027-03-15T00:02", "2027-03-14T23:58"]) {
    vi.setSystemTime(new Date(time + ":00"));
    act(() => { document.dispatchEvent(new Event("visibilitychange")); });
    await check(time.slice(0, 10));
  }
});
