// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import App from "./App";
import * as runtime from "./lib/mobile/runtime";
import * as preload from "./lib/preload";
import * as reminders from "./components/app/ReminderSync";
import { TESTER_INVITE_COPY } from "./components/app/TesterInviteGate";
import { LANGUAGE_OPTIONS } from "./lib/i18n";
import { translateText } from "./lib/LocalizedText";
import { configureApiClient } from "./lib/api";
import { getAnonId, initializeLocalIdentity, startIdentityCoordination } from "./lib/identity";
import { captureTesterInviteFromUrl } from "./lib/deviceSession";
import { readBirthProfile } from "./lib/astro/userBirthProfile";

vi.hoisted(() => {
  vi.stubEnv("VITE_API_BASE_URL", "https://first-run.hint.test");
  vi.stubEnv("VITE_HINT_GUIDE_V32", "0");
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  startIdentityCoordination()();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  localStorage.clear();
});

async function openApp(path = "/app", invite = "TEST-0000") {
  vi.stubEnv("VITE_API_BASE_URL", "https://first-run.hint.test");
  vi.stubEnv("VITE_HINT_GUIDE_V32", "0");
  localStorage.setItem("hint_anon_id", getAnonId());
  vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
  vi.stubGlobal("IntersectionObserver", class { observe() {} unobserve() {} disconnect() {} });
  vi.stubGlobal("scrollTo", () => {});
  Element.prototype.scrollTo = () => {};
  Element.prototype.scrollIntoView = () => {};
  Object.defineProperty(navigator, "locks", {
    configurable: true,
    value: { request: (_name: string, _options: unknown, work: () => unknown) => Promise.resolve().then(work) },
  });
  const calls: string[] = [];
  let openedAt: string | null = null;
  const fakeServer = vi.fn(async (url: string, init: RequestInit) => {
    const path = new URL(url).pathname;
    if (path === "/api/health") return Response.json({ status: "ready", migrationCount: 10, expectedMigrationCount: 10 });
    calls.push(path);
    if (path === "/api/readyz") return Response.json({ status: "ready" });
    if (path === "/api/device-sessions") {
      const body = JSON.parse(String(init.body));
      if (body.inviteCode !== "TEST-1234") return Response.json({ code: "INVITE_INVALID" }, { status: 403 });
      return Response.json({ token: "x".repeat(64), ownerId: "test-owner", expiresAt: "2099-01-01" });
    }
    if (path === "/api/profile" && init.method === "POST") {
      return Response.json({ ...JSON.parse(String(init.body)), anonId: "test-owner", createdAt: "2026-01-01" });
    }
    if (path === "/api/daily-receipts/get-or-create" || path === "/api/daily-receipts/open") {
      const now = new Date().toISOString();
      // The server assigns the phone's requested day even after midnight UTC.
      const { dailyKey } = JSON.parse(String(init.body));
      if (path.endsWith("/open")) openedAt ??= now;
      return Response.json({
        id: "first-card", anonymousDeviceId: "test-owner", userId: "test-owner",
        featureType: "daily-card", dailyKey, assignedCardId: "17-star",
        orientation: "upright", assignedAt: now, openedAt, source: "server", serverTime: now,
        expiresAt: new Date(Date.parse(dailyKey + "T00:00:00Z") + 2 * 86_400_000).toISOString(),
      });
    }
    return Response.json({}, { status: 503 });
  });
  vi.stubGlobal("fetch", fakeServer);
  history.replaceState({}, "", invite ? path + "?tester=" + invite : path);
  captureTesterInviteFromUrl();
  const owner = await initializeLocalIdentity();
  configureApiClient();
  const view = render(<App />);
  const click = (id: string) => fireEvent.click(screen.getByTestId(id));
  const enter = (id: string, value: string) => fireEvent.change(screen.getByTestId(id), { target: { value } });

  const language = LANGUAGE_OPTIONS.find(option => option.htmlLang === document.documentElement.lang)!.code;
  expect(screen.getByRole("button", { name: translateText("Begin", language) })).toBe(screen.getByTestId("button-start-onboarding"));
  click("button-start-onboarding");
  const connect = await screen.findByTestId("button-tester-connect") as HTMLButtonElement;
  await waitFor(() => expect(connect.disabled).toBe(!invite));
  expect((screen.getByTestId("input-tester-code") as HTMLInputElement).value).toBe(invite);
  expect(screen.getByRole("alert").textContent).toBe("");
  expect(screen.queryByTestId("onboarding-name")).toBeNull();
  expect(calls).toEqual([]);
  return { view, calls, enter, click, owner };
}

it("keeps the iOS welcome usable and postpones reminders until a visible paint", async () => {
  vi.spyOn(runtime, "getMobilePlatform").mockReturnValue("ios");
  const sync = vi.spyOn(reminders, "ReminderSync").mockReturnValue(null);
  const jobs = new Set<() => void>();
  vi.spyOn(preload, "afterPaint").mockImplementation(work => {
    jobs.add(work);
    return () => jobs.delete(work);
  });
  const state = vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
  const { calls } = await openApp();
  expect(sync).not.toHaveBeenCalled();
  state.mockReturnValue("visible");
  fireEvent(document, new Event("visibilitychange"));
  expect(sync).not.toHaveBeenCalled();
  await act(async () => { for (const work of jobs) work(); });
  await waitFor(() => expect(sync).toHaveBeenCalledOnce());
  expect(screen.getByTestId("button-tester-connect")).toBeTruthy();
  expect(calls).toEqual([]);
});

it.each(LANGUAGE_OPTIONS)("names the opening and tester controls in $code, including an invalid code", async ({ code, htmlLang }) => {
  localStorage.setItem("hint-language", code);
  const { click, enter } = await openApp();
  const copy = TESTER_INVITE_COPY[code];
  expect(document.documentElement.lang).toBe(htmlLang);
  const field = screen.getByRole("textbox", { name: copy.label });
  const connect = screen.getByRole("button", { name: copy.connect });
  expect(field.compareDocumentPosition(connect) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(screen.getByRole("button", { name: copy.notNow })).toBeTruthy();
  // Refused invites are remembered across screen visits.
  enter("input-tester-code", "TEST-" + code.toUpperCase());
  click("button-tester-connect");
  await waitFor(() => expect(field.getAttribute("aria-invalid")).toBe("true"));
  expect(document.getElementById(field.getAttribute("aria-describedby")!)?.textContent).toBe(copy.invalid);
});

it("opens recovery without spending the invite and keeps the code when cancelled", async () => {
  vi.stubEnv("VITE_HINT_RECOVERY", "1");
  const { calls } = await openApp();
  fireEvent.click(screen.getByRole("button", { name: "Move to this phone" }));
  expect(screen.getByLabelText("Previous recovery code")).toBeTruthy();
  expect(screen.queryByRole("form")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
  expect((screen.getByTestId("input-tester-code") as HTMLInputElement).value).toBe("TEST-0000");
  expect(calls).toEqual([]);
});

it("lets a first-time visitor without a code reach Today and Daily through Explore first", async () => {
  localStorage.setItem("hint-language", "en");
  const { calls, click } = await openApp("/app", "");
  fireEvent.click(screen.getByRole("button", { name: "Explore first" }));
  await screen.findByTestId("service-consent");
  expect(screen.queryByTestId("tester-invite")).toBeNull();
  expect(screen.queryByTestId("onboarding-name")).toBeNull();
  expect(screen.queryByRole("navigation")).toBeNull();
  expect(calls).toEqual([]);

  click("button-consent-agree");
  await screen.findByRole("button", { name: "Connect" }, { timeout: 4000 });
  fireEvent.click(screen.getByRole("link", { name: "Daily" }));
  await screen.findByRole("heading", { name: "Daily Sky Card" }, { timeout: 4000 });
  expect(location.pathname).toBe("/app/daily");
  expect(screen.queryByTestId("tester-invite")).toBeNull();
  expect(readBirthProfile()).toBeNull();
  expect(calls).toEqual([]);
});

it("keeps Explore first available if the phone cannot save onboarding", async () => {
  const { calls, click } = await openApp("/app", "");
  const write = Storage.prototype.setItem;
  const blocked = vi.spyOn(Storage.prototype, "setItem").mockImplementation(function (this: Storage, key, value) {
    if (key !== "hint_onboarding_complete_v3") write.call(this, key, value);
  });
  click("button-tester-later");
  expect(screen.getByRole("alert").textContent).not.toBe("");
  expect(screen.queryByTestId("service-consent")).toBeNull();

  blocked.mockRestore();
  click("button-tester-later");
  await screen.findByTestId("service-consent");
  expect(calls).toEqual([]);
});

it("lets someone explore without spending a prefilled code and reconnect from Today", async () => {
  const { click, calls } = await openApp();
  click("button-tester-later");
  await screen.findByTestId("button-consent-agree");
  click("button-consent-agree");
  const connect = await screen.findByRole("button", { name: "Connect" }, { timeout: 4000 });
  expect(readBirthProfile()).toBeNull();
  expect(calls).toEqual([]);
  fireEvent.click(connect);
  expect(await screen.findByTestId("input-tester-code")).toBeTruthy();
  expect(calls).toEqual([]);
});

it.each(["/app/readings", "/app/readings/unknown", "/app/journal", "/app/ask"])(
  "opens the connection screen from %s without spending the invite or sending a draft", async path => {
    const { click, calls } = await openApp(path);
    click("button-tester-later");
    await screen.findByTestId("button-consent-agree");
    click("button-consent-agree");
    if (path === "/app/ask") {
      const box = await screen.findByRole("textbox");
      fireEvent.change(box, { target: { value: "Keep my question" } });
      fireEvent.click(screen.getByRole("button", { name: "Send" }));
    }
    if (path === "/app/journal") {
      const field = await screen.findByTestId("input-journal-body");
      fireEvent.change(field, { target: { value: "Keep my journal" } });
      click("button-save-journal");
      await waitFor(() => expect(field.matches(":disabled")).toBe(false));
    }
    const connect = await screen.findByRole("button", { name: "Connect" }, { timeout: 3000 });
    fireEvent.click(connect);
    await screen.findByTestId("input-tester-code");
    expect(calls).toEqual([]);
    click("button-tester-later");
    if (path === "/app/ask") await screen.findByDisplayValue("Keep my question");
    if (path === "/app/journal") await screen.findByDisplayValue("Keep my journal");
    expect(calls).toEqual([]);
  },
);

it("connects, syncs the profile once after permission and opens the first card", async () => {
  const { click, calls, enter, owner, view } = await openApp();
  click("button-tester-connect");
  await screen.findByText(/code didn’t work/);
  enter("input-tester-code", "TEST-1234");
  click("button-tester-connect");
  await screen.findByTestId("onboarding-name");
  enter("onboarding-name", "Ivy");
  enter("onboarding-birth-year", "2000");
  enter("onboarding-birth-month", "02");
  enter("onboarding-birth-day", "29");
  click("button-save-onboarding-profile");
  await screen.findByTestId("service-consent");
  expect(readBirthProfile()?.name).toBe("Ivy");
  expect(calls).toEqual(["/api/readyz", "/api/device-sessions", "/api/readyz", "/api/device-sessions"]);
  click("button-consent-agree");
  await waitFor(() => expect(calls).toContain("/api/profile"));
  await waitFor(() => expect(localStorage.getItem("hint_pending_profile_v1:" + owner)).toBeNull());
  await waitFor(() => expect((screen.getByTestId("home-reveal-action") as HTMLButtonElement).disabled).toBe(false), { timeout: 4000 });
  click("home-reveal-action");
  await screen.findByTestId("home-reveal-trigger", {}, { timeout: 4000 });
  expect(calls.filter(path => path === "/api/daily-receipts/open")).toHaveLength(1);
  const energy = document.querySelector(".hint-home-energy-value > span")?.textContent;
  expect(energy).toMatch(/^\d+$/);
  expect(document.querySelector(".hint-home-hero")?.getAttribute("data-daily-card-id")).toBe("17-star");
  view.unmount();
  history.replaceState({}, "", "/app/daily");
  const daily = render(<App />);
  await waitFor(() => expect(document.querySelector(".hint-daily-report")?.getAttribute("data-daily-card-id")).toBe("17-star"), { timeout: 4000 });
  expect(document.querySelector(".hint-report-overall-score")?.textContent).toBe(energy);
  daily.unmount();
  history.replaceState({}, "", "/app");
  render(<App />);
  await screen.findByTestId("home-reveal-trigger", {}, { timeout: 4000 });
  expect(document.querySelector(".hint-home-energy-value > span")?.textContent).toBe(energy);
  expect(calls.filter(path => path === "/api/daily-receipts/open")).toHaveLength(1);
  await act(async () => { await Promise.resolve(); });
  expect(screen.queryByTestId("tester-invite")).toBeNull();
  expect(calls.filter(path => path === "/api/profile")).toHaveLength(1);
  expect(calls.filter(path => path === "/api/device-sessions")).toHaveLength(2);
});

it.each(["about", "contact", "privacy", "terms", "disclaimer"])("opens /%s directly without onboarding or enrollment", async page => {
  const request = vi.fn();
  vi.stubGlobal("fetch", request);
  vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
  vi.stubGlobal("IntersectionObserver", class { observe() {} unobserve() {} disconnect() {} });
  vi.stubGlobal("scrollTo", () => {});
  history.replaceState({}, "", "/" + page);
  render(<App />);
  await waitFor(() => expect(document.querySelector("[data-help-screen]")?.getAttribute("data-help-screen")).toBe(page));
  expect(screen.queryByTestId("button-start-onboarding")).toBeNull();
  expect(request).not.toHaveBeenCalled();
});
