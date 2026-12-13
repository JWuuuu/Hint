import { registerPlugin } from "@capacitor/core";
import type { HintLanguage } from "../i18n";
import { getAnonId, getLocalDateString } from "../identity";
import { getCachedDailyReceipt, getSavedOpenedDailyReceipt } from "../dailyReceipts";
import { getMobilePlatform } from "./runtime";

type Permission = "prompt" | "granted" | "denied";
type ReminderTime = { year: number; month: number; day: number; hour: number; minute: number };
type Preference = { enabled: boolean; time: string; offered: boolean };

const native = registerPlugin<{
  status(): Promise<{ permission: Permission }>;
  request(): Promise<{ permission: Permission }>;
  replace(options: { language: HintLanguage; dates: ReminderTime[] }): Promise<void>;
  settings(): Promise<void>;
}>("HintDailyReminder");

const key = (owner: string) => `hint_daily_reminder_v1:${owner}`;
const validTime = (time: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(time);
const defaults: Preference = { enabled: false, time: "09:00", offered: false };

export function reminderAvailable() {
  return getMobilePlatform() === "ios";
}

export function readReminder(owner = getAnonId()): Preference {
  try {
    const value = JSON.parse(localStorage.getItem(key(owner)) ?? "null");
    if (value && validTime(value.time)) {
      return { enabled: value.enabled === true, time: value.time, offered: value.offered === true };
    }
  } catch { /* No saved opt-in. */ }
  return defaults;
}

function save(owner: string, value: Preference) {
  const raw = JSON.stringify(value);
  localStorage.setItem(key(owner), raw);
  if (localStorage.getItem(key(owner)) !== raw) throw new Error("Could not save reminder");
}

// Called only after closing a fresh reveal, never by receipt restoration.
export function claimReminderOffer(owner: string) {
  if (!reminderAvailable() || getAnonId() !== owner) return false;
  const value = readReminder(owner);
  if (value.offered || value.enabled) return false;
  try { save(owner, { ...value, offered: true }); return true; }
  catch { return false; }
}

export function reminderDates(now: Date, time: string, opened: (day: string) => boolean) {
  const [hour, minute] = time.split(":").map(Number);
  const dates: ReminderTime[] = [];
  // Construct each wall time independently. A skipped 02:30 becomes 03:30
  // on spring-forward day only. A repeated hour gets one identifier.
  for (let offset = 0; offset <= 7 && dates.length < 7; offset++) {
    const at = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset, hour, minute);
    if (at <= now || opened(getLocalDateString(at))) continue;
    dates.push({ year: at.getFullYear(), month: at.getMonth() + 1, day: at.getDate(),
      hour: at.getHours(), minute: at.getMinutes() });
  }
  return dates;
}

export const reminderPermission = async () => (await native.status()).permission;
export const openReminderSettings = () => native.settings();

// A late foreground refresh must never undo an opt-out or today's open.
let pending = Promise.resolve();
export function refreshReminders(language: HintLanguage) {
  if (!reminderAvailable()) return Promise.resolve();
  const update = pending.then(async () => {
    const owner = getAnonId();
    const { enabled, time } = readReminder(owner);
    const allowed = enabled && await reminderPermission() === "granted";
    if (owner !== getAnonId()) return;
    const dates = allowed ? reminderDates(new Date(), time, dailyKey => {
      const options = { anonId: owner, dailyKey };
      return !!(getCachedDailyReceipt("daily-card", options)?.openedAt ||
        getSavedOpenedDailyReceipt("daily-card", options));
    }) : [];
    await native.replace({ language, dates });
  });
  pending = update.catch(() => {});
  return update;
}

export async function changeReminder(enabled: boolean, time: string, language: HintLanguage) {
  if (!validTime(time) || !reminderAvailable()) throw new Error("Invalid reminder");
  const owner = getAnonId();
  let permission = await reminderPermission();
  // Only the sheet's explicit confirmation may trigger the system prompt.
  if (enabled && permission === "prompt") permission = (await native.request()).permission;
  if (owner !== getAnonId()) throw new Error("Profile changed");
  const preference = { time, offered: true, enabled: enabled && permission === "granted" };
  save(owner, preference);
  try {
    await refreshReminders(language);
  } catch (error) {
    save(owner, { ...preference, enabled: false });
    await refreshReminders(language).catch(() => {});
    throw error;
  }
  return permission;
}
