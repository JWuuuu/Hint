// @vitest-environment jsdom
import { stubCurrentApi } from "../test/currentApi";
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
  stubCurrentApi(enroll);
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
  stubCurrentApi(vi.fn(async () => new Response(JSON.stringify({ token: "x".repeat(64), ownerId: "remote-fixture", expiresAt: "2030-01-01" }))));
  const session = await import("./deviceSession");
  await session.getDeviceSessionToken();
  localStorage.setItem("hint_anon_id", "new-owner");
  await expect(session.getDeviceSessionToken()).rejects.toMatchObject({ name: "AbortError" });
});
it("reports unavailable browser coordination without enrolling or erasing a saved credential", async () => {
  vi.stubGlobal("navigator", {});
  const enroll = vi.fn(); stubCurrentApi(enroll);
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
  stubCurrentApi(enroll);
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
  stubCurrentApi(vi.fn(async (_url: string, init: RequestInit) => { bodies.push(JSON.parse(String(init.body))); return responses.shift()!; }));
  const session = await import("./deviceSession");
  await expect(session.getDeviceSessionToken()).rejects.toMatchObject({ reason: "invite" });
  expect(session.getDeviceSessionFailure()).toBe("invite");
  session.saveTesterInvite("  ABCD-EFGH ");
  await expect(session.getDeviceSessionToken()).rejects.toMatchObject({ reason: "inviteFull" });
  session.saveTesterInvite("WXYZ-2345");
  expect(await session.getDeviceSessionToken()).toBe("x".repeat(64));
  expect(session.getDeviceSessionFailure()).toBeNull();
  const installationId = session.budgetInstallationId();
  expect(installationId).not.toBe("fixture-owner");
  expect(bodies).toEqual(["WXYZ-6789", "ABCD-EFGH", "WXYZ-2345"].map(inviteCode => ({ inviteCode, installationId })));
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
  stubCurrentApi(fetch);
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
    stubCurrentApi(fetch);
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
    stubCurrentApi(fetch);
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
  const fetcher = vi.fn(); stubCurrentApi(fetcher);
  for (let launch = 0; launch < 3; launch++) {
    vi.resetModules();
    const session = await import("./deviceSession");
    await expect(session.getDeviceSessionToken()).rejects.toMatchObject({ reason: "invite" });
  }
  expect(fetcher).not.toHaveBeenCalled();
});

it("ten fresh phones use ten enrollment attempts, then reuse their credentials", async () => {
  const fetcher = vi.fn(async (_url: string, _init: RequestInit) => new Response(JSON.stringify({ token: "x".repeat(64), ownerId: "remote-fixture", expiresAt: "2030-01-01" })));
  stubCurrentApi(fetcher);
  for (let phone = 0; phone < 10; phone++) {
    localStorage.clear(); localStorage.setItem("hint_anon_id", `phone-${phone}`); vi.resetModules();
    const session = await import("./deviceSession");
    await expect(session.getDeviceSessionToken()).rejects.toMatchObject({ reason: "invite" });
    session.saveTesterInvite("ABCD-EFGH");
    await session.getDeviceSessionToken();
    await session.getDeviceSessionToken();
  }
  expect(fetcher).toHaveBeenCalledTimes(10);
  const attempts = fetcher.mock.calls.map(([, init]) => JSON.parse(String(init.body)));
  expect(attempts.every(body => body.inviteCode === "ABCD-EFGH")).toBe(true);
  expect(new Set(attempts.map(body => body.installationId)).size).toBe(10);
});

it("honors the enrollment retry time without resending or clearing the code", async () => {
  vi.useFakeTimers();
  try {
    const request = vi.fn()
      .mockResolvedValueOnce(new Response("{}", { status: 429, headers: { "Retry-After": "17" } }))
      .mockResolvedValueOnce(Response.json(mobileSession));
    stubCurrentApi(request);
    const session = await import("./deviceSession");
    await expect(session.getDeviceSessionToken()).rejects.toMatchObject({ reason: "rateLimited" });
    vi.advanceTimersByTime(16_999);
    await expect(session.getDeviceSessionToken()).rejects.toMatchObject({ reason: "rateLimited" });
    expect(request).toHaveBeenCalledOnce();
    expect(session.readTesterInvite()).toBe("WXYZ-6789");
    vi.advanceTimersByTime(1);
    expect(request).toHaveBeenCalledOnce();
    expect(await session.getDeviceSessionToken()).toBe(mobileSession.token);
    expect(request).toHaveBeenCalledTimes(2);
  } finally { vi.useRealTimers(); }
});

it("distinguishes an enrollment rate limit from an unreachable server", async () => {
  stubCurrentApi(vi.fn(async () => new Response("{}", { status: 429 })));
  const session = await import("./deviceSession");
  await expect(session.getDeviceSessionToken()).rejects.toMatchObject({ reason: "rateLimited" });
  expect(session.readTesterInvite()).toBe("WXYZ-6789");
});

it("never enrolls with an older invite if a replacement could not be written", async () => {
  const session = await import("./deviceSession");
  const fetcher = vi.fn(async (_url: string, _init: RequestInit) => new Response(JSON.stringify({
    token: "z".repeat(64), ownerId: "remote-fixture", expiresAt: "2030-01-01",
  })));
  stubCurrentApi(fetcher);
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
  expect(JSON.parse(String(fetcher.mock.calls[0]![1].body))).toEqual({ inviteCode: "NEW-CODE", installationId: session.budgetInstallationId() });
});

it("continues using the existing credential even if an invite link cannot be saved", async () => {
  const credential = { token: "z".repeat(64), ownerId: "remote-fixture", expiresAt: "2030-01-01" };
  localStorage.setItem("hint_device_session_v1::fixture-owner", JSON.stringify(credential));
  const session = await import("./deviceSession");
  const fetcher = vi.fn();
  stubCurrentApi(fetcher);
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
    stubCurrentApi(request);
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
    stubCurrentApi(request);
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
  stubCurrentApi(request);
  expect(await session.getDeviceSessionToken()).toBe(mobileSession.token);
  expect(request).toHaveBeenCalledTimes(1);
});

it("stops at a rate limit and never sends an invite to a sleeping or throttled host", async () => {
  vi.stubEnv("VITE_API_BASE_URL", mobileOrigin);
  const request = vi.fn(async (_url: string) => new Response("", { status: 429 }));
  stubCurrentApi(request);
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
  stubCurrentApi(request);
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
    stubCurrentApi(request);
    const session = await import("./deviceSession");
    const result = session.getDeviceSessionToken().catch(error => error.reason);
    await vi.advanceTimersByTimeAsync(90_000);
    expect(request.mock.calls.every(([, init]) => init.method === "GET")).toBe(true);
    await vi.advanceTimersByTimeAsync(20_000);
    expect(await result).toBe(mobileSession.token);
    expect(request.mock.calls.filter(([, init]) => init.method === "POST")).toHaveLength(1);
  } finally { vi.useRealTimers(); }
});

it("does not use a prefilled invite on restore, even when a page requests a session", async () => {
  const { getDeviceSessionToken, getDeviceSessionFailure, wasInviteRefused } = await import("./deviceSession");
  const fetcher = vi.fn(async () => Response.json({ token: "x".repeat(64), ownerId: "qa", expiresAt: "2099-01-01" }));
  stubCurrentApi(fetcher);
  await expect(getDeviceSessionToken("restore")).rejects.toMatchObject({ reason: "invite" });
  expect(getDeviceSessionFailure()).toBe("invite");
  expect(wasInviteRefused("WXYZ-6789")).toBe(false);
  expect(fetcher).not.toHaveBeenCalled();
  await getDeviceSessionToken("connect");
  await getDeviceSessionToken("restore");
  expect(fetcher).toHaveBeenCalledOnce();
  expect(getDeviceSessionFailure()).toBeNull();
});

it("shares a public wake-up while typing with Connect, without spending a tester code", async () => {
  vi.stubEnv("VITE_API_BASE_URL", "https://hint.test");
  const request = vi.fn().mockResolvedValueOnce(Response.json({ status: "ready" }))
    .mockResolvedValueOnce(Response.json({ token: "z".repeat(64), ownerId: "server", expiresAt: "2099-01-01" }));
  stubCurrentApi(request);
  const session = await import("./deviceSession");
  session.prepareInviteConnection();
  session.prepareInviteConnection();
  expect(request).toHaveBeenCalledOnce();
  expect(request.mock.calls[0]![0]).toBe("https://hint.test/api/readyz");
  expect(request.mock.calls[0]![1]).toMatchObject({ method: "GET", credentials: "omit" });
  expect(request.mock.calls[0]![1].body).toBeUndefined();
  await session.getDeviceSessionToken();
  expect(request).toHaveBeenCalledTimes(2);
  expect(request.mock.calls[1]![0]).toBe("https://hint.test/api/device-sessions");
});

it("leaves the invite unspent when Explore is chosen during a cold start and permits a fresh attempt", async () => {
  vi.stubEnv("VITE_API_BASE_URL", mobileOrigin);
  let ready!: (response: Response) => void;
  const request = vi.fn().mockImplementationOnce(() => new Promise<Response>(resolve => { ready = resolve; }))
    .mockResolvedValueOnce(Response.json({ status: "ready" })).mockResolvedValueOnce(Response.json(mobileSession));
  stubCurrentApi(request);
  const session = await import("./deviceSession");
  const controller = new AbortController();
  const first = session.getDeviceSessionToken("connect", controller.signal);
  await vi.waitFor(() => expect(request).toHaveBeenCalledOnce());
  controller.abort();
  await expect(first).rejects.toMatchObject({ name: "AbortError" });
  expect(await session.getDeviceSessionToken()).toBe(mobileSession.token);
  ready(Response.json({ status: "ready" }));
  await new Promise(resolve => setTimeout(resolve, 0));
  expect(request.mock.calls.map(([, init]) => init.method)).toEqual(["GET", "GET", "POST"]);
});

it("clears a spent invite even after returning from another local profile", async () => {
  stubCurrentApi(vi.fn(async () => Response.json(mobileSession)));
  const { switchLocalProfile } = await import("./identity");
  const session = await import("./deviceSession");
  await switchLocalProfile();
  expect(session.readTesterInvite()).toBeNull();
  await switchLocalProfile("fixture-owner");
  expect(session.readTesterInvite()).toBe("WXYZ-6789");
  await session.getDeviceSessionToken();
  expect(session.readTesterInvite()).toBeNull();
  expect(localStorage.getItem("hint_local_profile_index_v1")).not.toContain("WXYZ-6789");
});

it.each(["headers", "body"])("releases a stalled readiness %s and sends just one enrollment", async phase => {
  vi.stubEnv("VITE_API_BASE_URL", mobileOrigin);
  vi.useFakeTimers();
  try {
    const stuck = new Promise<Response>(() => {});
    const response = Response.json({ status: "ready" });
    vi.spyOn(response, "json").mockImplementation(() => stuck);
    const request = vi.fn().mockReturnValueOnce(phase === "headers" ? stuck : Promise.resolve(response))
      .mockResolvedValueOnce(Response.json({ status: "ready" })).mockResolvedValueOnce(Response.json(mobileSession));
    stubCurrentApi(request);
    const session = await import("./deviceSession");
    const result = session.getDeviceSessionToken();
    await vi.advanceTimersByTimeAsync(13_001);
    expect(request.mock.calls.map(([, init]) => init.method)).toEqual(["GET", "GET", "POST"]);
    expect(await result).toBe(mobileSession.token);
  } finally { vi.useRealTimers(); }
});

it("releases the enrollment lock when an issued response stalls without replaying the invite", async () => {
  vi.useFakeTimers();
  try {
    const request = vi.fn().mockImplementationOnce(() => new Promise(() => {}))
      .mockResolvedValueOnce(Response.json(mobileSession));
    stubCurrentApi(request);
    const session = await import("./deviceSession");
    const failure = vi.fn();
    void session.getDeviceSessionToken().catch(failure);
    await vi.advanceTimersByTimeAsync(10_001);
    expect(failure).toHaveBeenCalledWith(expect.objectContaining({ reason: "unavailable" }));
    expect(request).toHaveBeenCalledOnce();
    expect(await session.getDeviceSessionToken()).toBe(mobileSession.token);
  } finally { vi.useRealTimers(); }
});

it("ends a shared stalled wake-up for returning readers so a later visit can try again", async () => {
  vi.stubEnv("VITE_API_BASE_URL", mobileOrigin);
  vi.useFakeTimers();
  try {
    localStorage.setItem("hint_device_session_v1:" + encodeURIComponent(mobileOrigin) + ":fixture-owner", JSON.stringify(mobileSession));
    const session = await import("./deviceSession");
    await session.getDeviceSessionToken("restore");
    const request = vi.fn(() => new Promise<Response>(() => {}));
    stubCurrentApi(request);
    const done = vi.fn();
    const check = () => session.waitForSavedSession("fixture-owner", () => true);
    void check().then(done);
    void check().then(done);
    await vi.advanceTimersByTimeAsync(1);
    expect(request).toHaveBeenCalledOnce();
    await vi.advanceTimersByTimeAsync(120_000);
    expect(done.mock.calls).toEqual([[false], [false]]);
    request.mockResolvedValueOnce(Response.json({ status: "ready" }));
    expect(await check()).toBe(true);
  } finally { vi.useRealTimers(); }
});

it("does not spend an invitation after switching away and back during startup", async () => {
  vi.stubEnv("VITE_API_BASE_URL", mobileOrigin);
  const readiness = Promise.withResolvers<Response>();
  const request = vi.fn<typeof fetch>().mockReturnValueOnce(readiness.promise)
    .mockImplementation(async url => String(url).endsWith("/readyz")
      ? Response.json({ status: "ready" }) : Response.json(mobileSession));
  stubCurrentApi(request);
  const { switchLocalProfile } = await import("./identity");
  const session = await import("./deviceSession");
  const previous = expect(session.getDeviceSessionToken()).rejects.toMatchObject({ name: "AbortError" });
  await vi.waitFor(() => expect(request).toHaveBeenCalledOnce());
  await switchLocalProfile();
  expect(session.readTesterInvite()).toBeNull();
  await switchLocalProfile("fixture-owner");
  readiness.resolve(Response.json({ status: "ready" }));
  await previous;
  expect(request).toHaveBeenCalledOnce();
  expect(session.readTesterInvite()).toBe("WXYZ-6789");
  expect(await session.getDeviceSessionToken()).toBe(mobileSession.token);
  expect(request.mock.calls.map(([, init]) => init?.method)).toEqual(["GET", "GET", "POST"]);
  expect(session.readTesterInvite()).toBeNull();
});

it("keeps wake checks anonymous, remembers a sleeping host and retries without redeeming an invite", async () => {
  vi.stubEnv("VITE_API_BASE_URL", mobileOrigin);
  const request = vi.fn()
    .mockResolvedValueOnce(new Response("<html>Starting</html>", { headers: { "content-type": "text/html" } }))
    .mockResolvedValueOnce(Response.json({ status: "ready" }))
    .mockResolvedValueOnce(Response.json(mobileSession));
  stubCurrentApi(request);
  const session = await import("./deviceSession");
  const changes: string[] = [];
  const stop = session.subscribeInviteReadiness(() => changes.push(session.getInviteReadiness()));
  session.prepareInviteConnection();
  session.prepareInviteConnection(true);
  await vi.waitFor(() => expect(session.getInviteReadiness()).toBe("waking"));
  expect(request).toHaveBeenCalledOnce();
  session.prepareInviteConnection(true);
  await vi.waitFor(() => expect(session.getInviteReadiness()).toBe("idle"));
  stop();
  expect(changes).toEqual(["checking", "waking", "checking", "idle"]);
  for (const [url, options] of request.mock.calls) {
    expect(url).toBe(mobileOrigin + "/api/readyz");
    expect(options).toMatchObject({ method: "GET", credentials: "omit", referrerPolicy: "no-referrer" });
    expect(options.body).toBeUndefined();
    expect(options.headers).toBeUndefined();
  }
  expect(session.readTesterInvite()).toBe("WXYZ-6789");
  expect(await session.getDeviceSessionToken("connect")).toBe(mobileSession.token);
  expect(request.mock.calls.map(([, options]) => options.method)).toEqual(["GET", "GET", "POST"]);
});

it("distinguishes offline and a timed-out probe from a startup response", async () => {
  vi.stubEnv("VITE_API_BASE_URL", mobileOrigin);
  vi.useFakeTimers();
  try {
    const request = vi.fn(() => new Promise<Response>(() => {}));
    stubCurrentApi(request);
    const session = await import("./deviceSession");
    Object.assign(navigator, { onLine: false });
    session.prepareInviteConnection();
    expect(request).not.toHaveBeenCalled();
    expect(session.getInviteReadiness()).toBe("unavailable");
    Object.assign(navigator, { onLine: true });
    session.prepareInviteConnection(true);
    await vi.advanceTimersByTimeAsync(5001);
    expect(session.getInviteReadiness()).toBe("unavailable");
    expect(session.readTesterInvite()).toBe("WXYZ-6789");
    expect(request).toHaveBeenCalledOnce();
  } finally { vi.useRealTimers(); }
});

it("stops reporting a wake after Explore interrupts a pending connection", async () => {
  vi.stubEnv("VITE_API_BASE_URL", mobileOrigin);
  const request = vi.fn().mockImplementation(() => Promise.resolve(Response.json({}, { status: 503 })));
  stubCurrentApi(request);
  const session = await import("./deviceSession");
  const attempt = new AbortController();
  const result = session.getDeviceSessionToken("connect", attempt.signal);
  await vi.waitFor(() => expect(session.getInviteReadiness()).toBe("waking"));
  attempt.abort();
  await expect(result).rejects.toMatchObject({ name: "AbortError" });
  expect(session.getInviteReadiness()).toBe("idle");
  expect(request.mock.calls.map(([, options]) => options.method)).toEqual(["GET"]);
  expect(session.readTesterInvite()).toBe("WXYZ-6789");
});

it("shares the hourly installation quota across profiles and launches, then rotates it", async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  try {
    vi.setSystemTime(new Date("2026-12-12T13:00:00Z"));
    const { budgetInstallationId } = await import("./deviceSession");
    const id = budgetInstallationId();
    expect(id).toMatch(/^[0-9a-f-]{36}$/);
    await (await import("./identity")).switchLocalProfile();
    vi.resetModules();
    const reopened = await import("./deviceSession");
    expect(reopened.budgetInstallationId()).toBe(id);
    vi.setSystemTime(new Date("2026-12-12T14:00:00Z"));
    expect(reopened.budgetInstallationId()).not.toBe(id);
  } finally { vi.useRealTimers(); }
});

it.each(["legacy", "current"])("restores locally and enrolls once on a %s mobile host", async version => {
  vi.stubEnv("VITE_API_BASE_URL", mobileOrigin);
  const session = await import("./deviceSession");
  const request = vi.fn(async (url: string, init: RequestInit) => {
    if (url.endsWith("/api/readyz")) return Response.json({ status: "ready" });
    if (url.endsWith("/api/device-sessions")) {
      const body = JSON.parse(String(init.body));
      expect(body.inviteCode).toBe("WXYZ-6789");
      if (version === "current") expect(body.installationId).toBe(session.budgetInstallationId());
      return Response.json(mobileSession, { status: 201 });
    }
    return new Response("Not found", { status: 404 });
  });
  vi.stubGlobal("fetch", request);
  await expect(session.getDeviceSessionToken("restore")).rejects.toMatchObject({ reason: "invite" });
  expect(request).not.toHaveBeenCalled();
  expect(await session.getDeviceSessionToken("connect")).toBe(mobileSession.token);
  expect(session.readTesterInvite()).toBeNull();
  expect(await session.getDeviceSessionToken("restore")).toBe(mobileSession.token);
  expect(request.mock.calls.map(([url, init]) => [url, init.method, init.credentials])).toEqual([
    [mobileOrigin + "/api/readyz", "GET", "omit"],
    [mobileOrigin + "/api/device-sessions", "POST", "omit"],
  ]);
});
