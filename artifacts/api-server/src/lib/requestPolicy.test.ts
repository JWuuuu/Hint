import { nasaCircuit } from "./providerCircuit";
import { afterEach, expect, it, vi } from "vitest";
import { getNasaApodProxy } from "../modules/astrology/astroProxyService";
import { retryRead } from "./requestPolicy";

afterEach(() => {
  nasaCircuit.reset();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

it("retries one unavailable visual with the same date under a single deadline", async () => {
  vi.stubEnv("NASA_API_KEY", "fixture");
  const date = "2026-10-12";
  const read = vi.fn()
    .mockResolvedValueOnce(new Response("Unavailable", { status: 503 }))
    .mockResolvedValueOnce(Response.json({ date, title: "A star", url: "https://example.invalid/star" }));
  vi.stubGlobal("fetch", read);
  expect(await getNasaApodProxy(date)).toMatchObject({ mode: "live", date, title: "A star" });
  expect(read).toHaveBeenCalledTimes(2);
  expect(read.mock.calls[0][0]).toContain("date=" + date);
  expect(read.mock.calls[1][0]).toBe(read.mock.calls[0][0]);
  expect(read.mock.calls[1][1].signal).toBe(read.mock.calls[0][1].signal);
});

it.each([[400, null], [401, null], [429, null], [503, "90"]] as const)(
  "respects a %i response and Retry-After %s without switching to today's visual",
  async (status, retryAfter) => {
    vi.stubEnv("NASA_API_KEY", "fixture");
    const headers = new Headers();
    if (retryAfter) headers.set("Retry-After", retryAfter);
    const read = vi.fn().mockResolvedValue(new Response("Unavailable", { status, headers }));
    vi.stubGlobal("fetch", read);
    await expect(getNasaApodProxy("2026-10-13")).rejects.toMatchObject({
      name: "ProviderUnavailable", provider: "nasa", status: status === 429 ? 429 : 502,
      retryAfter: retryAfter ? 90 : status === 429 ? 15 : 2,
    });
    expect(read).toHaveBeenCalledOnce();
  },
);

it("stops after a second temporary connection failure", async () => {
  const error = new TypeError("fetch failed", { cause: { code: "ECONNRESET" } });
  const read = vi.fn().mockRejectedValue(error);
  await expect(retryRead(new AbortController().signal, read)).rejects.toBe(error);
  expect(read).toHaveBeenCalledTimes(2);
});

it("cancels the backoff when the phone leaves the screen", async () => {
  const controller = new AbortController();
  const read = vi.fn().mockRejectedValue({ status: 502 });
  const response = retryRead(controller.signal, read);
  await Promise.resolve();
  controller.abort();
  await expect(response).rejects.toMatchObject({ name: "AbortError" });
  expect(read).toHaveBeenCalledOnce();
});

it("keeps automatic SDK retries off for paid POSTs", async () => {
  vi.stubEnv("OPENAI_API_KEY", "test-only");
  vi.resetModules();
  const { getOpenAIClient } = await import("./openaiConfig");
  const client = getOpenAIClient();
  expect(client.maxRetries).toBe(0);
  expect(client.timeout).toBe(20_000);
});
