// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { readBetaReport, recordBetaEvent, setBetaReport, startBetaReport } from "./betaReport";

beforeEach(() => {
  localStorage.clear();
  vi.stubEnv("VITE_HINT_BETA_REPORT", "1");
  localStorage.setItem("hint_anon_id", "private-user");
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-01T12:00:00Z"));
});
afterEach(() => {
  localStorage.clear();
  vi.unstubAllEnvs();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

it("stores nothing until enabled and removes the report on withdrawal", () => {
  recordBetaEvent("app_error");
  expect(localStorage.length).toBe(1);
  expect(setBetaReport(true)).toBe(true);
  recordBetaEvent("daily_open");
  localStorage.setItem("hint_anon_id", "other");
  expect(readBetaReport()).toBeNull();
  localStorage.setItem("hint_anon_id", "private-user");
  expect(readBetaReport()?.days["2026-12-01"]).toEqual({ active: 1, daily_open: 1 });
  expect(setBetaReport(false)).toBe(true);
  recordBetaEvent("active");
  expect(localStorage.length).toBe(1);
});

it("never includes private payloads, URLs, profile IDs or arbitrary stored fields", () => {
  setBetaReport(true);
  startBetaReport();
  window.dispatchEvent(new ErrorEvent("error", { message: "private-question", filename: "private-url" }));
  const key = "hint_beta_report_v1:private-user";
  const stored = JSON.parse(localStorage.getItem(key)!);
  stored.days["2026-12-01"]["private-name"] = 1;
  stored.days["2026-12-01"].daily_open = "private-answer";
  localStorage.setItem(key, JSON.stringify(stored));
  const report = readBetaReport();
  expect(report?.days["2026-12-01"]).toEqual({ active: 1, app_error: 1 });
  expect(JSON.stringify(report)).not.toContain("private");
});

it("limits retention by calendar days, including when the phone was unused", () => {
  setBetaReport(true);
  vi.advanceTimersByTime(35 * 86400000);
  recordBetaEvent("active");
  expect(Object.keys(readBetaReport()!.days)).toEqual(["2027-01-05"]);
});

it("is disabled in the ordinary build and tolerates failed writes", () => {
  vi.stubEnv("VITE_HINT_BETA_REPORT", "0");
  expect(setBetaReport(true)).toBe(false);
  vi.stubEnv("VITE_HINT_BETA_REPORT", "1");
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw Error("full"); });
  expect(setBetaReport(true)).toBe(false);
  expect(() => recordBetaEvent("active")).not.toThrow();
});

it("counts one app error once after repeated initialization", () => {
  setBetaReport(true);
  startBetaReport();
  startBetaReport();
  window.dispatchEvent(new ErrorEvent("error"));
  expect(readBetaReport()?.days["2026-12-01"].app_error).toBe(1);
});

it("does not confirm withdrawal until the saved report is actually gone", () => {
  setBetaReport(true);
  vi.spyOn(Storage.prototype, "removeItem").mockImplementation(() => {});
  const read = Storage.prototype.getItem;
  vi.spyOn(Storage.prototype, "getItem").mockImplementation(function (this: Storage, key) {
    if (key.startsWith("hint_beta_report_v1:")) throw Error("Unavailable");
    return read.call(this, key);
  });
  expect(setBetaReport(false)).toBe(false);
});

it("records link then reading in that order, with no carryover to another UTC day", () => {
  setBetaReport(true);
  recordBetaEvent("daily_open");
  recordBetaEvent("download_open");
  expect(readBetaReport()?.days["2026-12-01"].receipt_read).toBeUndefined();
  recordBetaEvent("tarot_reveal");
  recordBetaEvent("invite_open");
  expect(readBetaReport()?.days["2026-12-01"].receipt_read).toBe(1);
  expect(readBetaReport()?.days["2026-12-01"].invite_read).toBeUndefined();
  vi.advanceTimersByTime(86400000);
  recordBetaEvent("daily_open");
  expect(readBetaReport()?.days["2026-12-02"].invite_read).toBeUndefined();
  recordBetaEvent("invite_open");
  recordBetaEvent("daily_open");
  expect(readBetaReport()?.days["2026-12-02"].invite_read).toBe(1);
});
