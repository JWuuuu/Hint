import { getOrCreateDailyReceipt, type DailyReceipt } from "./dailyReceipts";
import { waitForSavedSession } from "./deviceSession";
import { getAnonId } from "./identity";
import { serviceConsentGranted } from "./serviceConsent";

function isStartupFailure(error: unknown) {
  if (!error || typeof error !== "object") return false;
  const { status, name, headers } = error as { status?: number; name?: string; headers?: Headers };
  if (status === 200) return headers?.get("content-type")?.includes("text/html");
  if (status !== undefined) return [502, 503, 504].includes(status);
  return name === "TimeoutError" || name === "TypeError";
}

// A cold host can come back without the phone ever going offline. Leave the
// manual retry visible and allow one automatic refresh of this read only.
export function dailyReadRecovery() {
  const owner = getAnonId();
  let attempted = false;
  return (error: unknown, current: () => boolean, retry: () => void) => {
    if (attempted || !isStartupFailure(error) || !import.meta.env.VITE_API_BASE_URL?.startsWith("https://")) return;
    attempted = true;
    const active = () => current() && serviceConsentGranted();
    void waitForSavedSession(owner, active).then(ready => {
      if (ready && active()) retry();
    });
  };
}

export function watchDailyCard(
  onReceipt: (receipt: DailyReceipt) => void,
  onFailure: () => void,
  { dailyKey, retryPending = false }: { dailyKey?: string; retryPending?: boolean } = {},
) {
  const owner = getAnonId();
  const recover = dailyReadRecovery();
  let generation = 0;
  const restore = () => {
    const attempt = ++generation;
    const current = () => attempt === generation && owner === getAnonId();
    void getOrCreateDailyReceipt("daily-card", { dailyKey }).then(receipt => {
      if (current()) onReceipt(receipt);
    }, error => {
      if (!current()) return;
      // Retry can join the original in-flight read. If that read times out,
      // honour the tap once without replaying a reveal or a refused request.
      if (retryPending && attempt === 1 && isStartupFailure(error) && serviceConsentGranted()) {
        restore();
        return;
      }
      onFailure();
      recover(error, current, restore);
    });
  };
  restore();
  window.addEventListener("online", restore);
  window.addEventListener("focus", restore);
  return () => {
    generation++;
    window.removeEventListener("online", restore);
    window.removeEventListener("focus", restore);
  };
}
