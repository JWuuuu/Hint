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

/** The tester invite saved on this device, if any. It is only sent when connecting. */
export function readTesterInvite() {
  try { return localStorage.getItem(INVITE_KEY); } catch { return null; }
}
export function saveTesterInvite(code: string) {
  const trimmed = code.trim();
  try { if (trimmed) localStorage.setItem(INVITE_KEY, trimmed); else localStorage.removeItem(INVITE_KEY); } catch { /* storage failures surface on connect */ }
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
      enroll: async () => {
        const inviteCode = readTesterInvite();
        // Ask locally first. Empty enrollment probes spend the same shared quota
        // as real testers, and a sleeping server must not hide the code screen.
        if (!inviteCode?.trim()) throw new DeviceSessionError("invite");
        const earlier = currentRefusal();
        if (earlier && earlier.code === inviteCode) throw new DeviceSessionError(earlier.reason);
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
