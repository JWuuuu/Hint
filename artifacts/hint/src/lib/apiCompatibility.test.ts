// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  ApiCompatibilityError, getOrCreateDailyPull, setAuthTokenGetter, setBaseUrl,
  setRequestGuard, setRequestIdentityGetter, updateDailyPull,
} from "@workspace/api-client-react";
import { apiFetch, configureApiClient } from "./api";
import { startIdentityCoordination } from "./identity";
import { setServiceConsent } from "./serviceConsent";
import { currentHealth } from "../test/currentApi";

const origin = vi.hoisted(() => {
  vi.stubEnv("VITE_API_BASE_URL", "https://hint.invalid/demo");
  return "https://hint.invalid/demo/api/";
});
const health = origin + "health";
const today = "2026-12-14";
const historyDate = "2026-12-13";
const request = { anonId: "fixture", date: today, historyDate };
const fetcher = vi.fn<(url: string, options: RequestInit) => Promise<Response>>();
vi.mock("./deviceSession", () => ({
  getDeviceSessionToken: async () => "test-credential",
  invalidateDeviceSession: vi.fn(),
}));

beforeEach(() => {
  localStorage.setItem("hint_anon_id", "fixture");
  setServiceConsent(true);
  vi.stubGlobal("fetch", fetcher.mockReset());
  configureApiClient();
});
afterEach(() => {
  startIdentityCoordination()();
  setBaseUrl(null);
  setAuthTokenGetter(null);
  setRequestIdentityGetter(null);
  setRequestGuard(null);
  localStorage.clear();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const old = () => new Response("Not found", { status: 404 });

it.each([
  ["no health endpoint", old],
  ["legacy session middleware", () => Response.json({ code: "DEVICE_SESSION_REQUIRED" }, { status: 401 })],
  ["older server", () => Response.json({ status: "ready", migrationCount: 9, expectedMigrationCount: 9 })],
  ["incomplete migration", () => Response.json({ status: "ready", migrationCount: 9, expectedMigrationCount: 10 })],
  ["version ahead", () => Response.json({ status: "ready", migrationCount: 11, expectedMigrationCount: 11 })],
  ["unready", () => Response.json({ status: "unavailable", migrationCount: 10, expectedMigrationCount: 10 })],
  ["string count", () => Response.json({ status: "ready", migrationCount: "10", expectedMigrationCount: 10 })],
  ["null response", () => Response.json(null)],
  ["null ledger", () => Response.json({ status: "ready", migrationCount: null, expectedMigrationCount: null })],
  ["missing expectation", () => Response.json({ status: "ready", migrationCount: 10 })],
  ["503", () => Response.json({ status: "ready", migrationCount: 10, expectedMigrationCount: 10 }, { status: 503 })],
  ["malformed JSON", () => new Response("{", { headers: { "content-type": "application/json" } })],
  ["gateway", () => new Response("<html>Starting</html>")],
  ["offline", () => { throw new TypeError("Network offline"); }],
] as const)("does not send the date or note to %s", async (_, fixture) => {
  fetcher.mockImplementation(async () => fixture());
  await expect(getOrCreateDailyPull(request)).rejects.toBeInstanceOf(ApiCompatibilityError);
  await expect(updateDailyPull({ ...request, note: "Private" })).rejects.toBeInstanceOf(ApiCompatibilityError);
  expect(fetcher.mock.calls.map(([url]) => url)).toEqual([health, health]);
  for (const [, init] of fetcher.mock.calls) {
    expect(init).toMatchObject({ method: "GET", credentials: "omit", cache: "no-store", redirect: "error", referrerPolicy: "no-referrer" });
    expect(init.body).toBeUndefined();
    expect(init.headers).toBeUndefined();
  }
});

it("rechecks on every save and never falls back to the old PATCH after a rolling downgrade", async () => {
  let ready = true;
  let upgraded = true;
  const records = { [today]: "Today", [historyDate]: "Yesterday" };
  fetcher.mockImplementation(async (url, init) => {
    if (url === health) return ready ? currentHealth() : old();
    // The legacy router strips historyDate and writes the date field.
    if (url === origin + "daily-pull/history" && !upgraded) return old();
    const { date, historyDate, note } = JSON.parse(String(init.body));
    const day = upgraded && historyDate ? historyDate : date;
    if (init.method === "PATCH") records[day as keyof typeof records] = note;
    return Response.json({ pullDate: day, note: records[day as keyof typeof records] });
  });
  expect(await getOrCreateDailyPull(request)).toMatchObject({ note: "Yesterday" });
  ready = upgraded = false;
  await expect(updateDailyPull({ ...request, note: "Wrong" })).rejects.toBeInstanceOf(ApiCompatibilityError);
  ready = true;
  await expect(updateDailyPull({ ...request, note: "Race" })).rejects.toMatchObject({ status: 404 });
  upgraded = true;
  await updateDailyPull({ ...request, note: "Edited" });
  expect(records).toEqual({ [today]: "Today", [historyDate]: "Edited" });
  expect(fetcher.mock.calls.map(([url]) => url)).toEqual([
    health, origin + "daily-pull/history", health, health, origin + "daily-pull/history", health, origin + "daily-pull/history",
  ]);
});

it.each(["headers", "body"])("bounds a stalled health %s even if WebKit ignores abort", async phase => {
  vi.useFakeTimers();
  const stall = () => new Promise<never>(() => {});
  fetcher.mockImplementation(async () => phase === "headers" ? stall() : Object.assign(currentHealth(), { json: stall }));
  const check = expect(updateDailyPull({ ...request, note: "Retry" })).rejects.toBeInstanceOf(ApiCompatibilityError);
  await vi.advanceTimersByTimeAsync(75_001);
  await check;
  expect(fetcher).toHaveBeenCalledTimes(1);
});

it("honors cancellation and withdrawn permission while waiting", async () => {
  const controller = new AbortController();
  fetcher.mockImplementationOnce(async () => { controller.abort(); return currentHealth(); });
  await expect(updateDailyPull({ ...request, note: "Test" }, { signal: controller.signal })).rejects.toMatchObject({ name: "AbortError" });
  const speech = apiFetch(origin + "speech", { method: "POST", body: "{}" });
  setServiceConsent(false);
  await expect(speech).rejects.toMatchObject({ name: "ServiceConsentRequiredError" });
  expect(fetcher.mock.calls.map(([url]) => url)).toEqual([health]);
});

it("allows a slow history check while today's pull and speech proceed independently", async () => {
  vi.useFakeTimers();
  fetcher.mockImplementation(async url => {
    if (url === health) {
      await new Promise(resolve => setTimeout(resolve, 60_000));
      return currentHealth();
    }
    return Response.json({ pullDate: url.endsWith("/history") ? historyDate : today });
  });
  const save = updateDailyPull({ ...request, note: "Earlier" });
  await vi.advanceTimersByTimeAsync(5000);
  expect(await getOrCreateDailyPull({ date: today, anonId: "fixture" })).toMatchObject({ pullDate: today });
  expect((await apiFetch(origin + "speech", { method: "POST", body: "{}" })).ok).toBe(true);
  expect(fetcher.mock.calls.map(([url]) => url)).toEqual([health, origin + "daily-pull", origin + "speech"]);
  await vi.advanceTimersByTimeAsync(55_000);
  expect(await save).toMatchObject({ pullDate: historyDate });
  expect(fetcher.mock.calls.filter(([, init]) => init.method === "PATCH").map(([url]) => url))
    .toEqual([origin + "daily-pull/history"]);
});

it.each(["POST", "PATCH"])("checks explicit history %s without sending its query or body to health", async method => {
  const url = origin + "daily-pull/history?view=private";
  const init = { method, body: JSON.stringify(request) };
  fetcher.mockResolvedValueOnce(old()).mockResolvedValueOnce(currentHealth()).mockResolvedValueOnce(Response.json({ pullDate: historyDate }));
  await expect(apiFetch(url, init)).rejects.toBeInstanceOf(ApiCompatibilityError);
  expect((await apiFetch(url, init)).ok).toBe(true);
  expect(fetcher.mock.calls.map(([url]) => url)).toEqual([health, health, url]);
  expect(fetcher.mock.calls[0]![1].body).toBeUndefined();
  expect(fetcher.mock.calls[2]![1]).toMatchObject(init);
});

it.each([
  ["daily-pull", "{"], ["daily-pull", "null"], ["daily-pull/history", JSON.stringify({ date: today })],
  ...[null, 3, "2026-02-30", today, "2026-12-15"].map(historyDate =>
    ["daily-pull", JSON.stringify({ date: today, historyDate })]),
])("rejects an ambiguous %s body before sending anything (%s)", async (route, body) => {
  await expect(apiFetch(origin + route, { method: "PATCH", body })).rejects.toBeInstanceOf(ApiCompatibilityError);
  expect(fetcher).not.toHaveBeenCalled();
});

const changed = [
  "POST daily-pull", "PATCH daily-pull", "POST daily-receipts/get-or-create", "PATCH daily-receipts/open", "POST daily-receipts/sync",
  "GET device-session/recovery", "POST device-session/recovery", "POST device-recovery",
  "DELETE device-session", "POST device-sessions", "POST hint/chat", "POST tarot/reading", "POST tarot/structured-reading",
  "POST tarot/chat", "POST tarot/spread-recommendation", "POST astro/natal", "POST astro/transits", "POST astro/synastry",
  "POST astro/geo-details", "POST astro/timezone", "POST astrology/birth-chart", "POST astrology/recalculate-chart",
  "POST ai/astro-interpretation", "POST compatibility/invite/private-token/complete", "GET visual/nasa/apod?date=2026-01-01",
  "POST speech", "POST speech/transcription", "POST transcribe",
];
describe.each(["legacy", "current"])("%s server", version => {
  it.each(changed)("sends %s once without a migration check", async route => {
    const [method, path] = route.split(" ");
    const url = origin + path;
    const body = method === "POST" || method === "PATCH" ? JSON.stringify({ featureType: "daily-card", date: today }) : undefined;
    const missing = version === "legacy" && (path === "device-session/recovery" || path === "device-recovery");
    fetcher.mockImplementation(async target => {
      if (target === health) return version === "legacy" ? old() : currentHealth();
      if (missing) return old();
      return Response.json({ ok: true });
    });
    const result = await apiFetch(url, { method, body });
    expect(result.status).toBe(missing ? 404 : 200);
    expect(fetcher).toHaveBeenCalledExactlyOnceWith(url, expect.objectContaining({ method, credentials: "omit", redirect: "error" }));
    expect(fetcher.mock.calls[0]![1].body).toBe(body);
  });
});

it("keeps unchanged profile, journal, wake and non-Tarot receipt requests available", async () => {
  fetcher.mockImplementation(async () => Response.json({}));
  const paths = ["profile", "journal", "readyz", "reading-days", "daily-receipts/get-or-create"];
  for (const path of paths) {
    const init = path === "daily-receipts/get-or-create" ? { method: "POST", body: '{"featureType":"daily-hint"}' } : {};
    await apiFetch(origin + path, init);
  }
  expect(fetcher.mock.calls.map(([url]) => url)).toEqual(paths.map(path => origin + path));
});
