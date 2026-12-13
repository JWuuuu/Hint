// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { ReminderSync } from "./ReminderSync";
import { DailyReminderSheet, reminderCopy } from "./DailyReminder";
import { readReminder } from "../../lib/mobile/dailyReminder";
import type { HintLanguage } from "../../lib/i18n";

const ios = vi.hoisted(() => ({
  language: "en" as HintLanguage, permission: "prompt", settings: vi.fn(),
  request: vi.fn(), status: vi.fn(), replace: vi.fn(),
}));
vi.mock("@capacitor/core", () => ({ registerPlugin: () => ios }));
vi.mock("../../lib/i18n", async original => ({ ...await original<typeof import("../../lib/i18n")>(), useLanguage: () => ({ language: ios.language }) }));
vi.mock("../../lib/mobile/appLifecycle", () => ({ addNativeAppStateListener: async () => async () => {} }));
vi.mock("../../lib/mobile/runtime", () => ({ getMobilePlatform: () => "ios" }));
vi.mock("../../lib/api", () => ({}));

beforeEach(() => {
  localStorage.clear();
  ios.language = "en";
  ios.permission = "prompt";
  ios.status.mockImplementation(async () => ({ permission: ios.permission }));
  ios.replace.mockResolvedValue(undefined);
  ios.request.mockReset();
});
afterEach(() => { cleanup(); vi.clearAllMocks(); });

it("refreshes the native queue at launch without offering or requesting permission", async () => {
  render(<ReminderSync />);
  await waitFor(() => expect(ios.replace).toHaveBeenCalledWith({ language: "en", dates: [] }));
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(ios.request).not.toHaveBeenCalled();
});

it.each(["en", "zh", "es", "ja", "ko"] as const)("shows the default time and lets the reader decline in %s", async language => {
  ios.language = language;
  const close = vi.fn();
  const copy = reminderCopy[language];
  render(<DailyReminderSheet onClose={close} />);
  expect((screen.getByLabelText(copy.time) as HTMLInputElement).value).toEqual("09:00");
  expect(screen.getByRole("button", { name: copy.confirm })).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: copy.later }));
  await waitFor(() => expect(close).toHaveBeenCalledOnce());
  expect(ios.request).not.toHaveBeenCalled();
});

it("only asks after Remind me, then saves the chosen local time", async () => {
  ios.request.mockImplementation(async () => ({ permission: ios.permission = "granted" }));
  const close = vi.fn();
  render(<DailyReminderSheet onClose={close} />);
  fireEvent.change(screen.getByLabelText("Reminder time"), { target: { value: "08:14" } });
  expect(ios.request).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Remind me" }));
  await waitFor(() => expect(close).toHaveBeenCalledOnce());
  expect(ios.request).toHaveBeenCalledOnce();
  expect(readReminder()).toMatchObject({ enabled: true, time: "08:14" });
  expect(ios.replace.mock.calls[0][0].dates).toHaveLength(7);
});

it("offers Settings after refusal without asking again", async () => {
  ios.request.mockImplementation(async () => ({ permission: ios.permission = "denied" }));
  render(<DailyReminderSheet onClose={vi.fn()} />);
  fireEvent.click(screen.getByRole("button", { name: "Remind me" }));
  expect(await screen.findByText("Notifications are off for Hint.")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Open Settings" }));
  await waitFor(() => expect(ios.settings).toHaveBeenCalledOnce());
  expect(ios.request).toHaveBeenCalledOnce();
  expect(readReminder().enabled).toBe(false);
});
