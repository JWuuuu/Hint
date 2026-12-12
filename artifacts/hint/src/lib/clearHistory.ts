import { apiFetch, apiUrl } from "./api";
import { captureIdentityContext, getLocalDateString } from "./identity";
import { withIdentityLock } from "./identityLock";

const scopedArrays = ["hint_local_daily_readings", "hint_local_tarot_readings_v1", "hint_local_question_history_v1", "hint_local_collection_unlocks_v1"];
const ownerDraft = (owner: string) => `hint_text_draft_v1:${encodeURIComponent(owner)}:`;
const markerKey = (owner: string) => `hint_history_cleared_v1:${owner}`;
export function historyClearVersion(owner: string): string {
  try { return localStorage.getItem(`hint_history_clear_version_v1:${owner}`) ?? ""; } catch { return ""; }
}
export function wasDailyHistoryCleared(owner: string, dateKey: string): boolean {
  try { const day = localStorage.getItem(markerKey(owner)); return Boolean(day && dateKey <= day); }
  catch { return false; }
}
function writeConfirmed(key: string, value: string) {
  localStorage.setItem(key, value);
  if (localStorage.getItem(key) !== value) throw new Error("Local history update failed");
}

function localClearProgress() {
  return {
    version: crypto.randomUUID(),
    marked: false,
    arrays: new Set(scopedArrays),
    remaining: new Map<Storage, Set<string>>(),
  };
}

/** Run only after the server commits. Never erase identity, profile, preferences or draw locks. */
export function clearLocalHistory(owner: string, throughDay = getLocalDateString(), progress = localClearProgress()): void {
  const identity = captureIdentityContext();
  if (identity.owner !== owner) throw new DOMException("Local profile changed", "AbortError");
  identity.assertCurrent();
  // Mark first so interrupted cleanup cannot resurrect an already deleted daily reading.
  if (!progress.marked) {
    writeConfirmed(markerKey(owner), throughDay);
    writeConfirmed(`hint_history_clear_version_v1:${owner}`, progress.version);
    progress.marked = true;
  }
  if (historyClearVersion(owner) !== progress.version) throw new DOMException("History changed", "AbortError");
  // Freeze the key list and retire completed writes. A later retry must
  // leave drafts and readings created after that part was cleared alone.
  for (const storage of [localStorage, sessionStorage]) {
    if (progress.remaining.has(storage)) continue;
    const keys = Array.from({ length: storage.length }, (_, i) => storage.key(i)).filter((key): key is string => Boolean(key));
    progress.remaining.set(storage, new Set(keys));
  }
  const legacyQuizOwner = localStorage.getItem("hint_personality_legacy_owner_v3");
  for (const key of progress.arrays) {
    const raw = localStorage.getItem(key);
    if (raw) {
      const rows: Array<{ anonId?: string }> = JSON.parse(raw);
      if (!Array.isArray(rows)) throw new Error("Unreadable local history");
      writeConfirmed(key, JSON.stringify(rows.filter(row => row?.anonId !== owner)));
    }
    progress.arrays.delete(key);
  }
  for (const [storage, keys] of progress.remaining) {
    for (const key of keys) {
      let ownedLegacyNatal = false;
      if (key.startsWith("hint.astrology.savedNatalChart.v2:")) {
        try {
          const record = JSON.parse(storage.getItem(key) || "null");
          ownedLegacyNatal = record?.profileId === owner && record?.chart?.birthProfile?.id === owner;
        } catch { /* Unclaimed or malformed legacy data must not be guessed or erased. */ }
      }
      if (key.startsWith(`hint_daily_tasks_v1:${owner}:`) || key.startsWith(ownerDraft(owner)) || key === `hint_journal_draft_v1:${owner}` ||
        key === `hint_astrology_natal_v3:${owner}` || ownedLegacyNatal ||
        key === `hint_active_tarot_reading_v2:${owner}` ||
        key === `hint_personality_progress_v3:${encodeURIComponent(owner)}` ||
        key === `hint_personality_results_v1:${encodeURIComponent(owner)}` ||
        key === `hint_ask_history_v1:${encodeURIComponent(owner)}` || key === `hint_ask_active_v1:${encodeURIComponent(owner)}` ||
        key.startsWith(`hint_compatibility_result_v2:${encodeURIComponent(owner)}:`) ||
        key === "hint_active_tarot_reading_v1" || key.startsWith("hint_compatibility_result_v1_") ||
        ((!legacyQuizOwner || legacyQuizOwner === owner) && (key === "hint.personalities.result.v2" || key === "hint.personalities.answers.v2"))) {
        storage.removeItem(key);
        if (storage.getItem(key) !== null) throw new Error("Local history removal failed");
      }
      keys.delete(key);
    }
  }
  window.dispatchEvent(new Event("storage"));
}
export async function deleteHistory(owner: string): Promise<void> {
  const identity = captureIdentityContext();
  if (identity.owner !== owner) throw new DOMException("Local profile changed", "AbortError");
  const throughDay = getLocalDateString();
  const response = await apiFetch(apiUrl(`/api/history?anonId=${encodeURIComponent(owner)}&throughDay=${throughDay}`), { method: "DELETE" });
  identity.assertCurrent();
  // Only the route's post-commit 204 confirms deletion. A waking host can return 200 with HTML.
  if (response.status !== 204) throw new Error(`History deletion failed (${response.status})`);
  // Never repeat a confirmed server delete. A retry belongs to this
  // profile generation and only needs to finish the remaining local work.
  const progress = localClearProgress();
  let recordsCleared = false;
  async function retryLocal() {
    identity.assertCurrent();
    await withIdentityLock(async () => {
      identity.assertCurrent();
      if (!recordsCleared) {
        clearLocalHistory(owner, throughDay, progress);
        recordsCleared = true;
      }
      const { clearLetters } = await import("@/modules/astrology/reportStore");
      identity.assertCurrent();
      if (historyClearVersion(owner) !== progress.version) throw new DOMException("History changed", "AbortError");
      await clearLetters(owner, progress.version);
    });
  }
  try { await retryLocal(); }
  catch (cause) {
    throw Object.assign(new Error("Local history cleanup failed", { cause }), { retryLocal });
  }
}
