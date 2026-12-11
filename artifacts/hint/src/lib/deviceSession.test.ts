// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
beforeEach(() => {
  localStorage.clear(); sessionStorage.clear(); vi.resetModules();
  localStorage.setItem("hint_anon_id", "fixture-owner");
  localStorage.setItem("hint_tester_invite_v1", "WXYZ-6789");
  let queue = Promise.resolve();
  vi.stubGlobal("navigator", { locks: { request: (_name: string, _options: unknown, work: () => unknown) => {
    const result = queue.then(work); queue = result.then(() => undefined, () => undefined); return result;
  } } });
});
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });
it("separate app realms share the same durable enrollment through Web Locks", async () => {
  const enroll = vi.fn(async () => new Response(JSON.stringify({ token: "x".repeat(64), ownerId: "remote-fixture", expiresAt: "2030-01-01" }), { headers: { "content-type": "application/json" } }));
  vi.stubGlobal("fetch", enroll);
  const first = await import("./deviceSession");
  vi.resetModules();
  const second = await import("./deviceSession");
  const tokens = await Promise.all([first.getDeviceSessionToken(), second.getDeviceSessionToken()]);
  expect(tokens).toEqual(["x".repeat(64), "x".repeat(64)]);
  expect(enroll).toHaveBeenCalledTimes(1);
  vi.resetModules();
  expect(await (await import("./deviceSession")).getDeviceSessionToken()).toBe(tokens[0]);
  expect(enroll).toHaveBeenCalledTimes(1);
});
it("does not use a cached manager after the stored local profile switches", async () => {
  vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ token: "x".repeat(64), ownerId: "remote-fixture", expiresAt: "2030-01-01" }))));
  const session = await import("./deviceSession");
  await session.getDeviceSessionToken();
  localStorage.setItem("hint_anon_id", "new-owner");
  await expect(session.getDeviceSessionToken()).rejects.toMatchObject({ name: "AbortError" });
});
it("reports unavailable browser coordination without enrolling or erasing a saved credential", async () => {
  vi.stubGlobal("navigator", {});
  const enroll = vi.fn(); vi.stubGlobal("fetch", enroll);
  const credentialKey = "hint_device_session_v1::fixture-owner";
  const value = JSON.stringify({ token: "x".repeat(64), ownerId: "remote-fixture", expiresAt: "2030-01-01" });
  localStorage.setItem(credentialKey, value);
  const session = await import("./deviceSession");
  await expect(session.getDeviceSessionToken()).rejects.toMatchObject({ reason: "storage" });
  expect(session.getDeviceSessionFailure()).toBe("storage");
  expect(enroll).not.toHaveBeenCalled();
  expect(localStorage.getItem(credentialKey)).toBe(value);
});

it("finishes durable enrollment before a queued profile switch can copy its namespace", async () => {
  let complete!: (response: Response) => void;
  const enroll = vi.fn(() => new Promise<Response>(resolve => { complete = resolve; }));
  vi.stubGlobal("fetch", enroll);
  const session = await import("./deviceSession");
  const identity = await import("./identity");
  const token = session.getDeviceSessionToken();
  // Install the rejection observer before a queued switch can invalidate it.
  const observed = token.then(value => ({ value }), error => ({ error }));
  await vi.waitFor(() => expect(enroll).toHaveBeenCalledOnce());
  let switched = false;
  const switching = identity.switchLocalProfile().then(owner => { switched = true; return owner; });
  await Promise.resolve(); expect(switched).toBe(false);
  complete(new Response(JSON.stringify({ token: "x".repeat(64), ownerId: "remote-fixture", expiresAt: "2030-01-01" })));
  const next = await switching; await observed;
  expect(next).not.toBe("fixture-owner");
  expect(JSON.parse(localStorage.getItem("hint_device_session_v1::fixture-owner")!)).toMatchObject({ ownerId: "remote-fixture", token: "x".repeat(64) });
  expect(localStorage.getItem(`hint_device_session_v1::${next}`)).toBeNull();
  expect(enroll).toHaveBeenCalledOnce();
});

it("sends a saved tester invite, reports invite failures and connects after a new code", async () => {
  const bodies: unknown[] = [];
  const responses = [
    new Response(JSON.stringify({ error: "needs invite", code: "INVITE_REQUIRED" }), { status: 403 }),
    new Response(JSON.stringify({ error: "full", code: "INVITE_EXHAUSTED" }), { status: 403 }),
    new Response(JSON.stringify({ token: "x".repeat(64), ownerId: "remote-fixture", expiresAt: "2030-01-01" }), { status: 201 }),
  ];
  vi.stubGlobal("fetch", vi.fn(async (_url: string, init: RequestInit) => { bodies.push(JSON.parse(String(init.body))); return responses.shift()!; }));
  const session = await import("./deviceSession");
  await expect(session.getDeviceSessionToken()).rejects.toMatchObject({ reason: "invite" });
  expect(session.getDeviceSessionFailure()).toBe("invite");
  session.saveTesterInvite("  ABCD-EFGH ");
  await expect(session.getDeviceSessionToken()).rejects.toMatchObject({ reason: "inviteFull" });
  session.saveTesterInvite("WXYZ-2345");
  expect(await session.getDeviceSessionToken()).toBe("x".repeat(64));
  expect(session.getDeviceSessionFailure()).toBeNull();
  expect(bodies).toEqual([{ inviteCode: "WXYZ-6789" }, { inviteCode: "ABCD-EFGH" }, { inviteCode: "WXYZ-2345" }]);
});

it("saves a tester link's invite and removes it from the address bar", async () => {
  window.history.replaceState(null, "", "/app/today?tester=ABCD-EFGH&lang=es#top");
  const session = await import("./deviceSession");
  session.captureTesterInviteFromUrl();
  expect(session.readTesterInvite()).toBe("ABCD-EFGH");
  expect(`${window.location.pathname}${window.location.search}${window.location.hash}`).toBe("/app/today?lang=es#top");
  window.history.replaceState(null, "", "/app");
  session.captureTesterInviteFromUrl();
  expect(session.readTesterInvite()).toBe("ABCD-EFGH");
});

it("does not ask the server again with a code it already refused", async () => {
  const fetch = vi.fn(async () => new Response(JSON.stringify({ code: "INVITE_REQUIRED" }), { status: 403 }));
  vi.stubGlobal("fetch", fetch);
  const session = await import("./deviceSession");
  await expect(session.getDeviceSessionToken()).rejects.toMatchObject({ reason: "invite" });
  await expect(session.getDeviceSessionToken()).rejects.toMatchObject({ reason: "invite" });
  await expect(session.getDeviceSessionToken()).rejects.toMatchObject({ reason: "invite" });
  expect(fetch).toHaveBeenCalledTimes(1);
  fetch.mockImplementation(async () => new Response(JSON.stringify({ token: "x".repeat(64), ownerId: "remote-fixture", expiresAt: "2030-01-01" }), { status: 201 }));
  session.saveTesterInvite("ABCD-EFGH");
  expect(await session.getDeviceSessionToken()).toBe("x".repeat(64));
  expect(fetch).toHaveBeenCalledTimes(2);
});

it("remembers a refusal across launches, and asks again once it has aged out or the code changes", async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  try {
    vi.setSystemTime(new Date("2026-12-11T10:00:00Z"));
    const fetch = vi.fn(async () => new Response(JSON.stringify({ code: "INVITE_REQUIRED" }), { status: 403 }));
    vi.stubGlobal("fetch", fetch);
    let session = await import("./deviceSession");
    await expect(session.getDeviceSessionToken()).rejects.toMatchObject({ reason: "invite" });
    expect(fetch).toHaveBeenCalledTimes(1);
    // The app is closed and opened again: the answer is already known.
    vi.resetModules(); session = await import("./deviceSession");
    vi.setSystemTime(Date.now() + session.REFUSAL_MEMORY_MS.invite - 1);
    await expect(session.getDeviceSessionToken()).rejects.toMatchObject({ reason: "invite" });
    expect(session.getDeviceSessionFailure()).toBe("invite");
    expect(fetch).toHaveBeenCalledTimes(1);
    // Later the server is asked once more.
    vi.resetModules(); session = await import("./deviceSession");
    vi.setSystemTime(Date.now() + 1);
    await expect(session.getDeviceSessionToken()).rejects.toMatchObject({ reason: "invite" });
    expect(fetch).toHaveBeenCalledTimes(2);
    // A new code is always tried at once, and success clears the note.
    vi.resetModules(); session = await import("./deviceSession");
    fetch.mockImplementation(async () => new Response(JSON.stringify({ token: "x".repeat(64), ownerId: "remote-fixture", expiresAt: "2030-01-01" }), { status: 201 }));
    session.saveTesterInvite("ABCD-EFGH");
    expect(await session.getDeviceSessionToken()).toBe("x".repeat(64));
    expect(fetch).toHaveBeenCalledTimes(3);
    expect(localStorage.getItem("hint_enrollment_refused_v1")).toBeNull();
  } finally { vi.useRealTimers(); }
});

it("trusts a full code for a shorter time, and never a note from the future or another server", async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  try {
    vi.setSystemTime(new Date("2026-12-11T10:00:00Z"));
    const fetch = vi.fn(async () => new Response(JSON.stringify({ code: "INVITE_EXHAUSTED" }), { status: 403 }));
    vi.stubGlobal("fetch", fetch);
    localStorage.setItem("hint_tester_invite_v1", "ABCD-EFGH");
    let session = await import("./deviceSession");
    await expect(session.getDeviceSessionToken()).rejects.toMatchObject({ reason: "inviteFull" });
    vi.resetModules(); session = await import("./deviceSession");
    vi.setSystemTime(Date.now() + session.REFUSAL_MEMORY_MS.inviteFull);
    await expect(session.getDeviceSessionToken()).rejects.toMatchObject({ reason: "inviteFull" });
    expect(fetch).toHaveBeenCalledTimes(2);
    for (const note of [
      { code: "ABCD-EFGH", reason: "inviteFull", at: Date.now() + 60_000, api: "" },
      { code: "ABCD-EFGH", reason: "inviteFull", at: Date.now(), api: "https://elsewhere.invalid" },
      { code: "ABCD-EFGH", reason: "nonsense", at: Date.now(), api: "" },
      "not json",
    ]) {
      localStorage.setItem("hint_enrollment_refused_v1", typeof note === "string" ? note : JSON.stringify(note));
      vi.resetModules(); session = await import("./deviceSession");
      const before = fetch.mock.calls.length;
      await expect(session.getDeviceSessionToken()).rejects.toMatchObject({ reason: "inviteFull" });
      expect(fetch.mock.calls.length, JSON.stringify(note)).toBe(before + 1);
      // Each refused attempt writes a fresh note; move past it for the next case.
      vi.setSystemTime(Date.now() + session.REFUSAL_MEMORY_MS.inviteFull);
    }
  } finally { vi.useRealTimers(); }
});


it("never sends an empty-code probe, even after repeated launches", async () => {
  localStorage.removeItem("hint_tester_invite_v1");
  const fetcher = vi.fn(); vi.stubGlobal("fetch", fetcher);
  for (let launch = 0; launch < 3; launch++) {
    vi.resetModules();
    const session = await import("./deviceSession");
    await expect(session.getDeviceSessionToken()).rejects.toMatchObject({ reason: "invite" });
  }
  expect(fetcher).not.toHaveBeenCalled();
});

it("ten fresh phones use ten enrollment attempts, then reuse their credentials", async () => {
  const fetcher = vi.fn(async (_url: string, _init: RequestInit) => new Response(JSON.stringify({ token: "x".repeat(64), ownerId: "remote-fixture", expiresAt: "2030-01-01" })));
  vi.stubGlobal("fetch", fetcher);
  for (let phone = 0; phone < 10; phone++) {
    localStorage.clear(); localStorage.setItem("hint_anon_id", `phone-${phone}`); vi.resetModules();
    const session = await import("./deviceSession");
    await expect(session.getDeviceSessionToken()).rejects.toMatchObject({ reason: "invite" });
    session.saveTesterInvite("ABCD-EFGH");
    await session.getDeviceSessionToken();
    await session.getDeviceSessionToken();
  }
  expect(fetcher).toHaveBeenCalledTimes(10);
  expect(fetcher.mock.calls.every(([, init]) => JSON.parse(String((init as RequestInit).body)).inviteCode === "ABCD-EFGH")).toBe(true);
});

it("distinguishes an enrollment rate limit from an unreachable server", async () => {
  vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 429 })));
  const session = await import("./deviceSession");
  await expect(session.getDeviceSessionToken()).rejects.toMatchObject({ reason: "rateLimited" });
  expect(session.readTesterInvite()).toBe("WXYZ-6789");
});

it("never enrolls with an older invite if a replacement could not be written", async () => {
  const session = await import("./deviceSession");
  const fetcher = vi.fn(async (_url: string, _init: RequestInit) => new Response(JSON.stringify({
    token: "z".repeat(64), ownerId: "remote-fixture", expiresAt: "2030-01-01",
  })));
  vi.stubGlobal("fetch", fetcher);
  const write = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("full"); });
  try {
    expect(session.saveTesterInvite("NEW-CODE")).toBe(false);
    expect(session.readTesterInvite()).toBe("NEW-CODE");
    await expect(session.getDeviceSessionToken()).rejects.toMatchObject({ reason: "storage" });
    expect(fetcher).not.toHaveBeenCalled();
  } finally { write.mockRestore(); }
  expect(session.saveTesterInvite("NEW-CODE")).toBe(true);
  await session.getDeviceSessionToken();
  expect(fetcher).toHaveBeenCalledOnce();
  expect(JSON.parse(String(fetcher.mock.calls[0]![1].body))).toEqual({ inviteCode: "NEW-CODE" });
});

it("continues using the existing credential even if an invite link cannot be saved", async () => {
  const credential = { token: "z".repeat(64), ownerId: "remote-fixture", expiresAt: "2030-01-01" };
  localStorage.setItem("hint_device_session_v1::fixture-owner", JSON.stringify(credential));
  const session = await import("./deviceSession");
  const fetcher = vi.fn();
  vi.stubGlobal("fetch", fetcher);
  const write = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("full"); });
  try {
    expect(session.saveTesterInvite("NEW-CODE")).toBe(false);
    expect(await session.getDeviceSessionToken()).toBe(credential.token);
    expect(fetcher).not.toHaveBeenCalled();
  } finally { write.mockRestore(); }
});

const mobileOrigin = "https://demo.hint.test";
const mobileSession = { token: "x".repeat(64), ownerId: "mobile-owner", expiresAt: "2099-01-01" };

it("waits out a sleeping mobile host and sends the code only once, then reopens offline", async () => {
  vi.stubEnv("VITE_API_BASE_URL", mobileOrigin);
  vi.useFakeTimers();
  try {
    const request = vi.fn()
      .mockResolvedValueOnce(new Response("<html>Starting</html>", { headers: { "Content-Type": "text/html" } }))
      .mockResolvedValueOnce(Response.json({ status: "ready" }))
      .mockResolvedValueOnce(Response.json(mobileSession));
    vi.stubGlobal("fetch", request);
    const session = await import("./deviceSession");
    const waiting = Promise.all([session.getDeviceSessionToken(), session.getDeviceSessionToken()]);
    await vi.advanceTimersByTimeAsync(0);
    expect(request).toHaveBeenCalledWith(mobileOrigin + "/api/readyz", expect.objectContaining({ method: "GET", credentials: "omit" }));
    await vi.advanceTimersByTimeAsync(5_000);
    expect(await waiting).toEqual([mobileSession.token, mobileSession.token]);
    expect(request.mock.calls.map(([, init]) => init.method)).toEqual(["GET", "GET", "POST"]);
    expect(request.mock.calls[0]![1].body).toBeUndefined();
    vi.resetModules();
    expect(await (await import("./deviceSession")).getDeviceSessionToken()).toBe(mobileSession.token);
    expect(request).toHaveBeenCalledTimes(3);
  } finally { vi.useRealTimers(); }
});

it("stops checking a sleeping host without spending any enrollment attempts", async () => {
  vi.stubEnv("VITE_API_BASE_URL", mobileOrigin);
  vi.useFakeTimers();
  try {
    const request = vi.fn(async (_url: string) => Response.json({ status: "unavailable" }, { status: 503 }));
    vi.stubGlobal("fetch", request);
    const session = await import("./deviceSession");
    const result = session.getDeviceSessionToken().catch(error => error.reason);
    await vi.advanceTimersByTimeAsync(130_000);
    expect(await result).toBe("unavailable");
    expect(session.getDeviceSessionFailure()).toBe("unavailable");
    expect(request.mock.calls.length).toBeGreaterThan(1);
    expect(request.mock.calls.length).toBeLessThanOrEqual(12);
    expect(request.mock.calls.every(call => String(call[0]).endsWith("/api/readyz"))).toBe(true);
    expect(session.readTesterInvite()).toBe("WXYZ-6789");
  } finally { vi.useRealTimers(); }
});

it("checks storage again after startup in case another tab connected first", async () => {
  vi.stubEnv("VITE_API_BASE_URL", mobileOrigin);
  const session = await import("./deviceSession");
  const request = vi.fn(async () => {
    localStorage.setItem("hint_device_session_v1:" + encodeURIComponent(mobileOrigin) + ":fixture-owner", JSON.stringify(mobileSession));
    return Response.json({ status: "ready" });
  });
  vi.stubGlobal("fetch", request);
  expect(await session.getDeviceSessionToken()).toBe(mobileSession.token);
  expect(request).toHaveBeenCalledTimes(1);
});

it("stops at a rate limit and never sends an invite to a sleeping or throttled host", async () => {
  vi.stubEnv("VITE_API_BASE_URL", mobileOrigin);
  const request = vi.fn(async (_url: string) => new Response("", { status: 429 }));
  vi.stubGlobal("fetch", request);
  const session = await import("./deviceSession");
  session.saveTesterInvite("");
  await expect(session.getDeviceSessionToken()).rejects.toMatchObject({ reason: "invite" });
  expect(request).not.toHaveBeenCalled();
  session.saveTesterInvite("WXYZ-6789");
  await expect(session.getDeviceSessionToken()).rejects.toMatchObject({ reason: "rateLimited" });
  expect(request).toHaveBeenCalledTimes(1);
  expect(request.mock.calls[0]![0]).toBe(mobileOrigin + "/api/readyz");
});

it("does not enroll another profile after a slow readiness response", async () => {
  vi.stubEnv("VITE_API_BASE_URL", mobileOrigin);
  const request = vi.fn(async () => {
    localStorage.setItem("hint_anon_id", "second-profile");
    return Response.json({ status: "ready" });
  });
  vi.stubGlobal("fetch", request);
  const session = await import("./deviceSession");
  await expect(session.getDeviceSessionToken()).rejects.toMatchObject({ name: "AbortError" });
  expect(request).toHaveBeenCalledTimes(1);
});

it("waits for the mobile host even when WebKit hides the startup page as a network error", async () => {
  vi.stubEnv("VITE_API_BASE_URL", mobileOrigin);
  vi.useFakeTimers();
  try {
    const started = Date.now();
    const request = vi.fn(async (_url: string, init: RequestInit) => {
      if (init.method === "POST") return Response.json(mobileSession);
      if (Date.now() - started < 90_000) throw new TypeError("Load failed");
      return Response.json({ status: "ready" });
    });
    vi.stubGlobal("fetch", request);
    const session = await import("./deviceSession");
    const result = session.getDeviceSessionToken().catch(error => error.reason);
    await vi.advanceTimersByTimeAsync(90_000);
    expect(request.mock.calls.every(([, init]) => init.method === "GET")).toBe(true);
    await vi.advanceTimersByTimeAsync(20_000);
    expect(await result).toBe(mobileSession.token);
    expect(request.mock.calls.filter(([, init]) => init.method === "POST")).toHaveLength(1);
  } finally { vi.useRealTimers(); }
});
