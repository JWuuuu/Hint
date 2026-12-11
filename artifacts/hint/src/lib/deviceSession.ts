import { assertCurrentIdentity, captureIdentityContext, getAnonId } from "./identity";
import { withIdentityLock } from "./identityLock";
import { isNativeShell } from "./mobile/runtime";
import { createDeviceSessionManager, DeviceSessionError, type DeviceSession, type DeviceSessionFailure } from "./deviceSessionCore";

const managers = new Map<string, ReturnType<typeof createDeviceSessionManager>>();
const failures = new Map<string, DeviceSessionFailure | null>();
const EVENT = "hint:device-connection";
const base = () => (import.meta.env.VITE_API_BASE_URL ?? "").replace(/\/+$/, "");
const INVITE_KEY = "hint_tester_invite_v1";
// The server refused this exact code (or the lack of one). Every refused attempt
// counts against the shared per-IP enrollment limit, so do not ask again until the
// saved code changes or the refusal has aged out. The refusal is kept on the device:
// opening the app again must not spend another attempt on an answer it already has.
const REFUSED_KEY = "hint_enrollment_refused_v1";
/** How long a refusal is trusted: a wrong or missing code stays wrong; a full code may get more room sooner. */
export const REFUSAL_MEMORY_MS = { invite: 30 * 60_000, inviteFull: 5 * 60_000 } as const;
type Refusal = { code: string | null; reason: "invite" | "inviteFull"; at: number };
let refused: Refusal | null | undefined;

function forgetRefusal() {
  refused = null;
  try { localStorage.removeItem(REFUSED_KEY); } catch { /* nothing was kept */ }
}
function rememberRefusal(code: string | null, reason: Refusal["reason"]) {
  refused = { code, reason, at: Date.now() };
  try { localStorage.setItem(REFUSED_KEY, JSON.stringify({ ...refused, api: base() })); } catch { /* remembered for this page load only */ }
}
function currentRefusal(): Refusal | null {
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
let unsavedInvite: string | null = null;
export function readTesterInvite() {
  if (unsavedInvite !== null) return unsavedInvite || null;
  try { return localStorage.getItem(INVITE_KEY); } catch { return null; }
}
export function saveTesterInvite(code: string): boolean {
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
const key = () => `hint_device_session_v1:${encodeURIComponent(base())}:${encodeURIComponent(getAnonId())}`;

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

function inviteForEnrollment() {
  if (unsavedInvite !== null && !saveTesterInvite(unsavedInvite)) throw new DeviceSessionError("storage");
  const inviteCode = readTesterInvite();
  // Ask locally first. Empty enrollment probes spend the same shared quota
  // as real testers, and a sleeping server must not hide the code screen.
  if (!inviteCode?.trim()) throw new DeviceSessionError("invite");
  const earlier = currentRefusal();
  if (earlier && earlier.code === inviteCode) throw new DeviceSessionError(earlier.reason);
  return inviteCode;
}

// A sleeping host can return an HTML startup page for more than a minute.
// Only the public readiness check can be repeated. Never replay enrollment.
async function waitForEnrollmentService(owner: string) {
  const invite = inviteForEnrollment();
  await waitForService(owner, () => readTesterInvite() === invite);
}

async function waitForService(owner: string, stillNeeded: () => boolean) {
  const deadline = Date.now() + 120_000;
  for (const delay of [0, 3, 6, 10, 15, 15, 15, 15, 15, 15, 10]) {
    if (Date.now() + delay * 1000 >= deadline) break;
    if (delay) await new Promise(resolve => setTimeout(resolve, delay * 1000));
    assertCurrentIdentity(owner);
    if (!stillNeeded() || navigator.onLine === false) break;
    const remaining = deadline - Date.now();
    if (remaining <= 0) break;
    const signal = AbortSignal.timeout(Math.min(10_000, remaining));
    try {
      const response = await fetch(base() + "/api/readyz", {
        method: "GET", credentials: "omit", redirect: "error", cache: "no-store", signal,
      });
      if (response.status === 429) throw new DeviceSessionError("rateLimited");
      if ([502, 503, 504].includes(response.status) ||
          (response.ok && response.headers.get("content-type")?.includes("text/html"))) {
        void response.body?.cancel().catch(() => {});
        continue;
      }
      if (response.status === 200 && (await response.json())?.status === "ready" && stillNeeded()) return;
      break;
    } catch (error) {
      if (error instanceof DeviceSessionError) throw error;
      // A proxy startup page can be blocked by CORS before its HTML is visible.
      if (!signal.aborted && !(error instanceof TypeError)) break;
    }
  }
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
    current = createDeviceSessionManager({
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
      write: async (value) => {
        if (isNativeShell()) await (await nativeStore()).write({ key: namespace, value });
        else {
          localStorage.setItem(namespace, value);
          if (localStorage.getItem(namespace) !== value) throw new DeviceSessionError("storage");
        }
      },
      prepareEnrollment: base().startsWith("https://") ? () => waitForEnrollmentService(localOwner) : undefined,
      enroll: async () => {
        const inviteCode = inviteForEnrollment();
        const response = await fetch(`${base()}/api/device-sessions`, {
          method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(inviteCode ? { inviteCode } : {}),
          credentials: "omit", redirect: "error", signal: AbortSignal.timeout(10000),
        });
        if (response.status === 403) {
          const code = await response.json().then((body: { code?: unknown }) => body?.code, () => undefined);
          const reason = code === "INVITE_EXHAUSTED" ? "inviteFull" : code === "INVITE_REQUIRED" || code === "INVITE_INVALID" ? "invite" : null;
          if (reason) { rememberRefusal(inviteCode, reason); throw new DeviceSessionError(reason); }
        }
        if (response.status === 429) throw new DeviceSessionError("rateLimited");
        if (!response.ok) throw new DeviceSessionError("unavailable");
        forgetRefusal();
        return await response.json() as DeviceSession;
      },
      onFailure: (reason) => {
        if (failures.get(namespace) === reason) return;
        failures.set(namespace, reason);
        window.dispatchEvent(new Event(EVENT));
      },
    });
    managers.set(namespace, current);
  }
  return current;
}

export const getDeviceSessionToken = async () => {
  const context = captureIdentityContext();
  const token = await manager().getToken();
  context.assertCurrent();
  return token;
};
export const invalidateDeviceSession = (token: string) => {
  for (const current of managers.values()) current.invalidate(token);
};
export const getDeviceSessionFailure = () => failures.get(key()) ?? null;
export function subscribeDeviceSession(listener: () => void) {
  window.addEventListener(EVENT, listener);
  return () => window.removeEventListener(EVENT, listener);
}
