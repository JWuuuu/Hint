import express from "express";
import type { Server } from "node:http";
import { afterAll, afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest";

const fixture = vi.hoisted(() => ({ query: vi.fn(), expected: vi.fn(), warn: vi.fn(), info: vi.fn() }));
vi.mock("../lib/logger", () => ({ logger: { warn: fixture.warn, info: fixture.info } }));
vi.mock("@workspace/db", () => ({ pool: { query: fixture.query } }));
vi.mock("../lib/schemaReadiness", () => ({ expectedMigrations: fixture.expected }));
import router from "./health";
import { requireDeviceSession } from "../lib/deviceSession";

const migration = { name: "001_fixture.sql", sha256: "a".repeat(64) };
let server: Server, origin: string;
beforeAll(async () => {
  const app = express();
  app.use("/api", router);
  app.get("/api/protected", requireDeviceSession, (_req, res) => res.json({ private: true }));
  server = app.listen(0, "127.0.0.1");
  await new Promise<void>(resolve => server.once("listening", resolve));
  origin = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
});
afterAll(async () => {
  server.closeAllConnections();
  await new Promise<void>(resolve => server.close(() => resolve()));
});
beforeEach(() => {
  fixture.query.mockReset().mockResolvedValue({ rows: [migration] });
  fixture.expected.mockReset().mockReturnValue([migration]);
  vi.stubEnv("HINT_DRAINING", "0");
});
afterEach(() => vi.unstubAllEnvs());

it("preserves public health JSON and reports unbuilt source honestly", async () => {
  const response = await fetch(origin + "/api/healthz");
  expect(response.status).toBe(200);
  expect(await response.text()).toBe('{"status":"ok"}');
  expect(response.headers.get("x-hint-build")).toBe("unknown");
  expect(response.headers.get("x-hint-schema")).toBe("unknown");
  expect(response.headers.get("cache-control")).toBe("no-store");
  expect(fixture.query).not.toHaveBeenCalled();
});

it.each([
  ["matching ledger", [migration], 200, "ready"],
  ["missing migration", [], 503, "unavailable"],
  ["wrong migration digest", [{ ...migration, sha256: "b".repeat(64) }], 503, "unavailable"],
] as const)("preserves readiness for %s", async (_name, rows, status, body) => {
  fixture.query.mockResolvedValue({ rows });
  const response = await fetch(origin + "/api/readyz");
  expect(response.status).toBe(status);
  expect(await response.json()).toEqual({ status: body });
  expect(response.headers.get("cache-control")).toBe("no-store");
  expect(fixture.query).toHaveBeenCalledExactlyOnceWith(
    { text: "SELECT name,sha256 FROM hint_schema_migrations", query_timeout: expect.any(Number) },
  );
  expect(fixture.query.mock.calls[0][0].query_timeout).toBeGreaterThan(0);
  expect(fixture.query.mock.calls[0][0].query_timeout).toBeLessThanOrEqual(2500);
});

it.each(["database", "expected metadata"])("preserves unavailable readiness on %s failure", async failure => {
  if (failure === "database") fixture.query.mockRejectedValue(new Error("synthetic private detail"));
  else fixture.expected.mockImplementation(() => { throw new Error("synthetic private path"); });
  const response = await fetch(origin + "/api/readyz");
  expect(response.status).toBe(503);
  expect(await response.json()).toEqual({ status: "unavailable" });
});

it("keeps health alive while draining and skips the readiness database call", async () => {
  vi.stubEnv("HINT_DRAINING", "1");
  const ready = await fetch(origin + "/api/readyz");
  expect(ready.status).toBe(503);
  expect(await ready.json()).toEqual({ status: "unavailable" });
  const health = await fetch(origin + "/api/healthz");
  expect(health.status).toBe(200);
  expect(await health.json()).toEqual({ status: "ok" });
  expect(fixture.query).not.toHaveBeenCalled();
});

it("does not bypass authentication for other routes", async () => {
  const response = await fetch(origin + "/api/protected");
  expect(response.status).toBe(401);
  expect(await response.json()).toMatchObject({ code: "DEVICE_SESSION_REQUIRED" });
  expect(response.headers.has("x-hint-build")).toBe(false);
  expect(fixture.query).not.toHaveBeenCalled();
});

it("refuses to report ready when the build contains no migration list", async () => {
  fixture.expected.mockReturnValue([]);
  const response = await fetch(origin + "/api/readyz");
  expect(response.status).toBe(503);
  expect(await response.json()).toEqual({ status: "unavailable" });
  expect(fixture.query).not.toHaveBeenCalled();
});

it("shares a stalled readiness probe, fails promptly and rechecks after recovery", async () => {
  let rejectQuery!: (error: Error) => void;
  fixture.query.mockReturnValueOnce(new Promise((_resolve, reject) => { rejectQuery = reject; }));
  fixture.warn.mockClear();
  fixture.info.mockClear();
  const probes = [fetch(origin + "/api/readyz"), fetch(origin + "/api/readyz")];
  const health = await fetch(origin + "/api/healthz");
  expect(health.status).toBe(200);
  for (const response of await Promise.all(probes)) {
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ status: "unavailable" });
  }
  expect(fixture.query).toHaveBeenCalledTimes(1);
  expect(fixture.warn).toHaveBeenCalledTimes(1);
  expect(fixture.warn.mock.calls[0][0]).toMatchObject({ reason: "timeout", build: "unknown", schema: "unknown" });
  rejectQuery(new Error("late private database message"));
  await new Promise(resolve => setImmediate(resolve));
  expect((await fetch(origin + "/api/readyz")).status).toBe(200);
  expect(fixture.query).toHaveBeenCalledTimes(2);
  expect(fixture.info).toHaveBeenCalledTimes(1);
  expect(JSON.stringify(fixture.warn.mock.calls)).not.toContain("private");
}, 6000);

it("does not report ready if shutdown begins during the ledger query", async () => {
  fixture.query.mockImplementationOnce(async () => {
    vi.stubEnv("HINT_DRAINING", "1");
    return { rows: [migration] };
  });
  expect((await fetch(origin + "/api/readyz")).status).toBe(503);
});

it.each([
  ["matching", [migration], 200],
  ["newer", [migration, { name: "002_fixture.sql", sha256: "b".repeat(64) }], 200],
  ["missing", [], 503],
  ["changed", [{ ...migration, sha256: "b".repeat(64) }], 503],
] as const)("reports the build and actual count for a %s ledger without exposing migration details", async (_name, rows, status) => {
  fixture.query.mockResolvedValue({ rows });
  const response = await fetch(origin + "/api/health");
  expect(response.status).toBe(status);
  expect(response.headers.get("cache-control")).toBe("no-store");
  expect(response.headers.get("retry-after")).toBe(status === 503 ? "2" : null);
  expect(await response.json()).toEqual({
    status: status === 200 ? "ready" : "unavailable",
    version: "unknown", migrationCount: rows.length, expectedMigrationCount: 1,
  });
  expect(fixture.query).toHaveBeenCalledOnce();
});

it("distinguishes a failed ledger read from zero applied migrations", async () => {
  fixture.query.mockRejectedValue(new Error("private database information"));
  const response = await fetch(origin + "/api/health");
  expect(response.status).toBe(503);
  expect(await response.json()).toEqual({
    status: "unavailable", version: "unknown", migrationCount: null, expectedMigrationCount: null,
  });
  expect(fixture.query).toHaveBeenCalledOnce();
});

it("retries a lost read once under the same query deadline", async () => {
  fixture.query.mockRejectedValueOnce(Object.assign(new Error("reset"), { code: "ECONNRESET" }));
  const response = await fetch(origin + "/api/readyz");
  expect(response.status).toBe(200);
  expect(response.headers.has("retry-after")).toBe(false);
  expect(await response.json()).toEqual({ status: "ready" });
  expect(fixture.query).toHaveBeenCalledTimes(2);
  expect(fixture.query.mock.calls[1][0].query_timeout).toBeLessThan(fixture.query.mock.calls[0][0].query_timeout);
});

it("shares a single ledger read between the health report and the phone's wake probe", async () => {
  let finish!: () => void;
  fixture.query.mockImplementation(() => new Promise(resolve => {
    finish = () => resolve({ rows: [migration] });
  }));
  const responses = Promise.all([fetch(origin + "/api/health"), fetch(origin + "/api/readyz")]);
  await vi.waitFor(() => expect(fixture.query).toHaveBeenCalledOnce());
  finish();
  const [health, wake] = await responses;
  expect(await health.json()).toMatchObject({ status: "ready", migrationCount: 1 });
  expect(await wake.json()).toEqual({ status: "ready" });
  expect(fixture.query).toHaveBeenCalledOnce();
});
