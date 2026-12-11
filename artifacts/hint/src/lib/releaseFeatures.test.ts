import { afterEach, expect, it, vi } from "vitest";
import { closedRoomsShown, profileAccessEnabled, roomClosed } from "./releaseFeatures";

afterEach(() => { vi.unstubAllEnvs(); });

it("leaves the local sign-in preview out unless a build asks for it", () => {
  vi.stubEnv("VITE_HINT_SHOW_PROFILE_ACCESS", undefined);
  expect(profileAccessEnabled()).toBe(false);
  vi.stubEnv("VITE_HINT_SHOW_PROFILE_ACCESS", "0");
  expect(profileAccessEnabled()).toBe(false);
  vi.stubEnv("VITE_HINT_SHOW_PROFILE_ACCESS", "1");
  expect(profileAccessEnabled()).toBe(true);
});

it("does not turn the preview on just because the build is a development one", () => {
  vi.stubEnv("VITE_HINT_SHOW_PROFILE_ACCESS", undefined);
  vi.stubEnv("DEV", true);
  expect(profileAccessEnabled()).toBe(false);
});

it("closes Collection and Personalities unless a build asks for them", () => {
  vi.stubEnv("VITE_HINT_SHOW_CLOSED_ROOMS", undefined);
  expect(closedRoomsShown()).toBe(false);
  for (const path of ["/app/collection", "/collection", "/app/collection?hintPreview=embedded", "/app/personalities", "/personalities/result#top"]) {
    expect(roomClosed(path), path).toBe(true);
  }
  vi.stubEnv("VITE_HINT_SHOW_CLOSED_ROOMS", "1");
  expect(roomClosed("/app/collection")).toBe(false);
  expect(roomClosed("/app/personalities")).toBe(false);
});

it("leaves every other room open", () => {
  vi.stubEnv("VITE_HINT_SHOW_CLOSED_ROOMS", undefined);
  for (const path of [undefined, "", "/", "/app", "/app/", "/app/tarot", "/app/astrology", "/app/readings/collection", "/app/profile", "/app/ask", "/app/daily", "/apps/collection"]) {
    expect(roomClosed(path), String(path)).toBe(false);
  }
});
