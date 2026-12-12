/** @vitest-environment jsdom */
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import type { HintLanguage } from "../../lib/i18n";

const state = vi.hoisted(() => ({ language: "en" as HintLanguage, failure: "invite" as string | null, saved: [] as string[], connects: 0, pending: null as Promise<string> | null, storageFull: false, stored: "" }));
vi.mock("@/lib/i18n", () => ({ useLanguage: () => ({ language: state.language }) }));
vi.mock("@/lib/deviceSession", () => ({
  getDeviceSessionFailure: () => state.failure,
  subscribeDeviceSession: () => () => undefined,
  readTesterInvite: () => state.stored || null,
  wasInviteRefused: (code: string) => !!code && code === state.stored,
  saveTesterInvite: (code: string) => { state.saved.push(code); return !state.storageFull; },
  getDeviceSessionToken: async () => { state.connects++; return state.pending ?? "token"; },
}));
const { DeviceConnectionStatus } = await import("./DeviceConnectionStatus");

afterEach(() => { cleanup(); state.saved = []; state.pending = null; state.storageFull = false; state.stored = ""; state.connects = 0; state.failure = "invite"; state.language = "en"; });

it("asks for a tester invite and connects with the entered code", async () => {
  render(<DeviceConnectionStatus />);
  expect(screen.getByText(/needs a tester invite/)).toBeTruthy();
  const connect = screen.getByRole("button", { name: "Connect" });
  expect((connect as HTMLButtonElement).disabled).toBe(true);
  fireEvent.change(screen.getByLabelText("Tester invite code"), { target: { value: "abcd-efgh" } });
  fireEvent.click(connect);
  expect(state.saved).toEqual(["abcd-efgh"]);
  await vi.waitFor(() => expect(state.connects).toBe(1));
});

it("explains a full invite in every language and keeps the code field", () => {
  state.stored = "FULL-CODE";
  state.failure = "inviteFull";
  for (const language of ["en", "zh", "es", "ja", "ko"] as const) {
    state.language = language;
    const { container, unmount } = render(<DeviceConnectionStatus />);
    expect(container.querySelector("p")?.textContent?.length).toBeGreaterThan(10);
    expect(container.querySelector("input")).toBeTruthy();
    unmount();
  }
  state.language = "en"; state.failure = "invite";
});

it("offers retry, not a code field, when the server is simply unavailable", () => {
  state.failure = "unavailable";
  render(<DeviceConnectionStatus />);
  expect(screen.queryByRole("textbox")).toBeNull();
  expect(screen.getByRole("button", { name: /retry/i })).toBeTruthy();
  state.failure = "invite";
});

it("lets a rate-limited phone retry with its saved code", async () => {
  state.failure = "rateLimited";
  render(<DeviceConnectionStatus />);
  expect(screen.getByText(/too many connection attempts/i)).toBeTruthy();
  expect(screen.queryByRole("textbox")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: /retry/i }));
  await vi.waitFor(() => expect(state.connects).toBe(1));
  expect(state.saved).toEqual([]);
});

it("clears a previous full warning and blocks repeated form submissions during a connection", async () => {
  state.stored = "FULL-CODE";
  state.failure = "inviteFull";
  let finish!: (token: string) => void;
  state.pending = new Promise(resolve => { finish = resolve; });
  render(<DeviceConnectionStatus />);
  const input = screen.getByRole("textbox") as HTMLInputElement;
  expect(screen.getByText(/maximum number/)).toBeTruthy();
  fireEvent.change(input, { target: { value: "NEW-CODE" } });
  expect(screen.queryByText(/maximum number/)).toBeNull();
  fireEvent.submit(input.form!);
  expect(input.readOnly).toBe(true);
  fireEvent.submit(input.form!);
  expect(state.saved).toEqual(["NEW-CODE"]);
  expect(state.connects).toBe(1);
  await act(async () => finish("token"));
  expect(input.readOnly).toBe(false);
});

it("keeps a replacement for manual retry when it cannot be saved", async () => {
  state.stored = "OLD-CODE";
  state.storageFull = true;
  render(<DeviceConnectionStatus />);
  const input = screen.getByRole("textbox") as HTMLInputElement;
  fireEvent.change(input, { target: { value: "NEW-CODE" } });
  fireEvent.submit(input.form!);
  expect(state.connects).toBe(0);
  expect(screen.getByText(/free some storage/i)).toBeTruthy();
  expect(input.value).toBe("NEW-CODE");
  state.storageFull = false;
  await act(async () => { fireEvent.submit(input.form!); });
  expect(state.connects).toBe(1);
});
