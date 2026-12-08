import { apiFetch, apiUrl } from "./api";
import { setServiceConsent } from "./serviceConsent";

/**
 * When a person withdraws, Together invitations they already sent must not use their birth details
 * either. The server closes the ones sent before the withdrawal. Until it confirms, the time is kept
 * on the device and sent again the next time the app starts.
 */
const PENDING = "hint_invite_withdrawal_v1";

function readPending(): string | null {
  try { return window.localStorage.getItem(PENDING); } catch { return null; }
}

export async function withdrawServiceConsent(now = new Date()): Promise<void> {
  setServiceConsent(false, now);
  try { window.localStorage.setItem(PENDING, now.toISOString()); } catch { /* still tried below */ }
  await closeInvitations(now.toISOString());
}

/** Sends a withdrawal the server has not confirmed yet. Does nothing when none is waiting. */
export async function resumeInviteWithdrawal(): Promise<void> {
  const before = readPending();
  if (before) await closeInvitations(before);
}

async function closeInvitations(before: string): Promise<void> {
  try {
    const response = await apiFetch(apiUrl("/api/compatibility/invites/withdraw"), {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ before }),
    });
    if (!response.ok) return;
    if (readPending() === before) window.localStorage.removeItem(PENDING);
  } catch { /* offline or no connection yet: kept for the next start */ }
}
