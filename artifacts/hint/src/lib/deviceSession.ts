import { apiPreflight, combineRequestSignals, createRequestLifetime } from "@workspace/api-client-react";
import { recordFailure } from "./mobile/failureReport";
import { deviceRequest } from "./deviceRequest";
import { recordBetaEvent } from "./betaReport";
import { assertCurrentIdentity, captureIdentityContext, getAnonId, profileGeneration } from "./identity";
import { withIdentityLock } from "./identityLock";
import { isNativeShell } from "./mobile/runtime";
import { createDeviceSessionManager, DeviceSessionError, type DeviceSession, type DeviceSessionFailure } from "./deviceSessionCore";

const managers = new Map<string, ReturnType<typeof createDeviceSessionManager>>();
const failures = new Map<string, DeviceSessionFailure | null>();
const EVENT = "hint:device-connection";
const base = () => (import.meta.env.VITE_API_BASE_URL ?? "").replace(/\/+$/, "");
const INVITE_KEY = "hint_tester_invite_v1";

// Called under the identity lock. Share one quota key across profiles for the
// hourly window without sending the profile ID or a permanent device identifier.
export function budgetInstallationId() {
  const key = "hint_device_budget_v1:" + encodeURIComponent(base());
  const period = Math.floor(Date.now() / 3_600_000) + ":";
  try {
    const saved = localStorage.getItem(key);
    const current = saved?.startsWith(period) ? saved.slice(period.length) : "";
    if (/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(current)) return current;
    const id = crypto.randomUUID();
    localStorage.setItem(key, period + id);
    if (localStorage.getItem(key) === period + id) return id;
  } catch { /* Do not spend an invite or a recovery code if storage is unavailable. */ }
  throw new DeviceSessionError("storage");
}

// The server refused this exact code (or the lack of one). Every refused attempt
// counts against the shared per-IP enrollment limit, so do not ask again until the
// saved code changes or the refusal has aged out. The refusal is kept on the device:
// opening the app again must not spend another attempt on an answer it already has.
const REFUSED_KEY = "hint_enrollment_refused_v1";
/** How long a refusal is trusted: a wrong or missing code stays wrong; a full code may get more room sooner. */
export const REFUSAL_MEMORY_MS = { invite: 30 * 60_000, inviteFull: 5 * 60_000 } as const;
type Refusal = { code: string | null; reason: "invite" | "inviteFull"; at: number };
let refused: Refusal | null | undefined;
let unsavedInvite: string | null = null;
let inviteGeneration: string | null | undefined;
function checkInviteProfile() {
  const generation = profileGeneration();
  if (generation === inviteGeneration) return;
  inviteGeneration = generation;
  refused = undefined;
  unsavedInvite = null;
}

function forgetRefusal() {
  refused = null;
  try { localStorage.removeItem(REFUSED_KEY); } catch { /* nothing was kept */ }
}
function rememberRefusal(code: string | null, reason: Refusal["reason"]) {
  refused = { code, reason, at: Date.now() };
  try { localStorage.setItem(REFUSED_KEY, JSON.stringify({ ...refused, api: base() })); } catch { /* remembered for this page load only */ }
}
function currentRefusal(): Refusal | null {
  checkInviteProfile();
  if (refused === undefined) {
    refused = null;
    try {
      const saved = JSON.parse(localStorage.getItem(REFUSED_KEY) ?? "null") as Partial<Refusal> & { api?: unknown } | null;
      if (saved && saved.api === base() && (saved.reason === "invite" || saved.reason === "inviteFull") &&
          (saved.code === null || typeof saved.code === "string") && typeof saved.at === "number") {
        refused = { code: saved.code, reason: saved.reason, at: saved.at };
      }
    } catch { /* an unreadable note is no refusal */ }
  }
  if (!refused) return null;
  const age = Date.now() - refused.at;
  // A clock set backwards must not turn a short memory into a long one.
  if (!(age >= 0 && age < REFUSAL_MEMORY_MS[refused.reason])) { forgetRefusal(); return null; }
  return refused;
}

// Keep a failed replacement ahead of any old code still on disk, including for invite links.
export function readTesterInvite() {
  checkInviteProfile();
  if (unsavedInvite !== null) return unsavedInvite || null;
  try { return localStorage.getItem(INVITE_KEY); } catch { return null; }
}
export function saveTesterInvite(code: string): boolean {
  checkInviteProfile();
  const trimmed = code.trim();
  unsavedInvite = trimmed;
  try {
    if (trimmed) localStorage.setItem(INVITE_KEY, trimmed);
    else localStorage.removeItem(INVITE_KEY);
    if (localStorage.getItem(INVITE_KEY) !== (trimmed || null)) return false;
    unsavedInvite = null;
    return true;
  } catch { return false; }
}
/** A tester link (?tester=XXXX-XXXX) saves its invite and leaves the address bar clean. */
export function captureTesterInviteFromUrl() {
  const url = new URL(window.location.href);
  const code = url.searchParams.get("tester");
  if (code === null) return;
  saveTesterInvite(code);
  url.searchParams.delete("tester");
  window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
}
const key = (owner = getAnonId()) => `hint_device_session_v1:${encodeURIComponent(base())}:${encodeURIComponent(owner)}`;

// Use a reserved slot outside the profile namespace. Native stores retain
// just one non-secret probe, even after multiple failed attempts.
export async function checkRecoveryStorage() {
  const probe = key("") + ":recovery-check";
  await persistSession(probe, crypto.randomUUID());
  if (!isNativeShell()) localStorage.removeItem(probe);
}

export async function storeRecoveredSession(owner: string, session: DeviceSession) {
  await persistSession(key(owner), JSON.stringify(session));
}

// A platform write can resolve before the credential can be read back.
async function persistSession(namespace: string, value: string) {
  if (isNativeShell()) {
    const store = await nativeStore();
    await store.write({ key: namespace, value });
    if ((await store.read({ key: namespace })).value !== value) throw new DeviceSessionError("storage");
  } else {
    localStorage.setItem(namespace, value);
    if (localStorage.getItem(namespace) !== value) throw new DeviceSessionError("storage");
  }
}

async function nativeStore() {
  const { registerPlugin } = await import("@capacitor/core");
  const plugin = registerPlugin<{
    read: (args: { key: string }) => Promise<{ value: string | null }>;
    write: (args: { key: string; value: string }) => Promise<void>;
  }>("HintDeviceCredential");
  // A Capacitor proxy exposes `then` as a native method. Resolve a plain
  // adapter so this async return cannot assimilate the plugin as a promise.
  return {
    read: (args: { key: string }) => plugin.read(args),
    write: (args: { key: string; value: string }) => plugin.write(args),
  };
}

// The enrollment limit is shared across invites on this network.
let enrollmentRetryAt = 0;
export function getEnrollmentRetryAt() { return enrollmentRetryAt; }

function inviteForEnrollment() {
  checkInviteProfile();
  if (unsavedInvite !== null && !saveTesterInvite(unsavedInvite)) throw new DeviceSessionError("storage");
  const inviteCode = readTesterInvite();
  // Ask locally first. Empty enrollment probes spend the same shared quota
  // as real testers, and a sleeping server must not hide the code screen.
  if (!inviteCode?.trim()) throw new DeviceSessionError("invite");
  if (Date.now() < enrollmentRetryAt) throw new DeviceSessionError("rateLimited");
  enrollmentRetryAt = 0;
  const earlier = currentRefusal();
  if (earlier && earlier.code === inviteCode) throw new DeviceSessionError(earlier.reason);
  return inviteCode;
}

// A first launch and a tap on the code field share this public check. It never
// includes the code, the local owner, credentials or the profile.
const READINESS_EVENT = "hint:invite-readiness";
type InviteReadiness = "idle" | "checking" | "waking" | "unavailable";
let readiness: { owner: string; status: InviteReadiness } | undefined;
export function getInviteReadiness(): InviteReadiness {
  return readiness && readiness.owner === getAnonId() ? readiness.status : "idle";
}
export function subscribeInviteReadiness(listener: () => void) {
  window.addEventListener(READINESS_EVENT, listener);
  return () => window.removeEventListener(READINESS_EVENT, listener);
}
function showReadiness(owner: string, status: InviteReadiness) {
  if (owner !== getAnonId() || status === getInviteReadiness()) return;
  readiness = { owner, status };
  window.dispatchEvent(new Event(READINESS_EVENT));
}

let warmup: { owner: string; started: number; ready: Promise<boolean> } | undefined;
export function prepareInviteConnection(retry = false) {
  if (!base().startsWith("https://") || Date.now() < enrollmentRetryAt) return;
  const owner = getAnonId();
  if (navigator.onLine === false) {
    showReadiness(owner, "unavailable");
    return;
  }
  if (warmup?.owner === owner && Date.now() - warmup.started < 15_000 &&
      (!retry || getInviteReadiness() === "checking")) return;
  const ready = checkReadiness(5000).then(result => {
    if (warmup?.ready === ready) showReadiness(owner, result === "ready" ? "idle" : result === "retry" ? "waking" : "unavailable");
    return result === "ready";
  }, () => {
    if (warmup?.ready === ready) showReadiness(owner, "unavailable");
    return false;
  });
  warmup = { owner, started: Date.now(), ready };
  showReadiness(owner, "checking");
}

// A sleeping host can return an HTML startup page for more than a minute.
// Only the public readiness check can be repeated. Never replay enrollment.
async function waitForEnrollmentService(owner: string, signal?: AbortSignal) {
  const invite = inviteForEnrollment();
  const probe = warmup;
  warmup = undefined;
  const finish = () => showReadiness(owner, "idle");
  signal?.addEventListener("abort", finish, { once: true });
  try {
    if (probe?.owner === owner && Date.now() - probe.started < 15_000 && await probe.ready) {
      assertCurrentIdentity(owner);
      if (readTesterInvite() !== invite || navigator.onLine === false) throw new DeviceSessionError("unavailable");
      return;
    }
    signal?.throwIfAborted();
    await waitForService(owner, () => !signal?.aborted && readTesterInvite() === invite, signal,
      () => showReadiness(owner, "waking"));
  } finally {
    signal?.removeEventListener("abort", finish);
    if (!signal?.aborted) finish();
  }
}

function checkReadiness(timeout: number, caller?: AbortSignal) {
  return deviceRequest(timeout, async signal => {
    const response = await fetch(base() + "/api/readyz", {
      method: "GET", credentials: "omit", redirect: "error", referrerPolicy: "no-referrer", cache: "no-store", signal,
    });
    if (response.status === 429) throw new DeviceSessionError("rateLimited");
    if ([502, 503, 504].includes(response.status) ||
        (response.ok && response.headers.get("content-type")?.includes("text/html"))) {
      void response.body?.cancel().catch(() => {});
      return "retry";
    }
    return response.status === 200 && (await response.json())?.status === "ready" ? "ready" : "unavailable";
  }, caller);
}

function waitForRetry(ms: number, signal?: AbortSignal) {
  signal?.throwIfAborted();
  return new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", cancel);
      resolve();
    }, ms);
    function cancel() {
      clearTimeout(timer);
      reject(signal?.reason);
    }
    signal?.addEventListener("abort", cancel, { once: true });
  });
}

export async function waitForService(owner: string, stillNeeded: () => boolean, caller?: AbortSignal, onStarting?: () => void) {
  const deadline = Date.now() + 120_000;
  for (const delay of [0, 3, 6, 10, 15, 15, 15, 15, 15, 15, 10]) {
    if (Date.now() + delay * 1000 >= deadline) break;
    if (delay) await waitForRetry(delay * 1000, caller);
    assertCurrentIdentity(owner);
    if (!stillNeeded() || navigator.onLine === false) break;
    const remaining = deadline - Date.now();
    if (remaining <= 0) break;
    try {
      const result = await checkReadiness(Math.min(10_000, remaining), caller);
      if (result === "retry") { onStarting?.(); continue; }
      if (result === "ready" && stillNeeded()) {
        if (Date.now() >= deadline - 110_000) recordBetaEvent("slow_start");
        return;
      }
      break;
    } catch (error) {
      if (error instanceof DeviceSessionError) throw error;
      // A proxy startup page can be blocked by CORS before its HTML is visible.
      caller?.throwIfAborted();
      if ((error as Error)?.name !== "TimeoutError" && !(error instanceof TypeError)) break;
    }
  }
  if (stillNeeded()) recordBetaEvent("service_error");
  throw new DeviceSessionError("unavailable");
}

// The note and the letter can fail together. Share one public check and only
// wake readers whose original view and durable session are still current.
const reconnecting = new Map<string, { readers: Set<() => boolean>; ready: Promise<void> }>();
export async function waitForSavedSession(owner: string, active: () => boolean): Promise<boolean> {
  if (!base().startsWith("https://") || !active() || owner !== getAnonId()) return false;
  const namespace = key();
  const connected = () => failures.get(namespace) === null && navigator.onLine !== false;
  if (!connected()) return false;
  let pending = reconnecting.get(namespace);
  if (!pending) {
    const readers = new Set([active]);
    const ready = waitForService(owner, () => connected() && [...readers].some(check => check()))
      .finally(() => reconnecting.delete(namespace));
    pending = { readers, ready };
    reconnecting.set(namespace, pending);
  } else pending.readers.add(active);
  try {
    await pending.ready;
    assertCurrentIdentity(owner);
    return connected() && active();
  } catch { return false; }
}

function manager() {
  const namespace = key();
  const localOwner = getAnonId();
  let current = managers.get(namespace);
  if (!current) {
    let acceptedInvite: string | null = null;
    current = createDeviceSessionManager({
      wasRevoked: () => localStorage.getItem("revoked:" + namespace) === "1",
      withLock: async work => withIdentityLock(async () => {
        assertCurrentIdentity(localOwner);
        const token = await work();
        assertCurrentIdentity(localOwner);
        return token;
      }),
      read: async () => {
        // A credential cannot be durable if its local namespace was never saved.
        const savedOwner = localStorage.getItem("hint_anon_id");
        if (savedOwner && savedOwner !== localOwner) throw new DeviceSessionError("storage");
        if (!savedOwner) localStorage.setItem("hint_anon_id", localOwner);
        if (localStorage.getItem("hint_anon_id") !== localOwner) throw new DeviceSessionError("storage");
        return isNativeShell() ? (await (await nativeStore()).read({ key: namespace })).value : localStorage.getItem(namespace);
      },
      write: value => persistSession(namespace, value),
      prepareEnrollment: base().startsWith("https://") ? async signal => {
        if (!signal) return waitForEnrollmentService(localOwner);
        const lifetime = createRequestLifetime(signal);
        try { await lifetime.waitFor(waitForEnrollmentService(localOwner, lifetime.signal)); }
        finally { lifetime.dispose(); }
      } : undefined,
      enroll: async () => {
        const inviteCode = inviteForEnrollment();
        const { response, body } = await deviceRequest(10_000, async signal => {
          await apiPreflight(`${base()}/api/device-sessions`, "POST", null, signal);
          signal.throwIfAborted();
          assertCurrentIdentity(localOwner);
          const response = await fetch(`${base()}/api/device-sessions`, {
            method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ inviteCode, installationId: budgetInstallationId() }),
            credentials: "omit", redirect: "error", signal,
          });
          const body = response.ok || response.status === 403 ? await response.json() : null;
          return { response, body };
        });
        if (response.status === 403) {
          const code = body?.code;
          const reason = code === "INVITE_EXHAUSTED" ? "inviteFull" : code === "INVITE_REQUIRED" || code === "INVITE_INVALID" ? "invite" : null;
          if (reason) { rememberRefusal(inviteCode, reason); throw new DeviceSessionError(reason); }
        }
        if (response.status === 429) {
          const seconds = Number(response.headers.get("Retry-After"));
          enrollmentRetryAt = Number.isInteger(seconds) && seconds > 0 && seconds <= 86400
            ? Date.now() + seconds * 1000 : 0;
          throw new DeviceSessionError("rateLimited");
        }
        if (!response.ok) throw new DeviceSessionError("unavailable");
        const session = body as DeviceSession;
        acceptedInvite = inviteCode;
        forgetRefusal();
        return session;
      },
      onFailure: (reason) => {
        // Retain an invite through a storage retry. A newer invitation may
        // have arrived while the server was confirming the previous one.
        if (reason === null && acceptedInvite !== null) {
          if (readTesterInvite() === acceptedInvite) saveTesterInvite("");
          acceptedInvite = null;
        }
        if (reason) recordFailure(reason === "storage" ? "STORAGE_ERROR" : reason === "rateLimited" ? "RATE_LIMITED" : "CONNECTION_ERROR");
        if (failures.get(namespace) === reason) return;
        failures.set(namespace, reason);
        window.dispatchEvent(new Event(EVENT));
      },
    });
    managers.set(namespace, current);
  }
  return current;
}

export function wasInviteRefused(code: string) {
  return !!code && currentRefusal()?.code === code;
}

export const getDeviceSessionToken = async (mode: "restore" | "connect" = "connect", signal?: AbortSignal) => {
  const context = captureIdentityContext();
  const session = manager();
  let token: string | null;
  if (mode === "restore") token = await session.restoreToken();
  else {
    // Switching away and back restores the same owner and invite, but the
    // original Connect action must expire before it can spend that invite.
    const request = combineRequestSignals(context.signal, signal);
    try { token = await session.getToken(request.signal); }
    finally { request.dispose(); }
  }
  context.assertCurrent();
  if (!token) {
    const refusal = currentRefusal();
    const reason = refusal && refusal.code === readTesterInvite() ? refusal.reason : "invite";
    if (failures.get(key()) !== reason) {
      failures.set(key(), reason);
      window.dispatchEvent(new Event(EVENT));
    }
    throw new DeviceSessionError(reason);
  }
  return token;
};
export const invalidateDeviceSession = (token: string, confirmedInvalid = false) => {
  for (const [namespace, current] of managers) {
    if (!current.invalidate(token) || !confirmedInvalid) continue;
    // Recovery always starts a new local namespace. Remember a confirmed
    // rejection only in the old one, without copying a Keychain secret.
    try {
      localStorage.setItem("revoked:" + namespace, "1");
      if (namespace === key()) localStorage.removeItem("hint_device_connected_v1");
    } catch { /* This session still blocks access if the phone is full. */ }
  }
};
export const getDeviceSessionFailure = () => failures.get(key()) ?? null;
export function subscribeDeviceSession(listener: () => void) {
  window.addEventListener(EVENT, listener);
  return () => window.removeEventListener(EVENT, listener);
}
