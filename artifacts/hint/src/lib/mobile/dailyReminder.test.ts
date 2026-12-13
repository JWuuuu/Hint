// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { changeReminder, claimReminderOffer, readReminder, refreshReminders, reminderDates } from "./dailyReminder";

const device = vi.hoisted(() => ({
  status: vi.fn(), request: vi.fn(), replace: vi.fn(), owner: "a", opened: new Set<string>(),
}));
vi.mock("@capacitor/core", () => ({ registerPlugin: () => device }));
vi.mock("./runtime", () => ({ getMobilePlatform: () => "ios" }));
vi.mock("../identity", async original => ({
  ...await original<typeof import("../identity")>(), getAnonId: () => device.owner,
}));
vi.mock("../dailyReceipts", () => ({
  getCachedDailyReceipt: () => null,
  getSavedOpenedDailyReceipt: (_: string, { dailyKey }: { dailyKey: string }) => device.opened.has(dailyKey),
}));

beforeEach(() => {
  localStorage.clear();
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2027-03-13T07:58:00"));
  device.opened.clear();
  device.owner = "a";
  device.status.mockReset().mockResolvedValue({ permission: "prompt" });
  device.request.mockReset();
  device.replace.mockReset().mockResolvedValue(undefined);
});
afterEach(() => vi.useRealTimers());

it("keeps the time local across March 14, even for the skipped hour", () => {
  const nine = reminderDates(new Date(), "09:00", () => false);
  expect(nine.map(t => t.day)).toEqual([13, 14, 15, 16, 17, 18, 19]);
  expect(nine.every(t => t.hour === 9 && t.minute === 0)).toBe(true);
  const times = reminderDates(new Date(), "02:30", () => false);
  const chicago = Intl.DateTimeFormat().resolvedOptions().timeZone === "America/Chicago";
  expect(times[0]).toMatchObject({ day: 14, hour: chicago ? 3 : 2, minute: 30 });
  expect(times[1]).toMatchObject({ day: 15, hour: 2, minute: 30 });
});

it("never asks on startup or restoration and offers once per local profile", async () => {
  await refreshReminders("en");
  expect(readReminder()).toEqual({ enabled: false, time: "09:00", offered: false });
  expect(claimReminderOffer("a")).toBe(true);
  expect(claimReminderOffer("a")).toBe(false);
  expect(device.request).not.toHaveBeenCalled();
  expect(device.replace).toHaveBeenCalledWith({ language: "en", dates: [] });
  device.owner = "b";
  expect(claimReminderOffer("a")).toBe(false);
  expect(claimReminderOffer("b")).toBe(true);
});

it("removes today's notification after opening, skips rolled-back opened days, retimes and cancels", async () => {
  device.request.mockImplementation(async () => {
    device.status.mockResolvedValue({ permission: "granted" });
    return { permission: "granted" };
  });
  await changeReminder(true, "09:00", "zh");
  const last = () => device.replace.mock.calls.at(-1)![0];
  expect(last().dates[0].day).toBe(13);
  device.opened.add("2027-03-13");
  await refreshReminders("zh");
  expect(last().dates.map((d: { day: number }) => d.day)).toEqual([14, 15, 16, 17, 18, 19, 20]);
  device.opened.add("2027-03-14");
  await changeReminder(true, "16:45", "es");
  expect(last().dates[0]).toEqual({ year: 2027, month: 3, day: 15, hour: 16, minute: 45 });
  expect(Object.keys(last())).toEqual(["language", "dates"]);
  await changeReminder(false, "16:45", "es");
  expect(last()).toEqual({ language: "es", dates: [] });
  expect(device.request).toHaveBeenCalledTimes(1);
  expect(readReminder().enabled).toBe(false);
});

it("does not replay denied permission or leave a failed schedule enabled", async () => {
  device.status.mockResolvedValue({ permission: "denied" });
  expect(await changeReminder(true, "09:00", "ko")).toBe("denied");
  expect(device.request).not.toHaveBeenCalled();
  expect(readReminder().enabled).toBe(false);
  device.status.mockResolvedValue({ permission: "granted" });
  device.replace.mockRejectedValueOnce(new Error("Unavailable"));
  await expect(changeReminder(true, "09:00", "ja")).rejects.toThrow("Unavailable");
  expect(readReminder().enabled).toBe(false);
  expect(device.replace).toHaveBeenLastCalledWith({ language: "ja", dates: [] });
});
