// @vitest-environment jsdom
import { stubCurrentApi } from "../test/currentApi";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const first = "1111-2222-3333-4444-5555-6666-7777-8888";
const next = "aaaa-bbbb-cccc-dddd-eeee-ffff-aaaa-bbbb";
const session = { token: "hint_ds_" + "a".repeat(64), ownerId: "restored-server-owner", expiresAt: "2099-01-01" };
const request = vi.fn();
beforeEach(() => {
  vi.resetModules();
  localStorage.clear(); sessionStorage.clear();
  localStorage.setItem("hint_anon_id", "original");
  localStorage.setItem("hint_journal_draft_v1:original", "retain");
  localStorage.setItem("hint_pending_profile_v1:original", "existing");
  vi.stubEnv("VITE_API_BASE_URL", "");
  vi.stubGlobal("navigator", { locks: { request: (_: string, _opts: unknown, fn: () => unknown) => fn() } });
  stubCurrentApi(request.mockReset());
});
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

it("creates a random code, stores no code locally and requires a confirmed response", async () => {
  const { saveRecoveryCode, newRecoveryCode, normalizeRecoveryCode } = await import("./deviceRecovery");
  const code = newRecoveryCode();
  expect(code).toMatch(/^([A-F0-9]{4}-){7}[A-F0-9]{4}$/);
  expect(code).not.toBe(newRecoveryCode());
  localStorage.setItem("hint_device_session_v1::original", JSON.stringify(session));
  request.mockResolvedValueOnce(new Response("Starting")).mockResolvedValueOnce(new Response(null, { status: 204 }));
  await expect(saveRecoveryCode(code)).rejects.toThrow();
  await saveRecoveryCode(code);
  expect(request.mock.calls[1]![0]).toBe("/api/device-session/recovery");
  expect(JSON.parse(request.mock.calls[1]![1].body)).toEqual({ recoveryCode: normalizeRecoveryCode(code) });
  expect(JSON.stringify(localStorage)).not.toContain(normalizeRecoveryCode(code));
});

it("isolates restored credentials and local drafts, including after a restart", async () => {
  const { recoverReader } = await import("./deviceRecovery");
  localStorage.setItem("hint_service_consent_v1", "old-choice");
  request.mockResolvedValueOnce(Response.json(session));
  await recoverReader(first, next);
  const owner = localStorage.getItem("hint_anon_id")!;
  expect(owner).not.toBe("original");
  expect(localStorage.getItem("hint_service_consent_v1")).toBeNull();
  expect(localStorage.getItem("hint_journal_draft_v1:original")).toBe("retain");
  expect(localStorage.getItem("hint_pending_profile_v1:" + owner)).toBeNull();
  expect(localStorage.getItem("hint_onboarding_complete_v3")).toBe("1");
  expect(request.mock.calls[0]![0]).toBe("/api/device-recovery");
  expect(request.mock.calls[0]![1].credentials).toBe("omit");
  const { budgetInstallationId } = await import("./deviceSession");
  expect(JSON.parse(request.mock.calls[0]![1].body).installationId).toBe(budgetInstallationId());
  vi.resetModules();
  expect(await (await import("./deviceSession")).getDeviceSessionToken("restore")).toBe(session.token);
  expect(request).toHaveBeenCalledTimes(1);
  const { configureApiClient } = await import("./api");
  const { getProfile } = await import("@workspace/api-client-react");
  const { startIdentityCoordination, switchLocalProfile } = await import("./identity");
  configureApiClient();
  try {
    request.mockResolvedValueOnce(Response.json({ name: "Returning reader" }));
    expect(await getProfile()).toMatchObject({ name: "Returning reader" });
    expect(new Headers(request.mock.calls[1]![1].headers).get("Authorization")).toBe("Bearer " + session.token);
  } finally {
    startIdentityCoordination()();
  }
  await switchLocalProfile("original");
  expect(localStorage.getItem("hint_anon_id")).toBe("original");
});

it("leaves the current reader in place when the invitation is full", async () => {
  const { recoverReader } = await import("./deviceRecovery");
  request.mockResolvedValueOnce(Response.json({ code: "INVITE_EXHAUSTED" }, { status: 409 }));
  await expect(recoverReader(first, next)).rejects.toThrow("full");
  expect(localStorage.getItem("hint_anon_id")).toBe("original");
  expect(request).toHaveBeenCalledOnce();
});

it.each([403, 409, 429, 503, 200])("keeps the original reader after an unconfirmed response (%i)", async status => {
  const { recoverReader } = await import("./deviceRecovery");
  request.mockResolvedValueOnce(new Response("Unavailable", { status }));
  await expect(recoverReader(first, next)).rejects.toThrow();
  expect(localStorage.getItem("hint_anon_id")).toBe("original");
  expect(request).toHaveBeenCalledOnce();
});

it("rejects malformed or repeated codes before sending anything", async () => {
  const { recoverReader } = await import("./deviceRecovery");
  for (const value of ["", "tester-1234", next.toUpperCase()]) await expect(recoverReader(value, next)).rejects.toThrow("invalid");
  expect(request).not.toHaveBeenCalled();
});

it("never resubmits after a lost reply or local storage failure", async () => {
  const { recoverReader } = await import("./deviceRecovery");
  request.mockRejectedValueOnce(new TypeError("Connection lost")).mockResolvedValueOnce(Response.json(session));
  await expect(recoverReader(first, next)).rejects.toThrow("uncertain");
  expect(request).toHaveBeenCalledOnce();
  const write = Storage.prototype.setItem;
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(function(this: Storage, key, value) {
    if (key.startsWith("hint_device_session") && value.includes(session.token)) throw new Error("Storage full");
    write.call(this, key, value);
  });
  await expect(recoverReader(next, first)).rejects.toThrow("uncertain");
  expect(request).toHaveBeenCalledTimes(2);
  expect(localStorage.getItem("hint_anon_id")).toBe("original");
});

it("does not send either code when the reader leaves while the server starts", async () => {
  vi.stubEnv("VITE_API_BASE_URL", "https://recovery.hint.test");
  const { recoverReader } = await import("./deviceRecovery");
  const waiting = new AbortController();
  request.mockImplementationOnce(async () => {
    waiting.abort();
    return Response.json({ status: "ready" });
  });
  await expect(recoverReader(first, next, waiting.signal)).rejects.toThrow("unavailable");
  expect(request).toHaveBeenCalledOnce();
  expect(request.mock.calls[0]![0]).toBe("https://recovery.hint.test/api/readyz");
  expect(request.mock.calls[0]![1].body).toBeUndefined();
});

it("only trusts an authenticated recovery status with an explicit boolean", async () => {
  const { checkRecoveryCode } = await import("./deviceRecovery");
  localStorage.setItem("hint_device_session_v1::original", JSON.stringify(session));
  const signal = new AbortController().signal;
  request.mockResolvedValueOnce(Response.json({ active: "false" }))
    .mockResolvedValueOnce(new Response("<html>Starting...</html>"))
    .mockResolvedValueOnce(Response.json({ active: false }))
    .mockResolvedValueOnce(Response.json({ active: true }));
  await expect(checkRecoveryCode(signal)).rejects.toThrow();
  await expect(checkRecoveryCode(signal)).rejects.toThrow();
  expect(await checkRecoveryCode(signal)).toBe(false);
  expect(await checkRecoveryCode(signal)).toBe(true);
  expect(request.mock.calls[0]![0]).toBe("/api/device-session/recovery");
  expect(new Headers(request.mock.calls[0]![1].headers).get("Authorization")).toBe("Bearer " + session.token);
});

it("ends a stalled startup as soon as the reader cancels", async () => {
  vi.stubEnv("VITE_API_BASE_URL", "https://recovery.hint.test");
  const { recoverReader } = await import("./deviceRecovery");
  const waiting = new AbortController();
  request.mockImplementationOnce(() => new Promise(() => {}));
  const failure = vi.fn();
  void recoverReader(first, next, waiting.signal).catch(failure);
  waiting.abort();
  await new Promise(resolve => setTimeout(resolve, 0));
  expect(failure).toHaveBeenCalledWith(expect.objectContaining({ reason: "unavailable" }));
  expect(request).toHaveBeenCalledOnce();
});

it("keeps both codes when a transfer response stalls and never replays the transfer", async () => {
  vi.useFakeTimers();
  try {
    const { recoverReader } = await import("./deviceRecovery");
    const response = Response.json(session);
    vi.spyOn(response, "json").mockImplementation(() => new Promise(() => {}));
    request.mockResolvedValueOnce(response);
    const failure = vi.fn();
    void recoverReader(first, next).catch(failure);
    await vi.advanceTimersByTimeAsync(15_001);
    expect(failure).toHaveBeenCalledWith(expect.objectContaining({ reason: "uncertain" }));
    expect(localStorage.getItem("hint_anon_id")).toBe("original");
    expect(request).toHaveBeenCalledOnce();
  } finally { vi.useRealTimers(); }
});

it.each(["blocked", "ignored", "no lock"])("keeps the old phone connected when destination storage is %s", async mode => {
  const { recoverReader } = await import("./deviceRecovery");
  if (mode === "no lock") vi.stubGlobal("navigator", {});
  const write = Storage.prototype.setItem;
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(function(this: Storage, key, value) {
    if (key.startsWith("hint_device_session")) {
      if (mode === "blocked") throw new Error("Storage full");
      if (mode === "ignored") return;
    }
    write.call(this, key, value);
  });
  request.mockResolvedValueOnce(Response.json(session));
  await expect(recoverReader(first, next)).rejects.toThrow("storage");
  expect(request).not.toHaveBeenCalled();
  expect(localStorage.getItem("hint_anon_id")).toBe("original");
});

it.each(["lost reply", "failed save", "ignored profile switch"])("remembers an interrupted transfer after a %s without keeping codes or repeating it", async mode => {
  const recovery = await import("./deviceRecovery");
  const write = Storage.prototype.setItem;
  const storage = vi.spyOn(Storage.prototype, "setItem").mockImplementation(function(this: Storage, key, value) {
    if (mode === "failed save" && value.includes(session.token)) throw Error("full");
    if (mode === "ignored profile switch" && key === "hint_anon_id") return;
    write.call(this, key, value);
  });
  if (mode === "lost reply") request.mockRejectedValueOnce(new TypeError("Lost reply"));
  else request.mockResolvedValueOnce(Response.json(session));
  await expect(recovery.recoverReader(first, next)).rejects.toThrow("uncertain");
  storage.mockRestore();
  vi.resetModules();
  const identity = await import("./identity");
  expect(await identity.initializeLocalIdentity()).toBe("original");
  const restarted = await import("./deviceRecovery");
  expect(restarted.hasInterruptedTransfer()).toBe(true);
  for (const code of [first, next]) {
    expect(JSON.stringify(localStorage).toLowerCase().replaceAll("-", "")).not.toContain(recovery.normalizeRecoveryCode(code));
  }
  expect(request).toHaveBeenCalledOnce();
  request.mockResolvedValueOnce(new Response(null, { status: 403 }));
  await expect(restarted.recoverReader(first, "c".repeat(32))).rejects.toThrow("invalid");
  expect(restarted.hasInterruptedTransfer()).toBe(true);
  request.mockResolvedValueOnce(Response.json(session));
  await restarted.recoverReader(next, "d".repeat(32));
  expect(request).toHaveBeenCalledTimes(3);
  expect(await (await import("./deviceSession")).getDeviceSessionToken("restore")).toBe(session.token);
  await identity.switchLocalProfile("original");
  expect(restarted.hasInterruptedTransfer()).toBe(false);
  expect(localStorage.getItem("hint_journal_draft_v1:original")).toBe("retain");
});

it("leaves recovery unspent if the quota key cannot be saved", async () => {
  const { recoverReader, hasInterruptedTransfer } = await import("./deviceRecovery");
  const write = Storage.prototype.setItem;
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(function(this: Storage, key, value) {
    if (key.startsWith("hint_device_budget_v1:")) throw new Error("Storage full");
    write.call(this, key, value);
  });
  await expect(recoverReader(first, next)).rejects.toThrow("storage");
  expect(request).not.toHaveBeenCalled();
  expect(hasInterruptedTransfer()).toBe(false);
});

it.each(["legacy", "current"])("uses the actual recovery endpoints on a %s server", async version => {
  const { recoverReader, hasInterruptedTransfer, saveRecoveryCode, checkRecoveryCode } = await import("./deviceRecovery");
  localStorage.setItem("hint_device_session_v1::original", JSON.stringify(session));
  vi.stubGlobal("fetch", request);
  request.mockImplementation(async (url: string, init: RequestInit) => {
    if (version === "legacy") {
      return url === "/api/device-recovery"
        ? Response.json({ code: "DEVICE_SESSION_REQUIRED" }, { status: 401 })
        : Response.json({ code: "ROUTE_NOT_FOUND" }, { status: 404 });
    }
    if (url === "/api/device-recovery") return Response.json(session);
    return init.method === "POST" ? new Response(null, { status: 204 }) : Response.json({ active: true });
  });
  const signal = new AbortController().signal;
  if (version === "legacy") {
    await expect(checkRecoveryCode(signal)).rejects.toThrow("unavailable");
    await expect(saveRecoveryCode(first)).rejects.toThrow("unavailable");
    await expect(recoverReader(first, next)).rejects.toThrow("unavailable");
    expect(localStorage.getItem("hint_anon_id")).toBe("original");
    expect(localStorage.getItem("hint_journal_draft_v1:original")).toBe("retain");
  } else {
    expect(await checkRecoveryCode(signal)).toBe(true);
    await saveRecoveryCode(first);
    await recoverReader(first, next);
    expect(localStorage.getItem("hint_anon_id")).not.toBe("original");
  }
  expect(request.mock.calls.map(([url, init]) => [url, init.method ?? "GET"])).toEqual([
    ["/api/device-session/recovery", "GET"],
    ["/api/device-session/recovery", "POST"],
    ["/api/device-recovery", "POST"],
  ]);
  expect(hasInterruptedTransfer()).toBe(false);
});

it.each([
  [404, "ROUTE_NOT_FOUND", "unavailable", false],
  [401, "UNEXPECTED", "uncertain", true],
] as const)("keeps transfer status accurate on %i %s", async (status, code, reason, pending) => {
  const { recoverReader, hasInterruptedTransfer } = await import("./deviceRecovery");
  request.mockResolvedValueOnce(Response.json({ code }, { status }));
  await expect(recoverReader(first, next)).rejects.toThrow(reason);
  expect(hasInterruptedTransfer()).toBe(pending);
  expect(localStorage.getItem("hint_anon_id")).toBe("original");
  expect(request).toHaveBeenCalledOnce();
});
