// Shared maths for the live voice bar. Every capture route reports loudness as a
// level from 0 (silence) to 1 (very loud), so the bar and the silence timer read
// the same number whether it came from the iPhone recogniser or a web recording.

/** At or below this level the microphone is hearing the room, not a voice. */
export const QUIET_LEVEL = 0.25;
const FLOOR_DB = -50, CEILING_DB = -10;

/** Root-mean-square sample amplitude (0..1) to a 0..1 level on a decibel scale. */
export function levelFromRms(rms: number): number {
  if (!Number.isFinite(rms) || rms <= 0) return 0;
  const decibels = 20 * Math.log10(rms);
  return Math.min(1, Math.max(0, (decibels - FLOOR_DB) / (CEILING_DB - FLOOR_DB)));
}

export const isSpeechLevel = (level: number) => level > QUIET_LEVEL;

/** Appends a sample, clamped to 0..1, keeping only the newest `limit`. */
export function pushLevel(history: readonly number[], level: number, limit: number): number[] {
  const sample = Number.isFinite(level) ? Math.min(1, Math.max(0, level)) : 0;
  return [...history, sample].slice(-limit);
}

/** Height in px of one mark: a 3 px dot while quiet, a bar up to `max` for speech. */
export function barHeight(level: number, max: number): number {
  const dot = 3;
  if (!isSpeechLevel(level)) return dot;
  const strength = (Math.min(1, level) - QUIET_LEVEL) / (1 - QUIET_LEVEL);
  return Math.round(dot + 3 + strength * (max - dot - 3));
}
