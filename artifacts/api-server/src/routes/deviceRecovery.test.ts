import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";
import type { Server } from "node:http";
import express from "express";
import router from "./deviceSessions";
import { tokenHash } from "../lib/deviceSession";
import { recoveryHash } from "../lib/deviceRecovery";

const db = vi.hoisted(() => {
  const query = vi.fn(), release = vi.fn();
  return { query, release, budget: vi.fn(), connect: async () => ({ query, release }) };
});
vi.mock("@workspace/db", () => ({ pool: db }));
vi.mock("../lib/durableBudget", () => ({ takeBudget: db.budget, trustedIpKey: () => "fixture", positiveLimit: () => 10 }));
let server: Server, origin: string;
const token = "hint_ds_" + "f".repeat(64);
const expires = new Date("2099-01-01");
const first = "a".repeat(32), next = "b".repeat(32);
beforeAll(async () => {
  const app = express();
  app.use(express.json()); app.use(router);
  server = app.listen(0, "127.0.0.1");
  await new Promise<void>(resolve => server.once("listening", resolve));
  origin = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
});
afterAll(async () => { await new Promise<void>(resolve => server.close(() => resolve())); });
beforeEach(() => { db.release.mockClear(); db.query.mockReset().mockResolvedValue({ rows: [] }); db.budget.mockReset(); });
function post(path: string, body: object, credential?: string) {
  return fetch(origin + path, { method: "POST", headers: { "Content-Type": "application/json",
    ...(credential ? { Authorization: "Bearer " + credential } : {}) }, body: JSON.stringify(body) });
}
it("requires the original session and stores only a digest", async () => {
  const path = "/device-session/recovery";
  expect((await post(path, { recoveryCode: first })).status).toBe(401);
  db.query.mockResolvedValueOnce({ rows: [{ id: "session", owner_id: "owner", expires_at: expires }] }).mockResolvedValueOnce({ rowCount: 1 });
  expect((await post(path, { recoveryCode: first }, token)).status).toBe(204);
  expect(db.query.mock.calls[1]![1]).toEqual([recoveryHash(first), "session", tokenHash(token)]);
  expect(recoveryHash(first)).not.toBe(first);
});
it("rejects missing or unchanged replacement codes before changing the session", async () => {
  for (const replacementCode of [null, first, "short"]) {
    expect((await post("/device-recovery", { recoveryCode: first, replacementCode })).status).toBe(400);
  }
  expect(db.query).not.toHaveBeenCalled();
  expect(db.budget).toHaveBeenCalledTimes(3);
});
function mockTransfer(active: number) {
  db.query.mockResolvedValueOnce({}) // BEGIN
    .mockResolvedValueOnce({ rows: [{ id: "session", invite_id: "invite" }] })
    .mockResolvedValueOnce({ rows: [{ id: "invite", max_devices: 1 }] })
    .mockResolvedValueOnce({ rows: [{ active }] });
}

it("preserves the recovery code if another device has taken the expired slot", async () => {
  mockTransfer(1);
  const response = await post("/device-recovery", { recoveryCode: first, replacementCode: next });
  expect(response.status).toBe(409);
  expect(await response.json()).toEqual({ code: "INVITE_EXHAUSTED" });
  expect(db.query.mock.calls[2]![0]).toMatch(/tester_invites.*FOR UPDATE/s);
  expect(db.query.mock.calls[3]![1]).toEqual(["invite", "session"]);
  expect(db.query.mock.calls.some(([sql]) => sql.includes("UPDATE device_sessions"))).toBe(false);
  expect(db.query).toHaveBeenLastCalledWith("ROLLBACK");
  expect(db.release).toHaveBeenCalledOnce();
});

it("refuses a revoked invitation without changing the recovery code", async () => {
  db.query.mockResolvedValueOnce({})
    .mockResolvedValueOnce({ rows: [{ id: "session", invite_id: "revoked" }] })
    .mockResolvedValueOnce({ rows: [] });
  const response = await post("/device-recovery", { recoveryCode: first, replacementCode: next });
  expect(response.status).toBe(403);
  expect(await response.json()).toEqual({ code: "RECOVERY_UNAVAILABLE" });
  expect(db.query).toHaveBeenLastCalledWith("ROLLBACK");
  expect(db.release).toHaveBeenCalledOnce();
});

it("returns a fresh credential for the same owner and no code in the response", async () => {
  mockTransfer(0);
  db.query.mockResolvedValueOnce({ rows: [{ owner_id: "same", expires_at: expires }] });
  const recover = () => post("/device-recovery", { recoveryCode: first, replacementCode: next });
  const response = await recover();
  expect(response.status).toBe(200);
  expect(response.headers.get("cache-control")).toContain("no-store");
  const session = await response.json() as { token: string };
  expect(session).toEqual({ token: expect.stringMatching(/^hint_ds_[a-f0-9]{64}$/), ownerId: "same", expiresAt: expires.toISOString() });
  expect(db.query.mock.calls[4]![1]).toEqual([tokenHash(session.token), recoveryHash(next), recoveryHash(first), "session"]);
  expect(db.query).toHaveBeenLastCalledWith("COMMIT");
  db.query.mockResolvedValueOnce({}).mockResolvedValueOnce({ rows: [] });
  expect((await recover()).status).toBe(403);
});

it.each([[0, 401], [1, 204]])("disconnects only the requesting phone when %i rows match", async (rowCount, status) => {
  db.query.mockResolvedValueOnce({ rows: [{ id: "session", owner_id: "owner", expires_at: expires }] })
    .mockResolvedValueOnce({ rowCount });
  const response = await fetch(origin + "/device-session", {
    method: "DELETE", headers: { Authorization: "Bearer " + token },
  });
  expect(response.status).toBe(status);
  expect(db.query.mock.calls[1]![1]).toEqual(["session", tokenHash(token)]);
});

it.each([true, false])("reports only whether recovery is active (%s) to the current credential", async active => {
  const url = origin + "/device-session/recovery";
  expect((await fetch(url)).status).toBe(401);
  db.query.mockResolvedValueOnce({ rows: [{ id: "session", owner_id: "owner", expires_at: expires }] })
    .mockResolvedValueOnce({ rows: [{ active, recovery_hash: "never-return-this" }] });
  const response = await fetch(url, { headers: { Authorization: "Bearer " + token } });
  expect(response.status).toBe(200);
  expect(response.headers.get("cache-control")).toContain("no-store");
  expect(await response.json()).toEqual({ active });
  expect(db.query.mock.calls[1]![1]).toEqual(["session", tokenHash(token)]);
});

it("rejects a status request if the session moved during the check", async () => {
  db.query.mockResolvedValueOnce({ rows: [{ id: "session", owner_id: "owner", expires_at: expires }] })
    .mockResolvedValueOnce({ rows: [] });
  const response = await fetch(origin + "/device-session/recovery", { headers: { Authorization: "Bearer " + token } });
  expect(response.status).toBe(401);
});
