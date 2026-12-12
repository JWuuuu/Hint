import { apiFetch, apiUrl } from "./api";
import { getAnonId, getLocalDateString } from "./identity";

export type DailyReceiptFeature =
  | "daily-card"
  | "daily-tarot"
  | "sky-deck"
  | "energy-score"
  | "collection-rare-reward"
  | "animal-tarot";

export type DailyReceiptSource = "server" | "local-fallback";

export type DailyReceipt = {
  id?: string;
  userId?: string | null;
  anonymousDeviceId: string;
  anonId: string;
  dailyKey: string;
  featureType: DailyReceiptFeature;
  assignedCardId?: string | null;
  orientation?: "upright" | "reversed" | string | null;
  assignedAt: string;
  expiresAt: string;
  openedAt?: string | null;
  lastSeenAt?: string | null;
  serverTime?: string;
  source: DailyReceiptSource;
  persistence?: "local" | "synced" | "memory";
  syncStatus?: "pending" | "synced" | "conflict";
  historyExcluded?: boolean;
  displayOnly?: boolean;
};

type ReceiptOptions = {
  anonId?: string;
  fallbackAssignedCardId?: string | null;
  dailyKey?: string;
};

const FALLBACK_STORAGE_KEY = "hint_daily_receipt_fallbacks_v1";
const FALLBACK_EVENT = "hint:daily-receipt-fallback-updated";

const memory = new Map<string, DailyReceipt>();
const requests = new Map<string, Promise<DailyReceipt>>();
const authoritativeFeatures = new Set<DailyReceiptFeature>(["daily-card", "daily-tarot"]);
const activeDailyFeatures = new Set<DailyReceiptFeature>();
let connectionGeneration = 0;
let serverClock: { time: number; received: number } | null = null;
function serverNow() {
  return serverClock ? serverClock.time + performance.now() - serverClock.received : Date.now();
}
/** UTC, anchored to a server response and a monotonic clock, never a client-selected timezone. */
export function getDailyTarotDay() { return new Date(serverNow()).toISOString().slice(0, 10); }

const receiptKey = (owner: string, feature: DailyReceiptFeature, day: string) => `${owner}:${feature}:${day}`;
function isReceiptRow(row: unknown): row is DailyReceipt {
  return typeof row === "object" && row !== null && typeof (row as DailyReceipt).anonId === "string"
    && typeof (row as DailyReceipt).dailyKey === "string" && typeof (row as DailyReceipt).featureType === "string";
}
function readFallbackReceipts(): DailyReceipt[] {
  // A damaged row (null, a number, a half-written object) must not take Today down with it.
  try { const rows = JSON.parse(localStorage.getItem(FALLBACK_STORAGE_KEY) ?? "[]"); return Array.isArray(rows) ? rows.filter(isReceiptRow) : []; }
  catch { return []; }
}
export function getCachedDailyReceipt(feature: DailyReceiptFeature, options: ReceiptOptions = {}): DailyReceipt | null {
  const owner = options.anonId ?? getAnonId(); const day = options.dailyKey ?? (authoritativeFeatures.has(feature) ? getDailyTarotDay() : getLocalDateString());
  // Browser storage is a display cache, not proof of a server assignment. Revalidate on reload.
  if (authoritativeFeatures.has(feature)) return memory.get(receiptKey(owner, feature, day)) ?? null;
  return memory.get(receiptKey(owner, feature, day)) ?? readFallbackReceipts().find(row => row.anonId === owner && row.featureType === feature && row.dailyKey === day) ?? null;
}
/** Display only: an opened letter can survive a relaunch without authorizing a reveal or reward. */
export function getSavedOpenedDailyReceipt(feature: DailyReceiptFeature, options: ReceiptOptions = {}): DailyReceipt | null {
  const owner = options.anonId ?? getAnonId();
  const day = options.dailyKey ?? getDailyTarotDay();
  const receipt = readFallbackReceipts().find(row => row.anonId === owner && row.featureType === feature && row.dailyKey === day);
  if (!receipt || receipt.source !== "server" || receipt.syncStatus !== "synced" ||
      typeof receipt.id !== "string" || !receipt.id || typeof receipt.assignedCardId !== "string" || !receipt.assignedCardId ||
      !Number.isFinite(Date.parse(receipt.openedAt ?? "")) || !Number.isFinite(Date.parse(receipt.expiresAt))) return null;
  return { ...receipt, displayOnly: true };
}
async function authoritativeReceipt(featureType: DailyReceiptFeature, options: ReceiptOptions, open: boolean): Promise<DailyReceipt> {
  const owner = options.anonId ?? getAnonId();
  const key = `${receiptKey(owner, featureType, options.dailyKey ?? `current:${getDailyTarotDay()}`)}:${open ? "open" : "read"}`;
  const pending = requests.get(key); if (pending) return pending;
  activeDailyFeatures.add(featureType);
  const startedConnection = connectionGeneration;
  const work = (async () => {
    const request = () => apiFetch(apiUrl(open ? "/api/daily-receipts/open" : "/api/daily-receipts/get-or-create"), {
      method: open ? "PATCH" : "POST", headers: { "Content-Type": "application/json" }, signal: AbortSignal.timeout(10000),
      body: JSON.stringify({ featureType, ...(options.dailyKey ? { dailyKey: options.dailyKey } : {}) }),
    });
    const readResponse = async () => {
      const response = await request();
      if (!response.ok || response.headers?.get("content-type")?.includes("text/html")) {
        throw Object.assign(new Error("Daily reading unavailable"), { status: response.status, headers: response.headers });
      }
      return response;
    };
    let response;
    try { response = await readResponse(); }
    catch (error) {
      // An online event may have joined this still-pending offline read. Give all
      // its callers one fresh attempt; never automatically repeat a reveal.
      const status = (error as { status?: number } | null)?.status;
      if (open || startedConnection === connectionGeneration || owner !== getAnonId() ||
          (status && status >= 400 && status < 500)) throw error;
      response = await readResponse();
    }
    const server = await response.json() as DailyReceipt;
    if (owner !== getAnonId()) throw new Error("Daily reading owner changed");
    if (!validTime(server?.serverTime) || typeof server.id !== "string" || !server.id ||
        server.featureType !== featureType || typeof server.assignedCardId !== "string" || !server.assignedCardId.trim() ||
        !validTime(server.expiresAt) || (server.openedAt != null && !validTime(server.openedAt)) ||
        (server.historyExcluded !== undefined && typeof server.historyExcluded !== "boolean") ||
        (open && !server.openedAt)) {
      throw new Error("Invalid server daily reading");
    }
    const timestamp = Date.parse(server.serverTime);
    const today = new Date(timestamp).toISOString().slice(0, 10);
    const start = new Date(`${server.dailyKey}T00:00:00Z`);
    if (server.dailyKey !== (options.dailyKey ?? today) || server.dailyKey > today ||
        !Number.isFinite(start.getTime()) || start.toISOString().slice(0, 10) !== server.dailyKey) {
      throw new Error("Unexpected daily reading date");
    }
    if (!serverClock || timestamp >= serverClock.time) serverClock = { time: Math.max(timestamp, serverClock ? serverNow() : timestamp), received: performance.now() };
    const previous = memory.get(receiptKey(owner, featureType, server.dailyKey));
    // A slower assignment response cannot undo a completed open for this same receipt.
    return persist({ ...server, openedAt: server.openedAt ?? (previous?.id === server.id ? previous.openedAt : null),
      anonId: owner, source: "server", syncStatus: "synced" });
  })().finally(() => requests.delete(key));
  requests.set(key, work);
  return work;
}
function persist(receipt: DailyReceipt): DailyReceipt {
  const result = { ...receipt };
  const key = receiptKey(result.anonId, result.featureType, result.dailyKey);
  // A slower response from before a history clear cannot put this receipt back.
  if (memory.get(key)?.historyExcluded) result.historyExcluded = true;
  try {
    result.persistence = result.syncStatus === "synced" ? "synced" : "local";
    const stored = JSON.parse(localStorage.getItem(FALLBACK_STORAGE_KEY) ?? "[]");
    if (!Array.isArray(stored)) throw new Error("Unreadable daily receipts");
    const rows = stored.filter(row => !isReceiptRow(row) || receiptKey(row.anonId, row.featureType, row.dailyKey) !== key);
    const value = JSON.stringify([result, ...rows]);
    localStorage.setItem(FALLBACK_STORAGE_KEY, value);
    if (localStorage.getItem(FALLBACK_STORAGE_KEY) !== value) throw new Error("Daily receipt was not saved");
  } catch { result.persistence = result.syncStatus === "synced" ? "synced" : "memory"; }
  memory.set(key, result);
  window.dispatchEvent(new Event(FALLBACK_EVENT));
  return result;
}
function makeFallbackReceipt(featureType: DailyReceiptFeature, options: ReceiptOptions): DailyReceipt {
  const existing = getCachedDailyReceipt(featureType, options);
  if (existing) return existing;
  const owner = options.anonId ?? getAnonId(); const dailyKey = options.dailyKey ?? getLocalDateString();
  const expires = new Date(`${dailyKey}T12:00:00`); expires.setDate(expires.getDate() + 1); expires.setHours(0, 0, 0, 0);
  return persist({ anonymousDeviceId: owner, anonId: owner, dailyKey, featureType,
    assignedCardId: options.fallbackAssignedCardId ?? null, orientation: featureType === "daily-tarot" ? "upright" : null,
    assignedAt: new Date().toISOString(), expiresAt: expires.toISOString(), source: "local-fallback", syncStatus: "pending" });
}
function validTime(time: unknown): time is string {
  return typeof time === "string" && Number.isFinite(Date.parse(time));
}
function matchesReceipt(value: unknown, feature: DailyReceiptFeature, day: string): value is DailyReceipt {
  const receipt = value as Partial<DailyReceipt> | null;
  if (receipt?.featureType !== feature || receipt.dailyKey !== day) return false;
  if (!validTime(receipt.assignedAt) || !validTime(receipt.expiresAt) ||
      (receipt.openedAt != null && !validTime(receipt.openedAt))) return false;
  return feature === "energy-score" ? receipt.assignedCardId === null :
    typeof receipt.assignedCardId === "string" && receipt.assignedCardId.trim().length > 0;
}

export async function syncDailyReceipt(local: DailyReceipt): Promise<DailyReceipt> {
  if (authoritativeFeatures.has(local.featureType)) return authoritativeReceipt(local.featureType, { anonId: local.anonId, dailyKey: local.dailyKey }, false);
  if (!local.openedAt || local.syncStatus === "synced") return local;
  // Opening, returning to the room and reconnecting can all request the same sync.
  const key = receiptKey(local.anonId, local.featureType, local.dailyKey);
  const pending = requests.get(key);
  if (pending) return pending;
  const work = sendOpenedReceipt(local).finally(() => requests.delete(key));
  requests.set(key, work);
  return work;
}

async function sendOpenedReceipt(local: DailyReceipt): Promise<DailyReceipt> {
  try {
    const response = await apiFetch(apiUrl("/api/daily-receipts/sync"), {
      method: "POST", headers: { "Content-Type": "application/json" }, signal: AbortSignal.timeout(10000),
      body: JSON.stringify({ anonId: local.anonId, anonymousDeviceId: local.anonId, featureType: local.featureType,
        dailyKey: local.dailyKey, assignedCardId: local.assignedCardId, orientation: local.orientation, openedAt: local.openedAt }),
    });
    if (response.status === 409) return persist({ ...local, syncStatus: "conflict" });
    if (!response.ok) throw new Error("Sync unavailable");
    const server = await response.json() as DailyReceipt;
    if (!matchesReceipt(server, local.featureType, local.dailyKey) || !server.openedAt) throw new Error("Reveal was not confirmed");
    if (server.assignedCardId !== local.assignedCardId) return persist({ ...local, syncStatus: "conflict" });
    return persist({ ...server, anonId: local.anonId, source: "server", syncStatus: "synced" });
  } catch { return persist({ ...local, syncStatus: local.syncStatus === "conflict" ? "conflict" : "pending" }); }
}
export async function getOrCreateDailyReceipt(featureType: DailyReceiptFeature, options: ReceiptOptions = {}): Promise<DailyReceipt> {
  if (authoritativeFeatures.has(featureType)) return authoritativeReceipt(featureType, options, false);
  const owner = options.anonId ?? getAnonId(); const day = options.dailyKey ?? getLocalDateString();
  const local = getCachedDailyReceipt(featureType, { ...options, anonId: owner, dailyKey: day });
  if (local?.openedAt) return local.syncStatus === "synced" ? local : syncDailyReceipt(local);
  try {
    const response = await apiFetch(apiUrl("/api/daily-receipts/get-or-create"), {
      method: "POST", headers: { "Content-Type": "application/json" }, signal: AbortSignal.timeout(10000),
      body: JSON.stringify({ anonId: owner, anonymousDeviceId: owner, featureType, dailyKey: day }),
    });
    if (!response.ok) throw new Error("Unavailable");
    const server: unknown = await response.json();
    if (!matchesReceipt(server, featureType, day)) throw new Error("Invalid daily assignment");
    // Read the current lock after the last await. Decoding may outlast the reveal.
    const revealed = getCachedDailyReceipt(featureType, { anonId: owner, dailyKey: day });
    if (revealed?.openedAt) return revealed;
    return persist({ ...server, anonId: owner, source: "server", syncStatus: "synced" });
  } catch { return makeFallbackReceipt(featureType, { ...options, anonId: owner, dailyKey: day }); }
}
export async function openDailyReceipt(featureType: DailyReceiptFeature, options: ReceiptOptions = {}): Promise<DailyReceipt> {
  if (authoritativeFeatures.has(featureType)) return authoritativeReceipt(featureType, options, true);
  const owner = options.anonId ?? getAnonId(); const day = options.dailyKey ?? getLocalDateString();
  const key = receiptKey(owner, featureType, day);
  const pending = requests.get(key); if (pending) return pending;
  const receipt = makeFallbackReceipt(featureType, { ...options, anonId: owner, dailyKey: day });
  if (receipt.openedAt) return syncDailyReceipt(receipt);
  // Freeze the displayed identity synchronously, before any network operation.
  const opened = persist({ ...receipt, openedAt: receipt.openedAt ?? new Date().toISOString(), syncStatus: "pending" });
  return syncDailyReceipt(opened);
}
export async function syncPendingDailyReceipts() {
  const rows = new Map(readFallbackReceipts().map(row => [receiptKey(row.anonId, row.featureType, row.dailyKey), row]));
  for (const [key, row] of memory) rows.set(key, row);
  for (const row of rows.values()) if (!authoritativeFeatures.has(row.featureType) && row.anonId === getAnonId() && row.openedAt && row.syncStatus !== "synced") await syncDailyReceipt(row);
  await Promise.allSettled([...activeDailyFeatures].map(feature => getOrCreateDailyReceipt(feature)));
}
if (typeof window !== "undefined") window.addEventListener("online", () => {
  connectionGeneration++;
  void syncPendingDailyReceipts();
});

export function parseServerDailyKey(dailyKey: string): Date {
  return new Date(`${dailyKey}T12:00:00`);
}

export function subscribeToDailyReceiptFallbacks(onChange: () => void): () => void {
  window.addEventListener(FALLBACK_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(FALLBACK_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}
