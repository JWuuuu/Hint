import { limitProfileHistory } from "./limitProfileHistory";
import { wasDailyHistoryCleared } from "../../lib/clearHistory";
import type { ReadingSummary } from "@workspace/api-client-react";
import { getAnonId, getLocalDateString } from "../../lib/identity";
import type { DailyPull } from "../home/types/home.types";

const STORAGE_KEY = "hint_local_daily_readings";
const UPDATED_EVENT = "hint:local-daily-readings-updated";

type StoredDailyReading = ReadingSummary & {
  anonId: string;
  source: "daily-pull";
  cardId?: string;
  keyword?: string;
};

export type DailyReadingMemory = {
  cardId?: string;
  cardName: string;
  createdAt: string;
};

function readStoredEntries(): unknown[] | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw === null) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : null;
  } catch { return null; }
}

function isDailyRow(row: unknown): row is StoredDailyReading {
  return typeof row === "object" && row !== null && "id" in row && typeof row.id === "string";
}

function readAll(): StoredDailyReading[] {
  return (readStoredEntries() ?? []).filter(isDailyRow);
}

function writeAll(readings: unknown[]): boolean {
  try {
    const value = JSON.stringify(readings);
    localStorage.setItem(STORAGE_KEY, value);
    if (localStorage.getItem(STORAGE_KEY) !== value) return false;
    window.dispatchEvent(new Event(UPDATED_EVENT));
    return true;
  } catch {
    return false;
  }
}

export function saveLocalDailyReading(pull: DailyPull, createdAt = new Date()): ReadingSummary | null {
  const anonId = getAnonId();
  const today = getLocalDateString(createdAt);
  const reading: StoredDailyReading = {
    id: `daily-${today}`,
    anonId,
    source: "daily-pull",
    cardId: pull.cardId,
    cardName: pull.cardName,
    keyword: pull.keyword,
    whisper: pull.whisper,
    spreadType: "daily-pull",
    question: "Tonight's daily card",
    territory: "daily",
    createdAt: createdAt.toISOString(),
  };

  const existing = readStoredEntries();
  if (!existing) return null;
  const withoutToday = existing.filter(
    (item) => !(isDailyRow(item) && item.anonId === anonId && item.id === reading.id),
  );
  if (wasDailyHistoryCleared(anonId, today)) return null;
  return writeAll(limitProfileHistory([reading, ...withoutToday], anonId, 2000)) ? reading : null;
}

export function listLocalDailyReadings(anonId = getAnonId()): StoredDailyReading[] {
  return readAll()
    .filter((reading) => reading.anonId === anonId)
    .sort(
      (a, b) =>
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    );
}

export function listLocalDailyReadingMemory(anonId = getAnonId()): DailyReadingMemory[] {
  return readAll()
    .filter((reading) => reading.anonId === anonId)
    .sort(
      (a, b) =>
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    )
    .map((reading) => ({
      cardId: reading.cardId,
      cardName: reading.cardName,
      createdAt: reading.createdAt,
    }));
}

export function getLocalDailyReading(id: string, anonId = getAnonId()): ReadingSummary | null {
  return readAll().find((reading) => reading.anonId === anonId && reading.id === id) ?? null;
}

export function getLocalDailyReadingForDate(date = new Date(), anonId = getAnonId()): ReadingSummary | null {
  return getLocalDailyReading(`daily-${getLocalDateString(date)}`, anonId);
}

export function getLocalDailyReadingForDateKey(dateKey: string, anonId = getAnonId()): ReadingSummary | null {
  return getLocalDailyReading(`daily-${dateKey}`, anonId);
}

export function subscribeToLocalDailyReadings(onChange: () => void): () => void {
  window.addEventListener(UPDATED_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(UPDATED_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}
