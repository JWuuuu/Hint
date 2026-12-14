// @vitest-environment jsdom
import { stubCurrentApi } from "../test/currentApi";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const origin = "https://demo.hint.test";
const daily = origin + "/api/daily-receipts/get-or-create";
const ready = origin + "/api/readyz";
const loading = () => new Response("<html>Starting</html>", { headers: { "Content-Type": "text/html" } });
const assignment = () => Response.json({
  id: "today", featureType: "daily-card", dailyKey: "2026-12-11", assignedCardId: "17-star",
  serverTime: "2026-12-11T18:00:00Z", expiresAt: "2026-12-12T00:00:00Z", openedAt: null,
});
const request = vi.fn();
const success = vi.fn();
const failure = vi.fn();
let stop: () => void;
let events: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  vi.resetModules();
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-11T12:00:00"));
  vi.stubEnv("VITE_API_BASE_URL", origin);
  vi.stubGlobal("navigator", { onLine: true, locks: { request: (_: string, _opts: unknown, work: () => unknown) => work() } });
  stubCurrentApi(request.mockReset());
  localStorage.clear();
  localStorage.setItem("hint_anon_id", "reader");
  localStorage.setItem("hint_service_consent_v1", JSON.stringify({ version: 1, granted: true, at: "2026-12-11" }));
  localStorage.setItem(`hint_device_session_v1:${encodeURIComponent(origin)}:reader`,
    JSON.stringify({ token: "x".repeat(64), ownerId: "remote-reader", expiresAt: "2099-01-01" }));
  success.mockReset();
  failure.mockReset();
  events = vi.spyOn(window, "addEventListener");
});
afterEach(() => {
  stop?.();
  for (const [name, listener] of events.mock.calls) if (name === "online") window.removeEventListener(name, listener);
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

it("recovers a sealed letter and a failed note read together after a long startup", async () => {
  const { watchDailyCard, dailyReadRecovery } = await import("./dailyRestore");
  let awake = false;
  request.mockImplementation(async url => {
    if (!awake) return loading();
    return url === ready ? Response.json({ status: "ready" }) : assignment();
  });
  stop = watchDailyCard(success, failure);
  await vi.advanceTimersByTimeAsync(0);
  expect(failure).toHaveBeenCalledOnce();
  const readNote = vi.fn();
  dailyReadRecovery()(new TypeError("Network error"), () => true, readNote);
  await vi.advanceTimersByTimeAsync(90_000);
  expect(success).not.toHaveBeenCalled();
  expect(readNote).not.toHaveBeenCalled();
  awake = true;
  await vi.advanceTimersByTimeAsync(20_000);
  expect(success).toHaveBeenCalledWith(expect.objectContaining({ openedAt: null, assignedCardId: "17-star" }));
  expect(readNote).toHaveBeenCalledOnce();
  expect(request.mock.calls.filter(([url]) => url === ready)).toHaveLength(9);
  expect(request.mock.calls.filter(([url]) => url !== ready).map(([url, init]) => [url, init.method]))
    .toEqual([[daily, "POST"], [daily, "POST"]]);
  for (const [url, init] of request.mock.calls) {
    if (url !== ready) continue;
    expect(init.method).toBe("GET");
    expect(init.headers).toBeUndefined();
    expect(init.body).toBeUndefined();
  }
});

it.each([401, 403, 429])("does not retry a refused read (%s)", async status => {
  const { watchDailyCard } = await import("./dailyRestore");
  request.mockResolvedValueOnce(new Response(null, { status }));
  stop = watchDailyCard(success, failure);
  await vi.advanceTimersByTimeAsync(130_000);
  expect(failure).toHaveBeenCalledOnce();
  expect(request).toHaveBeenCalledOnce();
});

it.each(["leave", "switch", "withdraw", "offline"])("stops a scheduled check on %s", async change => {
  const { watchDailyCard } = await import("./dailyRestore");
  request.mockResolvedValueOnce(new Response(null, { status: 503 })).mockResolvedValueOnce(loading());
  stop = watchDailyCard(success, failure);
  await vi.advanceTimersByTimeAsync(0);
  if (change === "leave") stop();
  if (change === "switch") localStorage.setItem("hint_anon_id", "other");
  if (change === "withdraw") localStorage.removeItem("hint_service_consent_v1");
  if (change === "offline") vi.stubGlobal("navigator", { onLine: false });
  await vi.advanceTimersByTimeAsync(130_000);
  expect(request.mock.calls.map(([url]) => url)).toEqual([daily, ready]);
  expect(success).not.toHaveBeenCalled();
});

it("does not enter a retry loop if readiness succeeds but the read times out again", async () => {
  const { watchDailyCard } = await import("./dailyRestore");
  request.mockRejectedValueOnce(new DOMException("Timeout", "TimeoutError"))
    .mockResolvedValueOnce(Response.json({ status: "ready" }))
    .mockRejectedValueOnce(new TypeError("Connection lost"));
  stop = watchDailyCard(success, failure);
  await vi.advanceTimersByTimeAsync(130_000);
  expect(request.mock.calls.map(([url]) => url)).toEqual([daily, ready, daily]);
  expect(failure).toHaveBeenCalledTimes(2);
});

it("respects a rate limit even when the phone reconnects during the read", async () => {
  const { watchDailyCard } = await import("./dailyRestore");
  let finish!: (value: Response) => void;
  request.mockImplementationOnce(() => new Promise<Response>(resolve => { finish = resolve; }));
  stop = watchDailyCard(success, failure);
  await vi.advanceTimersByTimeAsync(0);
  window.dispatchEvent(new Event("online"));
  finish(new Response(null, { status: 429 }));
  await vi.advanceTimersByTimeAsync(130_000);
  expect(failure).toHaveBeenCalledOnce();
  expect(request).toHaveBeenCalledOnce();
});

it("does not issue a second recovery read after a successful foreground refresh", async () => {
  const { watchDailyCard } = await import("./dailyRestore");
  request.mockResolvedValueOnce(loading()).mockResolvedValueOnce(loading()).mockResolvedValueOnce(assignment());
  stop = watchDailyCard(success, failure);
  await vi.advanceTimersByTimeAsync(0);
  window.dispatchEvent(new Event("focus"));
  await vi.advanceTimersByTimeAsync(130_000);
  expect(success).toHaveBeenCalledOnce();
  expect(request.mock.calls.map(([url]) => url)).toEqual([daily, ready, daily]);
});

it.each([503, 429])("honours Retry during a shared read without repeating a refused request (%s)", async status => {
  const { watchDailyCard } = await import("./dailyRestore");
  let finish!: (value: Response) => void;
  request.mockImplementationOnce(() => new Promise<Response>(resolve => { finish = resolve; }))
    .mockResolvedValueOnce(assignment());
  const first = watchDailyCard(success, failure);
  await vi.advanceTimersByTimeAsync(0);
  first();
  stop = watchDailyCard(success, failure, { dailyKey: "2026-12-11", retryPending: true });
  await vi.advanceTimersByTimeAsync(0);
  expect(request).toHaveBeenCalledOnce();
  // The outstanding read belongs to the old day even if a retry crosses midnight.
  vi.setSystemTime(new Date("2026-12-12T00:00:01"));
  finish(new Response(null, { status }));
  await vi.advanceTimersByTimeAsync(0);
  expect(request.mock.calls.map(([url]) => url)).toEqual(status === 503 ? [daily, daily] : [daily]);
  for (const [, init] of request.mock.calls) {
    expect(JSON.parse(init.body).dailyKey).toBe("2026-12-11");
  }
  if (status === 503) {
    expect(success).toHaveBeenCalledWith(expect.objectContaining({ openedAt: null }));
    expect(failure).not.toHaveBeenCalled();
  } else {
    expect(success).not.toHaveBeenCalled();
    expect(failure).toHaveBeenCalledOnce();
  }
});
