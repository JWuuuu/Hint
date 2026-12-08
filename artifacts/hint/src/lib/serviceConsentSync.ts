import { apiFetch, apiUrl } from "./api";
import { captureIdentityContext } from "./identity";
import { serviceConsentGranted, setServiceConsent } from "./serviceConsent";

/**
 * When a person withdraws, Together invitations they already sent must not use their birth details
 * either, so the server is asked to close them. The server's clock decides which ones are older than
 * the withdrawal. Until it confirms, the profile that withdrew is marked on the device: the request is
 * sent again when the app starts, when the device comes back online and when Settings opens, always
 * with that profile's own credential, and Settings says the invitations are not closed yet.
 */
const PENDING = "hint_invite_withdrawal_v2:";
const key = (owner: string) => `${PENDING}${owner}`;

function currentOwner(): string { return captureIdentityContext().owner; }
function marked(owner: string): boolean {
  try { return window.localStorage.getItem(key(owner)) === "1"; } catch { return false; }
}
function clear(owner: string) {
  try { window.localStorage.removeItem(key(owner)); } catch { /* nothing kept to clear */ }
}

/** Turns sharing off for this device and closes this profile's open invitations. False when they could not be closed. */
export async function withdrawServiceConsent(): Promise<boolean> {
  const owner = currentOwner();
  setServiceConsent(false);
  try { window.localStorage.setItem(key(owner), "1"); } catch { /* Settings still shows the result below */ }
  return closeInvitations(owner);
}

/** Whether this profile withdrew and the server has not confirmed its invitations are closed. */
export function inviteWithdrawalPending(): boolean {
  return !serviceConsentGranted() && marked(currentOwner());
}

/**
 * Sends this profile's unconfirmed withdrawal again. Null when none is waiting, including when sharing
 * was allowed again since: the new permission covers the invitations it would have closed.
 */
export async function resumeInviteWithdrawal(): Promise<boolean | null> {
  const owner = currentOwner();
  if (!marked(owner)) return null;
  if (serviceConsentGranted()) { clear(owner); return null; }
  return closeInvitations(owner);
}

/** Retries a waiting withdrawal whenever the device comes back online. */
export function startInviteWithdrawalRetries(): () => void {
  const retry = () => { void resumeInviteWithdrawal(); };
  window.addEventListener("online", retry);
  return () => window.removeEventListener("online", retry);
}

async function closeInvitations(owner: string): Promise<boolean> {
  try {
    // apiFetch sends this profile's credential and stops if the profile changes before the answer.
    const response = await apiFetch(apiUrl("/api/compatibility/invites/withdraw"), {
      method: "POST", headers: { "content-type": "application/json" }, body: "{}",
    });
    if (!response.ok) return false;
    clear(owner);
    return true;
  } catch { return false; }
}
