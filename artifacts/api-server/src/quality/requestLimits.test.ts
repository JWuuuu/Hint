import { IncomingMessage, ServerResponse } from "node:http";
import { Socket } from "node:net";
import { afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest";
import type { Express } from "express";
import { followUp, question } from "../lib/requestLimits";

const query = vi.hoisted(() => vi.fn());
const takeBudget = vi.hoisted(() => vi.fn());
vi.mock("@workspace/db", () => ({ pool: { query } }));
vi.mock("../lib/durableBudget", async original => ({
  ...await original<typeof import("../lib/durableBudget")>(), takeBudget,
}));

let app: Express;
beforeAll(async () => {
  vi.stubEnv("LOG_LEVEL", "silent");
  vi.stubEnv("HINT_TRUSTED_PROXIES", "10.0.0.1");
  app = (await import("../app")).default;
});
beforeEach(() => {
  query.mockReset().mockResolvedValue({ rows: [{ id: "test", owner_id: "fixture", expires_at: new Date() }] });
  takeBudget.mockClear();
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("HINT_ALLOWED_ORIGINS", "https://first.test, https://second.test, *, null");
});
afterEach(() => vi.unstubAllEnvs());

// Feed bytes through Express's real body parser, even without a listening port.
async function request(path: string, body?: object, origin?: string, remote = "10.0.0.1", preflight = false) {
  const req = new IncomingMessage(new Socket());
  Object.defineProperty(req.socket, "remoteAddress", { value: remote });
  req.url = "/api/" + path;
  req.method = preflight ? "OPTIONS" : body ? "POST" : "GET";
  req.headers["x-forwarded-proto"] = "https";
  req.headers.authorization = "Bearer hint_ds_" + "1".repeat(64);
  if (origin !== undefined) req.headers.origin = origin;
  const data = body && Buffer.from(JSON.stringify(body));
  if (data) {
    req.headers["content-type"] = "application/json";
    req.headers["content-length"] = String(data.length);
  }
  const res = new ServerResponse(req);
  const response = new Promise<string>(resolve => {
    res.end = (chunk?: unknown) => { resolve(chunk ? String(chunk) : ""); return res; };
    app(req, res);
  });
  if (data) req.push(data);
  req.complete = true;
  req.push(null);
  return { res, text: await response };
}

it("accepts 100 KiB of JSON and rejects one extra byte before authentication", async () => {
  const padding = "a".repeat(100 * 1024 - Buffer.byteLength('{"padding":""}'));
  expect((await request("nonexistent", { padding })).res.statusCode).toBe(404);
  expect(query).toHaveBeenCalledOnce();
  query.mockClear();
  const { res, text } = await request("tarot/reading", { padding: padding + "b" });
  expect(res.statusCode).toBe(413);
  expect(JSON.parse(text)).toMatchObject({ requestId: res.getHeader("x-request-id") });
  expect(query).not.toHaveBeenCalled();
});

it("allows boundary lengths and rejects blank or padded input", () => {
  expect(question.parse("x".repeat(1000))).toHaveLength(1000);
  expect(followUp.parse("x".repeat(2000))).toHaveLength(2000);
  expect(question.safeParse("  ").success).toBe(false);
  expect(followUp.safeParse(" ".repeat(2000) + "x").success).toBe(false);
});

it.each([
  ["tarot/spread-recommendation", { question: "x".repeat(1001) }],
  ["tarot/reading", { question: "x".repeat(1001), spreadType: "single" }],
  ["hint/chat", { followUp: "x".repeat(2001), messages: [] }],
] as const)("rejects long input on %s before charging a provider", async (route, body) => {
  const { res, text } = await request(route, body);
  expect(res.statusCode).toBe(400);
  expect(text).toMatch(/1,000|2,000/);
  expect(takeBudget).toHaveBeenCalledOnce();
  expect(takeBudget.mock.calls[0][0][0].key).toBe("private:owner:fixture");
});

it.each(["https://second.test", "capacitor://localhost", "https://localhost"])("allows an exact origin %s", async origin => {
  const { res } = await request("healthz", undefined, origin);
  expect(res.statusCode).toBe(200);
  expect(res.getHeader("access-control-allow-origin")).toBe(origin);
  expect(res.getHeader("access-control-expose-headers")).toContain("X-Request-Id");
  expect((await request("hint/chat", undefined, origin, "10.0.0.1", true)).res.statusCode).toBe(204);
});

it.each(["https://first.test.invalid", "https://first.test:4433", "http://localhost:3000", "null", "*"])(
  "denies %s in production even before a preflight", async origin => {
    const { res } = await request("hint/chat", undefined, origin, "10.0.0.1", true);
    expect(res.statusCode).toBe(403);
    expect(res.hasHeader("access-control-allow-origin")).toBe(false);
    expect(res.getHeader("x-request-id")).toBeTruthy();
    expect(res.getHeader("x-content-type-options")).toBe("nosniff");
  },
);

it("protects native responses and trusts HTTPS only behind a configured proxy", async () => {
  const { res } = await request("healthz");
  expect(res.statusCode).toBe(200);
  expect(res.hasHeader("x-powered-by")).toBe(false);
  expect(res.getHeader("strict-transport-security")).toContain("max-age=");
  expect(res.getHeader("content-security-policy")).toContain("frame-ancestors 'none'");
  expect(res.getHeader("permissions-policy")).toContain("geolocation=()");
  expect(res.getHeader("x-frame-options")).toBe("DENY");
  expect(res.getHeader("referrer-policy")).toBe("no-referrer");
  expect(res.getHeader("cache-control")).toContain("no-store");
  const direct = await request("healthz", undefined, undefined, "192.0.2.55");
  expect(direct.res.hasHeader("strict-transport-security")).toBe(false);
});
