// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  SERVICE_CONSENT_VERSION, readServiceConsent, serviceConsentGranted, setServiceConsent, subscribeServiceConsent,
  permissionPageOwns,
} from "./serviceConsent";

const KEY = "hint_service_consent_v1";
beforeEach(() => { window.localStorage.clear(); });
afterEach(() => { vi.restoreAllMocks(); window.localStorage.clear(); setServiceConsent(false); window.localStorage.clear(); });

it("has no permission until the person gives one", () => {
  expect(readServiceConsent()).toBeNull();
  expect(serviceConsentGranted()).toBe(false);
});

it("keeps an allowed choice with its date across a fresh read", () => {
  setServiceConsent(true, new Date("2026-12-06T18:00:00Z"));
  expect(serviceConsentGranted()).toBe(true);
  expect(JSON.parse(window.localStorage.getItem(KEY)!)).toEqual({ version: SERVICE_CONSENT_VERSION, granted: true, at: "2026-12-06T18:00:00.000Z" });
});

it("records a withdrawal instead of forgetting the choice", () => {
  setServiceConsent(true);
  setServiceConsent(false, new Date("2026-12-07T09:00:00Z"));
  expect(serviceConsentGranted()).toBe(false);
  expect(readServiceConsent()).toEqual({ version: SERVICE_CONSENT_VERSION, granted: false, at: "2026-12-07T09:00:00.000Z" });
});

it("asks again when the saved permission was for an earlier version", () => {
  window.localStorage.setItem(KEY, JSON.stringify({ version: SERVICE_CONSENT_VERSION - 1, granted: true, at: "2026-01-01T00:00:00.000Z" }));
  expect(serviceConsentGranted()).toBe(false);
});

it("treats a damaged record as no permission", () => {
  for (const raw of ["{", "null", "true", JSON.stringify({ granted: "yes" }), JSON.stringify({ version: 1, granted: true })]) {
    window.localStorage.setItem(KEY, raw);
    expect(serviceConsentGranted(), raw).toBe(false);
  }
});

it("holds the choice for this session when the device cannot save it", () => {
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new DOMException("full", "QuotaExceededError"); });
  setServiceConsent(true);
  expect(serviceConsentGranted()).toBe(true);
  setServiceConsent(false);
  expect(serviceConsentGranted()).toBe(false);
});

it("tells listeners when the choice changes, and stops after they leave", () => {
  const listener = vi.fn();
  const stop = subscribeServiceConsent(listener);
  setServiceConsent(true);
  expect(listener).toHaveBeenCalledTimes(1);
  stop();
  setServiceConsent(false);
  expect(listener).toHaveBeenCalledTimes(1);
});

it("keeps the Settings page open without permission, where the choice is made", () => {
  expect(permissionPageOwns("/app/profile/settings", false)).toBe(false);
  expect(permissionPageOwns("/app/profile/settings?from=help", false)).toBe(false);
  expect(permissionPageOwns("/app/profile/other", false)).toBe(true);
});

it("keeps a withdrawal after a restart even when the device cannot save the new choice", async () => {
  setServiceConsent(true);
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new DOMException("full", "QuotaExceededError"); });
  setServiceConsent(false);
  expect(serviceConsentGranted()).toBe(false);
  // A restart reads only what the device kept.
  vi.resetModules();
  const restarted = await import("./serviceConsent");
  expect(restarted.serviceConsentGranted()).toBe(false);
});

it("lets the old sign-in addresses go on to Profile without asking", () => {
  for (const path of ["/app/login", "/app/signup", "/app/login?next=x"]) expect(permissionPageOwns(path, false), path).toBe(false);
})


it("removes the old permission when storage silently ignores a withdrawal", async () => {
  setServiceConsent(true);
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {});
  setServiceConsent(false);
  expect(serviceConsentGranted()).toBe(false);
  expect(localStorage.getItem(KEY)).toBeNull();
  vi.resetModules();
  expect((await import("./serviceConsent")).serviceConsentGranted()).toBe(false);
});

it("does not let a temporary yes override a newer withdrawal from another tab", () => {
  const write = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw Error("full"); });
  setServiceConsent(true);
  expect(serviceConsentGranted()).toBe(true);
  write.mockRestore();
  localStorage.setItem(KEY, JSON.stringify({ version: SERVICE_CONSENT_VERSION, granted: false, at: new Date().toISOString() }));
  expect(serviceConsentGranted()).toBe(false);
});
