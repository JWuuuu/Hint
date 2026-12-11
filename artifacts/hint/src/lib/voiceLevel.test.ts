import { expect, it } from "vitest";
import { QUIET_LEVEL, barHeight, isSpeechLevel, levelFromRms, pushLevel } from "./voiceLevel";

it("maps microphone loudness to 0..1 on a decibel scale", () => {
  expect(levelFromRms(0)).toBe(0);
  expect(levelFromRms(Number.NaN)).toBe(0);
  expect(levelFromRms(-1)).toBe(0);
  expect(levelFromRms(0.0001)).toBe(0); // far below a whisper
  expect(levelFromRms(1)).toBe(1); // clipping
  const quiet = levelFromRms(0.01), speech = levelFromRms(0.08), loud = levelFromRms(0.3);
  expect(quiet).toBeGreaterThan(0);
  expect(quiet).toBeLessThan(speech);
  expect(speech).toBeLessThan(loud);
  expect(loud).toBeLessThanOrEqual(1);
});

it("treats room noise as quiet and a normal voice as speech", () => {
  expect(isSpeechLevel(levelFromRms(0.004))).toBe(false);
  expect(isSpeechLevel(levelFromRms(0.05))).toBe(true);
  expect(isSpeechLevel(QUIET_LEVEL)).toBe(false);
});

it("keeps the newest samples and drops the oldest past the limit", () => {
  let history: number[] = [];
  for (const level of [0.1, 0.2, 0.3, 0.4]) history = pushLevel(history, level, 3);
  expect(history).toEqual([0.2, 0.3, 0.4]);
  expect(pushLevel(history, 7, 3).at(-1)).toBe(1);
  expect(pushLevel(history, Number.NaN, 3).at(-1)).toBe(0);
});

it("draws quiet as a dot and speech as a bar that grows with loudness", () => {
  const dot = barHeight(0, 28), edge = barHeight(QUIET_LEVEL, 28), mid = barHeight(0.5, 28), full = barHeight(1, 28);
  expect(dot).toBe(3);
  expect(edge).toBe(3);
  expect(mid).toBeGreaterThan(6);
  expect(mid).toBeLessThan(full);
  expect(full).toBe(28);
});
