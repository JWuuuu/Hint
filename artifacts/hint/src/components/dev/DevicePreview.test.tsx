/** @vitest-environment jsdom */
import { afterEach, expect, it, vi } from "vitest";
import { shouldShowDevicePreview } from "./DevicePreview";
const native = vi.hoisted(() => ({ value: false }));
vi.mock("../../lib/mobile/runtime", () => ({ isNativeShell: () => native.value }));
afterEach(() => { native.value = false; vi.unstubAllEnvs(); sessionStorage.clear(); window.history.replaceState({}, "", "/"); });
it("allows an explicit production phone frame while keeping embedded pages unwrapped", () => {
  vi.stubEnv("DEV", false);
  window.history.replaceState({}, "", "/app?hintPreview=frame");
  expect(shouldShowDevicePreview()).toBe(true);
  window.history.replaceState({}, "", "/app?hintPreview=embedded");
  expect(shouldShowDevicePreview()).toBe(false);
  window.history.replaceState({}, "", "/app");
  expect(shouldShowDevicePreview()).toBe(false);
});
it("never places a simulated phone around the native app", () => {
  native.value = true;
  window.history.replaceState({}, "", "/app?hintPreview=frame");
  expect(shouldShowDevicePreview()).toBe(false);
});
it("keeps an embedded tab embedded after the app drops the query and the page reloads", () => {
  vi.stubEnv("DEV", true);
  window.history.replaceState({}, "", "/app/me?hintPreview=embedded");
  expect(shouldShowDevicePreview()).toBe(false);
  // The app redirects to /app/profile without the query; a reload of that page must stay unwrapped.
  window.history.replaceState({}, "", "/app/profile/settings");
  expect(shouldShowDevicePreview()).toBe(false);
  // Asking for the frame again in the same tab brings it back.
  window.history.replaceState({}, "", "/app?hintPreview=frame");
  expect(shouldShowDevicePreview()).toBe(true);
  window.history.replaceState({}, "", "/app");
  expect(shouldShowDevicePreview()).toBe(true);
});
