import { describe, expect, it, vi } from "vitest";
vi.mock("@workspace/db", () => ({ db: {}, dailyReceiptsTable: {}, dailyPullsTable: {}, historyClearsTable: {} }));
import { dailyTarotWindow } from "./dailyTarot";

describe("local Daily Tarot date window", () => {
  it.each([
    ["2026-03-08T01:59:59-06:00", "2026-03-08"],
    ["2026-03-08T03:00:00-05:00", "2026-03-08"],
    ["2026-11-01T01:30:00-05:00", "2026-11-01"],
    ["2026-11-01T01:30:00-06:00", "2026-11-01"],
    ["2026-09-10T13:59:59+14:00", "2026-09-09"],
    ["2026-09-09T12:00:00-12:00", "2026-09-10"],
    ["2028-02-29T23:59:59Z", "2028-02-29"],
  ])("keeps the UTC default for old clients: %s", (instant, day) => {
    const window = dailyTarotWindow(new Date(instant));
    expect(window.day).toBe(day);
    expect(window.expiresAt.getTime() - new Date(day + "T00:00:00Z").getTime()).toBe(2 * 86400000);
  });
  it.each(["2026-02-30", "2026-13-01", "2026-9-09", "invalid", "2026-09-09T01:00:00Z"])("rejects invalid requested day %s", day => {
    expect(() => dailyTarotWindow(new Date("2026-09-09T23:59:59Z"), day)).toThrow("Invalid calendar date");
  });
  it.each([
    ["2027-03-13T23:58:00-06:00", "2027-03-13"],
    ["2027-03-14T00:02:00-06:00", "2027-03-14"],
    ["2027-03-14T23:58:00-05:00", "2027-03-14"],
    ["2027-03-15T00:02:00-05:00", "2027-03-15"],
    ["2027-03-13T23:58:00+08:00", "2027-03-13"],
    ["2027-03-14T00:02:00+08:00", "2027-03-14"],
    ["2027-03-13T23:58:00+14:00", "2027-03-13"],
    ["2027-03-14T00:02:00+14:00", "2027-03-14"],
    ["2026-12-31T23:59:59.999Z", "2027-01-01"],
    ["2028-03-01T00:00:00Z", "2028-02-29"],
  ])("accepts the phone date for %s", (instant, day) => {
    expect(dailyTarotWindow(new Date(instant), day).day).toBe(day);
  });
  it.each(["2027-03-12", "2027-03-16"])("refuses %s outside both calendar limits", day => {
    expect(() => dailyTarotWindow(new Date("2027-03-14T23:59:59.999Z"), day)).toThrow("Check the date");
  });
});
