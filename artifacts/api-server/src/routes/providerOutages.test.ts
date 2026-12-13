import { IncomingMessage, ServerResponse } from "node:http";
import { Socket } from "node:net";
import express from "express";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { astrologyCircuit, nasaCircuit, openaiCircuit } from "../lib/providerCircuit";
import { requestContext } from "../lib/requestContext";
import { errorHandler } from "../lib/errorHandler";
import tarot from "./tarot";
import astrology from "./astrology";

const mocks = vi.hoisted(() => ({
  create: vi.fn(), fetch: vi.fn(), charge: vi.fn(), insert: vi.fn(), save: vi.fn(), log: vi.fn(),
}));
vi.mock("@workspace/db", () => ({
  db: { insert: mocks.insert }, pool: {}, readingsTable: {}, compatibilityInvitesTable: {}, deviceSessionsTable: {}, historyClearsTable: {},
}));
vi.mock("../lib/logger", () => ({ logger: { error: mocks.log } }));
vi.mock("../lib/openaiConfig.js", () => ({
  openaiApiKey: "fixture", openaiModel: "fixture", getOpenAIClient: () => ({ chat: { completions: { create: mocks.create } } }),
}));
vi.mock("../lib/aiCostGuards", async original => ({ ...await original<object>(), consumeAiBudget: mocks.charge }));

beforeEach(() => {
  vi.stubEnv("ASTROLOGYAPI_API_KEY", "fixture");
  vi.stubEnv("ASTROLOGYAPI_USER_ID", "fixture");
  vi.stubEnv("NASA_API_KEY", "fixture");
  vi.stubGlobal("fetch", mocks.fetch);
  mocks.insert.mockReturnValue({ values: mocks.save });
  mocks.charge.mockResolvedValue(true);
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.resetAllMocks();
  openaiCircuit.reset();
  astrologyCircuit.reset();
  nasaCircuit.reset();
});

// Exercise the actual router, provider adapter and JSON error envelope without
// opening a listener. Only outbound calls, admission and history storage are stubbed.
async function request(path: string, body?: object) {
  const app = express();
  app.use(requestContext);
  app.use((req, _res, next) => { req.body = body; next(); });
  app.use(tarot, astrology, errorHandler);
  const req = new IncomingMessage(new Socket());
  req.method = body ? "POST" : "GET";
  req.url = path;
  const res = new ServerResponse(req);
  const data = await new Promise<string>(resolve => {
    res.end = (chunk?: unknown) => { resolve(String(chunk)); return res; };
    app(req, res);
  });
  const result = JSON.parse(data);
  if (res.statusCode >= 400) {
    expect(result).toMatchObject({
      code: "PROVIDER_UNAVAILABLE", retryable: true, retryAfter: Number(res.getHeader("retry-after")),
      requestId: res.getHeader("x-request-id"),
    });
    expect(result.retryAfter).toBeGreaterThan(0);
    expect(data + JSON.stringify(mocks.log.mock.calls)).not.toMatch(/private|fixture|stack/i);
  }
  return { status: res.statusCode, body: result };
}

it("does not persist a failed, empty or truncated reading, then saves one complete retry", async () => {
  const read = () => request("/tarot/reading", { anonId: "tester", question: "private question", spreadType: "single" });
  mocks.create.mockRejectedValueOnce(Object.assign(new Error("private upstream failure"), { status: 500 }))
    .mockResolvedValueOnce({ choices: [{ finish_reason: "stop", message: { content: "" } }] })
    .mockResolvedValueOnce({ choices: [{ finish_reason: "length", message: { content: "Partial letter" } }] })
    .mockResolvedValueOnce({ choices: [{ finish_reason: "stop", message: { content: "A complete letter.\nQUOTE: One step." } }] });
  for (const status of [502, 502, 502, 503]) {
    const failed = await read();
    expect(failed.status).toBe(status);
    expect(failed.body).not.toHaveProperty("interpretation");
    expect(mocks.insert).not.toHaveBeenCalled();
  }
  expect(mocks.create).toHaveBeenCalledTimes(3);
  expect(mocks.charge).toHaveBeenCalledTimes(3);
  vi.useFakeTimers({ toFake: ["Date"] });
  try {
    vi.setSystemTime(Date.now() + 16_000);
    expect(await read()).toMatchObject({ status: 200, body: { interpretation: "A complete letter." } });
    expect(mocks.save).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ whisper: "One step." }));
  } finally { vi.useRealTimers(); }
});

it.each(["A letter without its summary.", "QUOTE: An isolated summary.", "An answer.\nQUOTE:   "])(
  "does not invent the missing half of a completed provider response (%s)", async content => {
    mocks.create.mockResolvedValueOnce({ choices: [{ finish_reason: "stop", message: { content } }] });
    const failed = await request("/tarot/reading", { anonId: "tester", question: "Where do I start?", spreadType: "single" });
    expect(failed.status).toBe(502);
    expect(mocks.insert).not.toHaveBeenCalled();
  },
);

it("never returns or caches a half-calculated chart when the second provider call fails", async () => {
  const profile = { birthDate: "1996-11-12", birthTime: "09:20", birthPlace: "Chicago", latitude: 41.87, longitude: -87.62, timezoneOffset: -6 };
  const planets = [{ name: "Sun", sign: "Scorpio", normDegree: 20 }];
  mocks.fetch.mockResolvedValueOnce(Response.json(planets))
    .mockResolvedValueOnce(new Response("private", { status: 503 }))
    .mockResolvedValueOnce(Response.json(planets)).mockResolvedValueOnce(Response.json({}));
  const read = () => request("/astro/natal", { profile });
  const failed = await read();
  expect(failed.status).toBe(502);
  expect(failed.body).not.toHaveProperty("chart");
  expect(await read()).toMatchObject({ status: 200, body: { mode: "live", cached: false } });
  expect(await read()).toMatchObject({ status: 200, body: { mode: "live", cached: true } });
  expect(mocks.fetch).toHaveBeenCalledTimes(4);
});

it("fails fast during NASA backoff without replaying a dated request or blocking charts", async () => {
  mocks.fetch.mockResolvedValueOnce(new Response("private", { status: 503, headers: { "Retry-After": "9" } }))
    .mockResolvedValueOnce(Response.json({ timezoneOffset: -6 }));
  const read = () => request("/visual/nasa/apod?date=2026-10-16");
  expect(await read()).toMatchObject({ status: 502, body: { retryAfter: 9 } });
  expect(await read()).toMatchObject({ status: 503 });
  expect(mocks.fetch).toHaveBeenCalledOnce();
  expect(await request("/astro/timezone", { latitude: 41.8, longitude: -87.63 })).toMatchObject({ status: 200, body: { mode: "live" } });
});

it("lets the first two-chart request after cooldown complete the single recovery probe", async () => {
  const userProfile = { birthDate: "1994-03-11", birthTime: "10:20", birthPlace: "Chicago", latitude: 41.87, longitude: -87.62, timezoneOffset: -6 };
  const partnerProfile = { ...userProfile, birthDate: "1997-02-19" };
  mocks.fetch.mockResolvedValueOnce(new Response("private", { status: 429 }))
    .mockResolvedValueOnce(Response.json([{ name: "Venus", sign: "Aries", normDegree: 3 }]))
    .mockResolvedValueOnce(Response.json({}))
    .mockResolvedValueOnce(Response.json([{ name: "Moon", sign: "Aries", normDegree: 4 }]))
    .mockResolvedValueOnce(Response.json({}));
  vi.useFakeTimers({ toFake: ["Date"] });
  try {
    expect((await request("/astro/natal", { profile: userProfile })).status).toBe(429);
    expect((await request("/astro/synastry", { userProfile, partnerProfile })).status).toBe(503);
    expect(mocks.fetch).toHaveBeenCalledOnce();
    vi.setSystemTime(Date.now() + 15_000);
    expect(await request("/astro/synastry", { userProfile, partnerProfile })).toMatchObject({ status: 200, body: { mode: "live" } });
    expect(mocks.fetch).toHaveBeenCalledTimes(5);
  } finally { vi.useRealTimers(); }
});
