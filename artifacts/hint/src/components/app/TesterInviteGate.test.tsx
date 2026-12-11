// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { DeviceSessionFailure } from "../../lib/deviceSessionCore";

const state = vi.hoisted(() => ({
  failure: null as DeviceSessionFailure | null,
  listeners: new Set<() => void>(),
  saved: [] as string[],
  connect: (() => Promise.reject(new Error("refused"))) as () => Promise<string>,
  granted: true,
  feedback: [] as string[],
}));
const setFailure = (failure: DeviceSessionFailure | null) => { state.failure = failure; state.listeners.forEach(listener => listener()); };
vi.mock("../../lib/i18n", () => ({ useLanguage: () => ({ language: "en" }) }));
vi.mock("../../lib/serviceConsent", () => ({ useServiceConsent: () => ({ granted: state.granted }) }));
vi.mock("../../lib/feedback", () => ({ triggerFeedback: (intent: string) => { state.feedback.push(intent); } }));
vi.mock("../../lib/deviceSession", () => ({
  getDeviceSessionFailure: () => state.failure,
  subscribeDeviceSession: (listener: () => void) => { state.listeners.add(listener); return () => state.listeners.delete(listener); },
  readTesterInvite: () => null,
  saveTesterInvite: (code: string) => { state.saved.push(code); },
  getDeviceSessionToken: () => state.connect(),
}));
const { TesterInviteGate, TESTER_INVITE_COPY } = await import("./TesterInviteGate");
const copy = TESTER_INVITE_COPY.en;
/** The server refuses a phone without a valid code; the session layer reports why. */
const refuse = (reason: DeviceSessionFailure) => () => { setFailure(reason); return Promise.reject(new Error(reason)); };
const accept = () => { setFailure(null); return Promise.resolve("token"); };
const mount = () => render(<TesterInviteGate><p>App page</p></TesterInviteGate>);
const settle = () => act(async () => { await Promise.resolve(); await Promise.resolve(); });

beforeEach(() => { window.localStorage.clear(); state.failure = null; state.saved = []; state.feedback = []; state.granted = true; state.connect = refuse("invite"); });
afterEach(() => { cleanup(); vi.useRealTimers(); });

it("asks for the tester code as the app opens on a phone the server refuses", async () => {
  mount();
  expect(screen.queryByText("App page")).toBeNull();
  await settle();
  expect(screen.getByRole("heading", { level: 1, name: copy.title })).toBeTruthy();
  expect(screen.queryByText("App page")).toBeNull();
  expect(document.activeElement).toBe(screen.getByRole("heading", { level: 1 }));
  expect((screen.getByRole("button", { name: copy.connect }) as HTMLButtonElement).disabled).toBe(true);
  expect(document.documentElement.dataset.hintTesterGate).toBe("true");
});

it("connects with the entered code, opens the app and remembers the phone", async () => {
  mount();
  await settle();
  state.connect = accept;
  fireEvent.change(screen.getByLabelText(copy.label), { target: { value: "abcd-efgh" } });
  fireEvent.click(screen.getByRole("button", { name: copy.connect }));
  await settle();
  expect(state.saved).toEqual(["abcd-efgh"]);
  expect(screen.getByText("App page")).toBeTruthy();
  expect(screen.queryByRole("heading", { name: copy.title })).toBeNull();
  expect(window.localStorage.getItem("hint_device_connected_v1")).toBe("1");
  expect(state.feedback).toEqual(["success"]);
  expect(document.documentElement.dataset.hintTesterGate).toBeUndefined();
});

it("says so when the code is wrong, and keeps the page open", async () => {
  mount();
  await settle();
  expect(screen.getByRole("alert").textContent).toBe("");
  fireEvent.change(screen.getByLabelText(copy.label), { target: { value: "nope-nope" } });
  fireEvent.click(screen.getByRole("button", { name: copy.connect }));
  await settle();
  expect(screen.getByRole("alert").textContent).toBe(copy.invalid);
  expect(screen.queryByText("App page")).toBeNull();
  fireEvent.change(screen.getByLabelText(copy.label), { target: { value: "nope-nop" } });
  expect(screen.getByRole("alert").textContent).toBe("");
});

it("stays open and explains when the server cannot be reached mid-entry", async () => {
  mount();
  await settle();
  state.connect = refuse("unavailable");
  fireEvent.change(screen.getByLabelText(copy.label), { target: { value: "abcd-efgh" } });
  fireEvent.click(screen.getByRole("button", { name: copy.connect }));
  await settle();
  expect(screen.getByRole("alert").textContent).toBe(copy.unavailable);
  expect(screen.queryByText("App page")).toBeNull();
});

it("explains a code that is already on its maximum number of phones", async () => {
  state.connect = refuse("inviteFull");
  mount();
  await settle();
  expect(screen.getByRole("alert").textContent).toBe(copy.full);
});

it("Not now opens the app for this session", async () => {
  mount();
  await settle();
  fireEvent.click(screen.getByRole("button", { name: copy.notNow }));
  expect(screen.getByText("App page")).toBeTruthy();
});

it("opens the app straight away on a phone that connected before", () => {
  window.localStorage.setItem("hint_device_connected_v1", "1");
  state.connect = () => new Promise<string>(() => undefined);
  mount();
  expect(screen.getByText("App page")).toBeTruthy();
});

it("keeps the code page visible when the server is slow or down", async () => {
  vi.useFakeTimers();
  state.connect = () => new Promise<string>(() => undefined);
  mount();
  expect(screen.queryByText("App page")).toBeNull();
  await act(async () => { vi.advanceTimersByTime(2500); });
  expect(screen.queryByText("App page")).toBeNull();
  expect(screen.getByLabelText(copy.label)).toBeTruthy();
  cleanup();
  vi.useRealTimers();
  state.connect = refuse("unavailable");
  mount();
  await settle();
  expect(screen.queryByText("App page")).toBeNull();
  expect(screen.getByLabelText(copy.label)).toBeTruthy();
});

it("leaves Profile alone, and asks nothing of the server, before permission is given", async () => {
  state.granted = false;
  let calls = 0;
  state.connect = () => { calls++; return Promise.reject(new Error("refused")); };
  mount();
  await settle();
  expect(screen.getByText("App page")).toBeTruthy();
  expect(calls).toBe(0);
});

it("has every line in all five languages", () => {
  for (const language of ["en", "zh", "es", "ja", "ko"] as const) {
    for (const line of Object.values(TESTER_INVITE_COPY[language])) expect(line.length).toBeGreaterThan(1);
  }
});

it("retains the entered code and explains a rate limit", async () => {
  mount(); await settle(); state.connect = refuse("rateLimited");
  fireEvent.change(screen.getByLabelText(copy.label), { target: { value: "ABCD-EFGH" } });
  fireEvent.click(screen.getByRole("button", { name: copy.connect })); await settle();
  expect(screen.getByRole("alert").textContent).toBe(copy.rateLimited);
  expect((screen.getByLabelText(copy.label) as HTMLInputElement).value).toBe("ABCD-EFGH");
  expect(screen.queryByText("App page")).toBeNull();
});

it.each(["expired", "revoked"] as const)("explains the %s connection without asking for another invite", async failure => {
  localStorage.setItem("hint_device_connected_v1", "1");
  state.connect = refuse(failure);
  mount();
  await settle();
  expect(screen.getByRole("alert").textContent).toMatch(failure === "expired" ? /expired/ : /no longer valid/);
  expect(screen.getByText(/contact support/i)).toBeTruthy();
  expect(screen.queryByRole("textbox")).toBeNull();
  expect(screen.queryByText(copy.unavailable)).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Continue offline" }));
  expect(screen.getByText("App page")).toBeTruthy();
  expect(state.saved).toEqual([]);
});

it("retries storage without asking for or saving a new code", async () => {
  state.connect = refuse("storage");
  mount();
  await settle();
  expect(screen.getByRole("alert").textContent).toMatch(/storage/i);
  expect(screen.queryByRole("textbox")).toBeNull();
  state.connect = accept;
  fireEvent.click(screen.getByRole("button", { name: "Retry connection" }));
  await settle();
  expect(screen.getByText("App page")).toBeTruthy();
  expect(state.saved).toEqual([]);
});
