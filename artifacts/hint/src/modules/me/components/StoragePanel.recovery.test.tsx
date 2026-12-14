// @vitest-environment jsdom
import { stubCurrentApi } from "../../../test/currentApi";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { getAnonId } from "../../../lib/identity";
import { LanguageProvider } from "../../../lib/i18n";
import { StoragePanel } from "./StoragePanel";

vi.hoisted(() => vi.stubEnv("VITE_API_BASE_URL", ""));
const owner = getAnonId();
const session = { token: "hint_ds_" + "f".repeat(64), ownerId: "remote-reader", expiresAt: "2099-01-01" };
const api = vi.fn<typeof fetch>();
function openStorage() {
  return render(<LanguageProvider><StoragePanel onBack={() => {}} /></LanguageProvider>);
}

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem("hint_anon_id", owner);
  localStorage.setItem("hint_device_session_v1::" + owner, JSON.stringify(session));
  vi.stubEnv("VITE_HINT_RECOVERY", "1");
  vi.stubEnv("VITE_API_BASE_URL", "");
  stubCurrentApi(api.mockReset());
  Object.defineProperty(navigator, "locks", {
    configurable: true,
    value: { request: (_name: string, _options: unknown, work: () => unknown) => Promise.resolve().then(work) },
  });
});
afterEach(() => {
  cleanup();
  Reflect.deleteProperty(navigator, "locks");
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

it("checks, activates and rechecks protection through Storage without enrolling again", async () => {
  api.mockResolvedValueOnce(Response.json({ active: false }))
    .mockResolvedValueOnce(new Response(null, { status: 204 }))
    .mockResolvedValueOnce(Response.json({ active: true }));
  const page = openStorage();
  await screen.findByText("No recovery code yet");
  fireEvent.click(screen.getByText("Create a recovery code"));
  const code = document.querySelector("code")!.textContent!;
  expect(screen.queryByText("Move to this phone")).toBeNull();
  fireEvent.click(screen.getByLabelText("I saved the new code"));
  fireEvent.click(screen.getByText("Activate code"));
  await screen.findByText("Code activated");
  page.unmount();
  openStorage();
  await screen.findByText("Recovery code active");
  expect(screen.getByText("Replace recovery code")).toBeTruthy();
  expect(JSON.stringify(localStorage)).not.toContain(code.replaceAll("-", "").toLowerCase());
  expect(api.mock.calls.map(([url, init]) => [url, init?.method ?? "GET"])).toEqual([
    ["/api/device-session/recovery", "GET"],
    ["/api/device-session/recovery", "POST"],
    ["/api/device-session/recovery", "GET"],
  ]);
  for (const [, init] of api.mock.calls) {
    expect(new Headers(init?.headers).get("authorization")).toBe("Bearer " + session.token);
  }
});

it("keeps the status unknown after a startup page and checks again without posting a code", async () => {
  api.mockResolvedValueOnce(new Response("<html>Starting</html>")).mockResolvedValueOnce(Response.json({ active: true }));
  openStorage();
  fireEvent.click(await screen.findByRole("button", { name: "Check again" }));
  await screen.findByText("Recovery code active");
  expect(api).toHaveBeenCalledTimes(2);
  expect(api.mock.calls.every(([, init]) => !init?.body)).toBe(true);
});

it("leaves transfer available but hides code creation when the phone was disconnected", async () => {
  api.mockResolvedValueOnce(Response.json({ code: "DEVICE_SESSION_INVALID" }, { status: 401 }));
  openStorage();
  await waitFor(() => expect(localStorage.getItem("revoked:hint_device_session_v1::" + owner)).toBe("1"));
  expect(screen.getByText("Move to this phone")).toBeTruthy();
  expect(screen.queryByText("Create a recovery code")).toBeNull();
  expect(api).toHaveBeenCalledOnce();
});
