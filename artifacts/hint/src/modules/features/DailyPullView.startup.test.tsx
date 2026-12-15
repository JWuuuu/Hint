// @vitest-environment jsdom
import { onlineManager, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { configureApiClient } from "../../lib/api";
import { startIdentityCoordination } from "../../lib/identity";
import { LanguageProvider } from "../../lib/i18n";
import { readTextDraft, textDraftKey } from "../../lib/textDraft";
import { DailyPullView } from "./DailyPullView";

const origin = vi.hoisted(() => {
  vi.stubEnv("VITE_API_BASE_URL", "https://demo.hint.test");
  return "https://demo.hint.test";
});
vi.mock("../../lib/useReadingDays", () => ({ useReadingDays: () => ({ data: [] }) }));
vi.mock("../../lib/useProfile", () => ({ useProfile: () => ({ profile: null }) }));
vi.mock("../../lib/useDailyTarotDay", () => ({ useDailyTarotDay: () => "2026-12-11" }));
vi.mock("../receipt-printer/DailyReceiptButton", () => ({ DailyReceiptButton: () => null }));

const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
afterEach(() => {
  cleanup();
  onlineManager.setOnline(true);
  client.clear();
  startIdentityCoordination()();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  localStorage.clear();
});

it("recovers Daily through the real API client and preserves a draft if the host sleeps again on save", async () => {
  vi.stubEnv("VITE_API_BASE_URL", origin);
  localStorage.setItem("hint_anon_id", "reader");
  localStorage.setItem("hint_service_consent_v1", JSON.stringify({ version: 1, granted: true, at: "2026-12-11" }));
  localStorage.setItem(`hint_device_session_v1:${encodeURIComponent(origin)}:reader`,
    JSON.stringify({ token: "x".repeat(64), ownerId: "remote-reader", expiresAt: "2099-01-01" }));
  vi.stubGlobal("navigator", { onLine: true, locks: { request: (_: string, _opts: unknown, work: () => unknown) => work() } });
  const draft = textDraftKey("daily", "reader", "2026-12-11");
  const loading = () => new Response("<html>Starting</html>", { headers: { "Content-Type": "text/html" } });
  let finish!: (response: Response) => void;
  let awake = false;
  const request = vi.fn(async (url: string, init: RequestInit) => {
    if (url === origin + "/api/readyz") return new Promise<Response>(resolve => { finish = resolve; });
    if (url === origin + "/api/health") return Response.json({ status: "ready", migrationCount: 10, expectedMigrationCount: 10 });
    if (!awake) return loading();
    if (url === origin + "/api/daily-receipts/get-or-create") return Response.json({
      id: "today", featureType: "daily-card", dailyKey: "2026-12-11", assignedCardId: "17-star",
      serverTime: "2026-12-11T18:00:00Z", expiresAt: "2026-12-12T00:00:00Z", openedAt: null,
    });
    if (url === origin + "/api/daily-pull") return Response.json({
      pullDate: "2026-12-11", isFlipped: false, cardId: "17-star",
      note: JSON.parse(String(init.body)).note ?? "Earlier note",
    });
    throw new Error("Unexpected request");
  });
  vi.stubGlobal("fetch", request);
  configureApiClient();
  render(<QueryClientProvider client={client}><LanguageProvider><DailyPullView /></LanguageProvider></QueryClientProvider>);
  await screen.findByText(/notes could not be loaded/);
  await waitFor(() => expect(request.mock.calls.filter(([url]) => !url.endsWith("/health"))).toHaveLength(3));
  awake = true;
  finish(Response.json({ status: "ready" }));
  const field = await screen.findByDisplayValue("Earlier note");
  await screen.findByText(/still sealed/);
  expect(request.mock.calls.filter(([url]) => url.endsWith("/readyz"))).toHaveLength(1);

  awake = false;
  onlineManager.setOnline(false);
  fireEvent.change(field, { target: { value: "New draft" } });
  fireEvent.blur(field);
  const retry = await screen.findByRole("button", { name: /Retry saving/ });
  expect(readTextDraft(draft)?.text).toBe("New draft");
  expect(request.mock.calls.filter(([, init]) => init.method === "PATCH")).toHaveLength(1);
  onlineManager.setOnline(true);
  awake = true;
  fireEvent.click(retry);
  await waitFor(() => expect(readTextDraft(draft)).toBeNull());
  expect(request.mock.calls.some(([url]) => url.endsWith("/open") || url.endsWith("/device-sessions"))).toBe(false);
});

it.each(["health", "history route"])("locks yesterday and keeps a draft when the server loses its %s on blur", async missing => {
  vi.stubEnv("VITE_API_BASE_URL", origin);
  localStorage.setItem("hint_anon_id", "reader");
  localStorage.setItem("hint_service_consent_v1", JSON.stringify({ version: 1, granted: true, at: "2026-12-11" }));
  localStorage.setItem(`hint_device_session_v1:${encodeURIComponent(origin)}:reader`,
    JSON.stringify({ token: "x".repeat(64), ownerId: "remote-reader", expiresAt: "2099-01-01" }));
  vi.stubGlobal("navigator", { onLine: true, locks: { request: (_: string, _opts: unknown, work: () => unknown) => work() } });
  const draft = textDraftKey("daily", "reader", "2026-12-10");
  let current = true;
  let historyAvailable = true;
  let today = "Today’s note";
  let yesterday = "Earlier note";
  const request = vi.fn(async (url: string, init: RequestInit) => {
    if (url === origin + "/api/health") return current ? Response.json({
      status: "ready", migrationCount: 10, expectedMigrationCount: 10,
    }) : new Response("Not found", { status: 404 });
    if (url === origin + "/api/daily-receipts/get-or-create") return Response.json({
      id: "today", featureType: "daily-card", dailyKey: "2026-12-11", assignedCardId: "17-star",
      serverTime: "2026-12-11T18:00:00Z", expiresAt: "2026-12-12T00:00:00Z", openedAt: null,
    });
    if (url === origin + "/api/daily-pull") {
      if (init.method === "PATCH") today = JSON.parse(String(init.body)).note;
      return Response.json({ pullDate: "2026-12-11", isFlipped: false, cardId: "17-star", note: today });
    }
    if (url === origin + "/api/daily-pull/history" && current) {
      if (!historyAvailable) return Response.json({ code: "ROUTE_NOT_FOUND" }, { status: 404 });
      if (init.method === "PATCH") yesterday = JSON.parse(String(init.body)).note;
      return Response.json({ pullDate: "2026-12-10", isFlipped: false, noteOnly: true, note: yesterday });
    }
    throw new Error("Unexpected request");
  });
  vi.stubGlobal("fetch", request);
  configureApiClient();
  render(<QueryClientProvider client={client}><LanguageProvider><DailyPullView /></LanguageProvider></QueryClientProvider>);
  await screen.findByDisplayValue(today);
  current = false;
  fireEvent.click(screen.getByTestId("daily-date-strip").querySelector('[data-date="2026-12-10"]')!);
  const field = () => screen.getByTestId("input-pull-note") as HTMLTextAreaElement;
  expect(field().readOnly).toBe(true);
  await screen.findByText(/To protect today’s note/);
  fireEvent.change(field(), { target: { value: "Blocked" } });
  fireEvent.blur(field());
  expect(readTextDraft(draft)).toBeNull();
  current = true;
  fireEvent.click(screen.getByRole("button", { name: "Retry" }));
  await screen.findByDisplayValue(yesterday);
  expect(field().readOnly).toBe(false);
  fireEvent.change(field(), { target: { value: "My edit" } });
  if (missing === "health") current = false;
  else historyAvailable = false;
  fireEvent.blur(field());
  await screen.findByText(/To protect today’s note/);
  expect(field().readOnly).toBe(true);
  expect(readTextDraft(draft)?.text).toBe("My edit");
  const patches = () => request.mock.calls.filter(([, init]) => init.method === "PATCH").map(([url]) => url);
  const attempts = missing === "health" ? 0 : 1;
  expect(patches()).toEqual(Array(attempts).fill(origin + "/api/daily-pull/history"));
  expect(today).toBe("Today’s note");
  expect(yesterday).toBe("Earlier note");

  current = true;
  historyAvailable = true;
  fireEvent.click(screen.getByRole("button", { name: "Retry" }));
  fireEvent.click(await screen.findByRole("button", { name: /Retry saving/ }));
  await waitFor(() => expect(readTextDraft(draft)).toBeNull());
  expect(yesterday).toBe("My edit");
  expect(today).toBe("Today’s note");
  expect(patches()).toEqual(Array(attempts + 1).fill(origin + "/api/daily-pull/history"));
});
