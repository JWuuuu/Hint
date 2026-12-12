// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { DeviceSessionFailure } from "../../lib/deviceSessionCore";

const state = vi.hoisted(() => ({
  failure: null as DeviceSessionFailure | null,
  listeners: new Set<() => void>(),
  saved: [] as string[],
  stored: "",
  storageFull: false,
  retryAt: 0,
  readiness: "idle",
  probe: vi.fn(),
  connect: (() => Promise.reject(new Error("refused"))) as () => Promise<string>,
  granted: true,
  feedback: [] as string[],
}));
const setFailure = (failure: DeviceSessionFailure | null) => { state.failure = failure; state.listeners.forEach(listener => listener()); };
vi.mock("../../lib/i18n", () => ({ useLanguage: () => ({ language: "en" }) }));
vi.mock("../../lib/serviceConsent", () => ({ useServiceConsent: () => ({ granted: state.granted }) }));
vi.mock("../../lib/feedback", () => ({ triggerFeedback: (intent: string) => { state.feedback.push(intent); } }));
vi.mock("../../lib/deviceSession", () => ({
  prepareInviteConnection: state.probe,
  getInviteReadiness: () => state.readiness,
  subscribeInviteReadiness: () => () => {},
  getEnrollmentRetryAt: () => state.retryAt,
  getDeviceSessionFailure: () => state.failure,
  subscribeDeviceSession: (listener: () => void) => { state.listeners.add(listener); return () => state.listeners.delete(listener); },
  readTesterInvite: () => state.stored || null,
  wasInviteRefused: (code: string) => !!code && code === state.stored,
  saveTesterInvite: (code: string) => { state.saved.push(code); return !state.storageFull; },
  getDeviceSessionToken: () => state.connect(),
}));
const { TesterInviteGate, TESTER_INVITE_COPY } = await import("./TesterInviteGate");
const copy = TESTER_INVITE_COPY.en;
/** The server refuses a phone without a valid code; the session layer reports why. */
const refuse = (reason: DeviceSessionFailure) => () => { setFailure(reason); return Promise.reject(new Error(reason)); };
const accept = () => { setFailure(null); return Promise.resolve("token"); };
const mount = () => render(<TesterInviteGate><p>App page</p></TesterInviteGate>);
const settle = () => act(async () => { await Promise.resolve(); await Promise.resolve(); });

beforeEach(() => { window.localStorage.clear(); state.failure = null; state.saved = []; state.retryAt = 0; state.readiness = "idle"; state.probe.mockClear(); state.stored = ""; state.storageFull = false; state.feedback = []; state.granted = true; state.connect = refuse("invite"); });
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
  state.stored = "FULL-CODE";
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

it("shows the retry time, keeps Explore available and waits for a deliberate retry", async () => {
  vi.useFakeTimers();
  mount(); await settle();
  state.retryAt = Date.now() + 17_000;
  state.connect = refuse("rateLimited");
  fireEvent.change(screen.getByLabelText(copy.label), { target: { value: "ABCD-EFGH" } });
  const connect = screen.getByRole("button", { name: copy.connect });
  fireEvent.click(connect); await settle();
  expect(screen.getByRole("alert").textContent).toContain("Try again at");
  expect(connect).toHaveProperty("disabled", true);
  expect(screen.getByRole("button", { name: copy.notNow })).toHaveProperty("disabled", false);
  state.connect = accept;
  act(() => { vi.advanceTimersByTime(17_000); });
  expect(connect).toHaveProperty("disabled", false);
  expect(screen.getByRole("alert").textContent).toBe("");
  expect(state.saved).toEqual(["ABCD-EFGH"]);
  fireEvent.click(connect); await settle();
  expect(screen.getByText("App page")).toBeTruthy();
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

it("waits for an old invite check before submitting a replacement code", async () => {
  let reject!: () => void;
  state.connect = () => new Promise<string>((_, fail) => { reject = () => { setFailure("invite"); fail(new Error("invalid")); }; });
  mount();
  fireEvent.change(screen.getByLabelText(copy.label), { target: { value: "NEW-CODE" } });
  const connect = screen.getByTestId("button-tester-connect") as HTMLButtonElement;
  expect(connect.disabled).toBe(true);
  fireEvent.submit(connect.form!);
  expect(state.saved).toEqual([]);
  await act(async () => reject());
  expect(connect.disabled).toBe(false);
  state.connect = accept;
  fireEvent.click(connect);
  await settle();
  expect(state.saved).toEqual(["NEW-CODE"]);
  expect(screen.getByText("App page")).toBeTruthy();
});

it("explains a rejected saved code on launch, then clears its warning on edit", async () => {
  state.stored = "OLD-CODE";
  mount();
  await settle();
  const input = screen.getByLabelText(copy.label);
  expect(screen.getByRole("alert").textContent).toBe(copy.invalid);
  expect(input.getAttribute("aria-invalid")).toBe("true");
  fireEvent.change(input, { target: { value: "NEW-CODE" } });
  expect(screen.getByRole("alert").textContent).toBe("");
  expect(input.hasAttribute("aria-invalid")).toBe(false);
});

it("does not mark a replacement as full when the old code finishes checking", async () => {
  state.stored = "FULL-CODE";
  let reject!: () => void;
  state.connect = () => new Promise<string>((_, fail) => { reject = () => { setFailure("inviteFull"); fail(new Error("full")); }; });
  mount();
  const input = screen.getByLabelText(copy.label);
  fireEvent.change(input, { target: { value: "NEW-CODE" } });
  await act(async () => reject());
  expect(screen.getByRole("alert").textContent).toBe("");
  expect(input.hasAttribute("aria-invalid")).toBe(false);
  state.connect = refuse("inviteFull");
  fireEvent.click(screen.getByRole("button", { name: copy.connect }));
  await settle();
  expect(screen.getByRole("alert").textContent).toBe(copy.full);
});

it("keeps a replacement in the form without attempting the old invite when storage fails", async () => {
  state.stored = "OLD-CODE";
  mount();
  await settle();
  state.storageFull = true;
  state.connect = vi.fn(accept);
  const input = screen.getByLabelText(copy.label) as HTMLInputElement;
  fireEvent.change(input, { target: { value: "NEW-CODE" } });
  fireEvent.click(screen.getByRole("button", { name: copy.connect }));
  await settle();
  expect(state.connect).not.toHaveBeenCalled();
  expect(screen.getByRole("alert").textContent).toMatch(/storage/i);
  expect(input.value).toBe("NEW-CODE");
  state.storageFull = false;
  fireEvent.click(screen.getByRole("button", { name: copy.connect }));
  await settle();
  expect(state.connect).toHaveBeenCalledOnce();
  expect(screen.getByText("App page")).toBeTruthy();
});

it("explains a slow startup and removes the notice when the check finishes", async () => {
  vi.useFakeTimers();
  let finish!: () => void;
  state.connect = () => new Promise<string>((_, reject) => {
    finish = () => { setFailure("unavailable"); reject(new Error("offline")); };
  });
  mount();
  await act(async () => { vi.advanceTimersByTime(5_000); });
  expect(screen.queryByText(/taking longer/)).toBeTruthy();
  expect(screen.getByRole("button", { name: copy.notNow })).toBeTruthy();
  await act(async () => finish());
  expect(screen.queryByText(/taking longer/)).toBeNull();
  expect(screen.getByRole("alert").textContent).toBe(copy.unavailable);
});

it("keeps Explore and a separate status check available while the server wakes", async () => {
  state.readiness = "waking";
  mount();
  await settle();
  expect(screen.getByRole("status").textContent).toBe(copy.waking);
  fireEvent.change(screen.getByLabelText(copy.label), { target: { value: "ＡＢＣＤ‑２３４５" } });
  fireEvent.click(screen.getByRole("button", { name: "Retry connection" }));
  expect(state.probe).toHaveBeenCalledWith(true);
  expect(state.saved).toEqual([]);
  state.connect = () => new Promise(() => {});
  fireEvent.click(screen.getByRole("button", { name: copy.connect }));
  expect(state.saved).toEqual(["ABCD-2345"]);
  expect(screen.getByRole("status").textContent).toBe(copy.waiting);
  fireEvent.click(screen.getByRole("button", { name: copy.notNow }));
  expect(screen.getByText("App page")).toBeTruthy();
});

it("keeps a failed connection's code for an explicit retry", async () => {
  mount(); await settle();
  fireEvent.change(screen.getByLabelText(copy.label), { target: { value: "ABCD-2345" } });
  state.connect = refuse("unavailable");
  fireEvent.click(screen.getByRole("button", { name: copy.connect }));
  await settle();
  expect(screen.getByLabelText(copy.label)).toHaveProperty("value", "ABCD-2345");
  state.connect = accept;
  fireEvent.click(screen.getByRole("button", { name: "Retry connection" }));
  await settle();
  expect(screen.getByText("App page")).toBeTruthy();
});
