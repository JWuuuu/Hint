import { IncomingMessage, ServerResponse } from "node:http";
import { Socket } from "node:net";
import express, { type ErrorRequestHandler } from "express";
import { afterEach, expect, it, vi } from "vitest";
import { BudgetExceeded, takeBudget } from "../lib/durableBudget";
import router from "./deviceSessions";

vi.mock("@workspace/db", () => ({ pool: {} }));
vi.mock("../lib/durableBudget", async original => ({
  ...await original<typeof import("../lib/durableBudget")>(), takeBudget: vi.fn(),
}));
afterEach(() => { vi.unstubAllEnvs(); vi.clearAllMocks(); });

// Stop at admission. No code, invitation or session should be checked on a refusal.
async function rules(path: string, ip: string, body: object) {
  vi.stubEnv("HINT_DEVICE_ENROLLMENT_CLOSED", undefined);
  const app = express();
  app.use((req, _res, next) => { req.body = body; next(); });
  app.use(router);
  const req = new IncomingMessage(new Socket());
  Object.defineProperty(req.socket, "remoteAddress", { value: ip });
  req.url = path;
  req.method = "POST";
  const denied = new BudgetExceeded(60);
  vi.mocked(takeBudget).mockRejectedValueOnce(denied);
  const result = await new Promise(resolve => {
    const capture: ErrorRequestHandler = (error, _req, _res, _next) => resolve(error);
    app.use(capture);
    app(req, new ServerResponse(req));
  });
  expect(result).toBe(denied);
  return vi.mocked(takeBudget).mock.lastCall![0];
}

const first = "198.51.100.1";
const second = "198.51.100.2";
const id = crypto.randomUUID();
const invite = { inviteCode: "ABCD-EFGH" };
const recovery = { recoveryCode: "a".repeat(32), replacementCode: "b".repeat(32) };

it.each([
  ["/device-sessions", "enrollment", invite, "HINT_ENROLLMENT_GLOBAL_DAY", 86_400_000],
  ["/device-recovery", "recovery", recovery, "HINT_RECOVERY_GLOBAL_HOUR", 3_600_000],
] as const)("separates installations on one network and follows a phone across networks at %s", async (path, action, body, ceiling, windowMs) => {
  const prefix = "HINT_" + action.toUpperCase();
  vi.stubEnv(prefix + "_PER_DEVICE_HOUR", "3");
  vi.stubEnv(prefix + "_PER_IP_HOUR", "12");
  vi.stubEnv(ceiling, "71");
  const original = await rules(path, first, { ...body, installationId: id });
  expect(original).toEqual([
    { key: expect.stringMatching(new RegExp("^" + action + ":ip:[a-f0-9]{64}$")), limit: 12, windowMs: 3_600_000 },
    { key: expect.stringMatching(new RegExp("^" + action + ":device:[a-f0-9]{64}$")), limit: 3, windowMs: 3_600_000 },
    { key: action + ":global", limit: 71, windowMs },
  ]);
  const other = await rules(path, first, { ...body, installationId: crypto.randomUUID() });
  expect(other[0]).toEqual(original[0]);
  expect(other[1]).not.toEqual(original[1]);
  const moved = await rules(path, second, { installationId: id.toUpperCase(), ownerId: crypto.randomUUID() });
  expect(moved[0]).not.toEqual(original[0]);
  expect(moved.slice(1)).toEqual(original.slice(1));
  for (const value of [id, first, invite.inviteCode, recovery.recoveryCode, recovery.replacementCode]) {
    expect(JSON.stringify(original)).not.toContain(value);
  }
});

it("keeps legacy code attempts together without storing codes or trusting profile fields", async () => {
  const enroll = await rules("/device-sessions", first, invite);
  expect(await rules("/device-sessions", first, { inviteCode: "abcd efgh", installationId: {}, anonId: id })).toEqual(enroll);
  const restore = await rules("/device-recovery", first, recovery);
  expect(await rules("/device-recovery", first, { ...recovery, replacementCode: "c".repeat(32), installationId: "bad" })).toEqual(restore);
  expect(JSON.stringify(enroll)).not.toContain("ABCDEFGH");
  expect(JSON.stringify(restore)).not.toContain(recovery.recoveryCode);
  const invalid = await rules("/device-recovery", first, {});
  expect(await rules("/device-recovery", first, { installationId: ["x"], recoveryCode: "bad" })).toEqual(invalid);
  expect((await rules("/device-recovery", second, {}))[1]).not.toEqual(invalid[1]);
});
