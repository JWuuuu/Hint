import { combineRequestSignals } from "@workspace/api-client-react";
import { deviceRequest } from "./deviceRequest";
import { apiFetch, apiUrl } from "./api";
import { captureIdentityContext, getAnonId, restoreLocalProfile } from "./identity";
import { budgetInstallationId, checkRecoveryStorage, storeRecoveredSession, waitForService } from "./deviceSession";
import { parseSession } from "./deviceSessionCore";

export function newRecoveryCode() {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, value => value.toString(16).padStart(2, "0")).join("").toUpperCase().match(/.{4}/g)!.join("-");
}

export function normalizeRecoveryCode(value: string) {
  const code = value.replace(/[\s-]/g, "").toLowerCase();
  return /^[0-9a-f]{32}$/.test(code) ? code : "";
}

export class RecoveryError extends Error {
  constructor(readonly reason: "invalid" | "storage" | "full" | "wait" | "uncertain" | "unavailable") { super(reason); }
}

export async function checkRecoveryCode(signal: AbortSignal): Promise<boolean> {
  const response = await apiFetch(apiUrl("/api/device-session/recovery"), {
    signal, cache: "no-store",
  });
  if (response.status !== 200) throw new RecoveryError(response.status === 429 ? "wait" : "unavailable");
  const result: unknown = await response.json();
  if (!result || typeof result !== "object" || !("active" in result) || typeof result.active !== "boolean") {
    throw new RecoveryError("unavailable");
  }
  return result.active;
}

export async function saveRecoveryCode(code: string) {
  const recoveryCode = normalizeRecoveryCode(code);
  if (!recoveryCode) throw new RecoveryError("invalid");
  const response = await apiFetch(apiUrl("/api/device-session/recovery"), {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ recoveryCode }), signal: AbortSignal.timeout(15000),
  });
  if (response.status !== 204) throw new RecoveryError(response.status === 429 ? "wait" : "unavailable");
}

// Only record that a reply might have been lost. Neither code belongs on disk.
function transferKey(owner: string) {
  return `hint_transfer_pending_v1:${encodeURIComponent(apiUrl("/api/device-recovery"))}:${encodeURIComponent(owner)}`;
}

export function hasInterruptedTransfer() {
  try { return localStorage.getItem(transferKey(getAnonId())) === "1"; }
  catch { return false; }
}

export async function recoverReader(oldCode: string, nextCode: string, waiting?: AbortSignal) {
  const recoveryCode = normalizeRecoveryCode(oldCode);
  const replacementCode = normalizeRecoveryCode(nextCode);
  if (!recoveryCode || !replacementCode || recoveryCode === replacementCode) throw new RecoveryError("invalid");
  const context = captureIdentityContext();
  const url = apiUrl("/api/device-recovery");
  const stillNeeded = () => !context.signal.aborted && !waiting?.aborted;
  if (url.startsWith("https://")) {
    const startup = combineRequestSignals(context.signal, waiting);
    try { await waitForService(context.owner, stillNeeded, startup.signal); }
    catch { throw new RecoveryError("unavailable"); }
    finally { startup.dispose(); }
  }
  const marker = transferKey(context.owner);
  let sent = false;
  let interrupted = false;
  try {
    // Acquire the profile lock before spending a code. A failed write on
    // this phone must not disconnect the original phone.
    await restoreLocalProfile(context.owner, async id => {
      if (!stillNeeded()) throw new RecoveryError("unavailable");
      await deviceRequest(5000, checkRecoveryStorage);
      if (!stillNeeded()) throw new RecoveryError("unavailable");
      context.assertCurrent();
      const installationId = budgetInstallationId();
      interrupted = hasInterruptedTransfer();
      localStorage.setItem(marker, "1");
      if (localStorage.getItem(marker) !== "1") throw new RecoveryError("storage");
      sent = true;
      // Once sent, finish saving even if the transfer screen closes.
      const session = await deviceRequest(15_000, async signal => {
        const response = await fetch(url, {
          method: "POST", credentials: "omit", redirect: "error", cache: "no-store",
          headers: { "Content-Type": "application/json" }, signal,
          body: JSON.stringify({ recoveryCode, replacementCode, installationId }),
        });
        if (response.status === 429) throw new RecoveryError("wait");
        if (response.status === 403 || response.status === 400) throw new RecoveryError("invalid");
        if (response.status === 409 && (await response.json())?.code === "INVITE_EXHAUSTED") throw new RecoveryError("full");
        // Before recovery existed, this public POST reached the session
        // middleware. That explicit refusal cannot have spent either code.
        if (response.status === 404 ||
            (response.status === 401 && (await response.json())?.code === "DEVICE_SESSION_REQUIRED")) {
          throw new RecoveryError("unavailable");
        }
        if (response.status !== 200) throw new RecoveryError("uncertain");
        return parseSession(await response.json());
      });
      if (Date.parse(session.expiresAt) <= Date.now()) throw new RecoveryError("uncertain");
      context.assertCurrent();
      await deviceRequest(5000, () => storeRecoveredSession(id, session));
    });
  } catch (error) {
    if (error instanceof RecoveryError) {
      if (sent && !interrupted && error.reason !== "uncertain") {
        try { localStorage.removeItem(marker); } catch { /* Keep the reminder if storage failed. */ }
      }
      throw error;
    }
    throw new RecoveryError(sent ? "uncertain" : "storage");
  }
  try { localStorage.removeItem(marker); } catch { /* The new profile is already committed. */ }
}
