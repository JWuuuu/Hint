import { getLocalDateString } from "./identity";

export function countReadingDays(values: string[], firstDay: string, lastDay: string): number {
  const days = new Set<string>();
  for (const value of values) {
    if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}($|T)/.test(value)) continue;
    // Daily assignments already have a calendar day. Only timestamps
    // from readings should be converted into the reader's local time.
    const date = value.slice(0, 10);
    const midnight = new Date(date);
    if (!Number.isFinite(midnight.getTime()) || midnight.toISOString().slice(0, 10) !== date) continue;
    const instant = value === date ? midnight : new Date(value);
    if (!Number.isFinite(instant.getTime())) continue;
    const day = value === date ? date : getLocalDateString(instant);
    if (day >= firstDay && day <= lastDay) days.add(day);
  }
  return days.size;
}
