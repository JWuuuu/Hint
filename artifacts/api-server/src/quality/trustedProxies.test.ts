import { IncomingMessage, ServerResponse } from "node:http";
import { Socket } from "node:net";
import { afterEach, expect, it, vi } from "vitest";
import type { Express } from "express";
import type { BudgetRule } from "../lib/durableBudget";

const budget = vi.hoisted(() => vi.fn<(rules: BudgetRule[]) => Promise<never>>());
vi.mock("@workspace/db", () => ({ pool: {} }));
vi.mock("../lib/durableBudget", async original => ({
  ...await original<typeof import("../lib/durableBudget")>(),
  takeBudget: budget,
}));

async function start(trust?: string) {
  vi.resetModules();
  vi.stubEnv("HINT_TRUSTED_PROXIES", trust);
  vi.stubEnv("HINT_DEVICE_ENROLLMENT_CLOSED", undefined);
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("LOG_LEVEL", "silent");
  const { BudgetExceeded } = await import("../lib/durableBudget");
  budget.mockRejectedValue(new BudgetExceeded(10));
  return (await import("../app")).default;
}

afterEach(() => { vi.unstubAllEnvs(); budget.mockReset(); });

// Exercise Express and the real route up to the budget transaction, without a port.
async function bucket(app: Express, path: string, forwarded: string, remoteAddress = "10.0.0.4") {
  const req = new IncomingMessage(new Socket());
  Object.defineProperty(req.socket, "remoteAddress", { value: remoteAddress });
  req.method = path.includes("/invite/") ? "GET" : "POST";
  req.url = "/api/" + path;
  req.headers["x-forwarded-for"] = forwarded;
  const res = new ServerResponse(req);
  await new Promise<void>(resolve => {
    res.end = () => { resolve(); return res; };
    app(req, res);
  });
  expect(res.statusCode).toBe(429);
  return budget.mock.lastCall![0][0].key;
}

it.each([
  ["device-sessions", "enrollment:ip:"],
  ["device-recovery", "recovery:ip:"],
  ["compatibility/invite/fixture", "invite-read:"],
])("separates forwarded clients at %s and ignores a forged prefix", async (path, prefix) => {
  const app = await start("1");
  const first = await bucket(app, path, "198.51.100.1");
  expect(first).toMatch(new RegExp("^" + prefix + "[a-f0-9]{64}$"));
  expect(await bucket(app, path, "198.51.100.2")).not.toBe(first);
  expect(await bucket(app, path, "203.0.113.9, 198.51.100.1")).toBe(first);
});

it.each([undefined, "0", "192.0.2.0/24, 203.0.113.5"])("ignores spoofed addresses from an untrusted peer with trust %s", async trust => {
  const app = await start(trust);
  const first = await bucket(app, "device-sessions", "198.51.100.1");
  expect(await bucket(app, "device-sessions", "198.51.100.2")).toBe(first);
  expect(await bucket(app, "device-sessions", "198.51.100.1", "10.0.0.5")).not.toBe(first);
});

it.each([" 2 ", "10.0.0.0/8, 192.0.2.4"])("resolves a trusted two-proxy chain with %s", async trust => {
  const app = await start(trust);
  const first = await bucket(app, "device-recovery", "198.51.100.1, 192.0.2.4");
  expect(await bucket(app, "device-recovery", "198.51.100.2, 192.0.2.4")).not.toBe(first);
  expect(await bucket(app, "device-recovery", "203.0.113.9, 198.51.100.1, 192.0.2.4")).toBe(first);
});

it.each(["-1", "1.5", "1, 10.0.0.4", "true", "9007199254740992"])("rejects an ambiguous trust setting %s at startup", async trust => {
  await expect(start(trust)).rejects.toThrow("HINT_TRUSTED_PROXIES");
});
