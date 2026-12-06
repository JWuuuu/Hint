import { afterEach, expect, it, vi } from "vitest";
import { profileAccessEnabled } from "./releaseFeatures";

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
