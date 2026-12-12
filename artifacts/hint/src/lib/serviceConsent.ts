import { profileGeneration } from "./identity";
import { useCallback, useMemo, useSyncExternalStore } from "react";

/**
 * A person's choice about sharing with the services that write readings
 * (OpenAI) and calculate charts (AstrologyAPI). Hint asks each local reader,
 * before anything is sent to them, and Profile shows the choice so it can be
 * changed. A withdrawal is recorded, not erased, so the choice is never a guess.
 */
const KEY = "hint_service_consent_v1";
const CHANGED = "hint:service-consent-changed";
/** Raise this when the services, or what they receive, change: Hint then asks again. */
export const SERVICE_CONSENT_VERSION = 1;

export type ServiceConsent = { version: number; granted: boolean; at: string };

/** The newest choice when this device could not save it. */
let unsaved: { raw: string; generation: string | null; granted: boolean; stored: string | null } | null = null;

function storedConsent() {
  try { return window.localStorage.getItem(KEY); } catch { return null; }
}

function parse(raw: string | null): ServiceConsent | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as Partial<ServiceConsent> | null;
    return value && typeof value.version === "number" && typeof value.granted === "boolean" && typeof value.at === "string"
      ? { version: value.version, granted: value.granted, at: value.at } : null;
  } catch { return null; }
}

function snapshot(): string | null {
  const stored = storedConsent();
  if (unsaved && unsaved.generation === profileGeneration()) {
    // A queued request can resume before the other tab's storage event arrives.
    if (!unsaved.granted || stored === unsaved.stored) return unsaved.raw;
    unsaved = null;
  }
  return stored;
}

export function readServiceConsent(): ServiceConsent | null {
  return parse(snapshot());
}

export function serviceConsentGranted(): boolean {
  const consent = readServiceConsent();
  return Boolean(consent?.granted && consent.version === SERVICE_CONSENT_VERSION);
}

export function setServiceConsent(granted: boolean, now = new Date()): ServiceConsent {
  const consent: ServiceConsent = { version: SERVICE_CONSENT_VERSION, granted, at: now.toISOString() };
  const raw = JSON.stringify(consent);
  try { window.localStorage.setItem(KEY, raw); } catch { /* Verify below even if the write returned normally. */ }
  const stored = storedConsent();
  unsaved = stored === raw ? null : { raw, generation: profileGeneration(), granted, stored };
  if (unsaved && !granted) {
    // Removal needs no extra quota. On restart, ask again instead of using an older yes.
    try { window.localStorage.removeItem(KEY); } catch { /* Keep the withdrawal in memory. */ }
  }
  window.dispatchEvent(new Event(CHANGED));
  return consent;
}

/** Profile stays open without permission: it is where the choice, and saved history, are managed. */
// The old sign-in addresses only lead on to Profile in builds, so they stay open too.
const OPEN_WITHOUT_PERMISSION = new Set(["/app/profile", "/app/profile/settings", "/app/me", "/app/settings", "/app/login", "/app/signup"]);

/** Whether the permission page stands in for the page at this address. */
export function permissionPageOwns(path: string, granted: boolean): boolean {
  const page = (path.split(/[?#]/, 1)[0] ?? "").replace(/\/+$/, "");
  return !granted && !OPEN_WITHOUT_PERMISSION.has(page);
}

export class ServiceConsentRequiredError extends Error {
  constructor() { super("Sharing with the reading and chart services is turned off."); this.name = "ServiceConsentRequiredError"; }
}

/** The server routes that pass what a person wrote, said or was born with to OpenAI or AstrologyAPI. */
const SERVICE_ROUTE = /\/api\/(?:tarot|hint|speech|transcribe|astro|astrology|ai)(?:\/|$)|\/api\/compatibility\/invite(?:\/[^/]+\/complete)?$/;

export function sendsToServices(url: string, method = "GET"): boolean {
  if (/^(?:GET|HEAD|OPTIONS)$/i.test(method)) return false;
  let path: string;
  try { path = new URL(url, "https://hint.invalid").pathname; } catch { return true; }
  return SERVICE_ROUTE.test(path.replace(/\/+$/, ""));
}

/**
 * Checked when a request is about to be sent, not when it was asked for, so a question queued
 * before a withdrawal (offline, or after its page closed) is not sent after it.
 */
export function assertServiceRequestAllowed(url: string, method = "GET"): void {
  if (sendsToServices(url, method) && !serviceConsentGranted()) throw new ServiceConsentRequiredError();
}

export function subscribeServiceConsent(listener: () => void): () => void {
  const onStorage = (event: StorageEvent) => { if (event.key === null || event.key === KEY) listener(); };
  window.addEventListener("hint:identity-changed", listener);
  window.addEventListener(CHANGED, listener);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener("hint:identity-changed", listener);
    window.removeEventListener(CHANGED, listener);
    window.removeEventListener("storage", onStorage);
  };
}

export function useServiceConsent() {
  const raw = useSyncExternalStore(subscribeServiceConsent, snapshot, () => null);
  const consent = useMemo(() => parse(raw), [raw]);
  const allow = useCallback(() => { setServiceConsent(true); }, []);
  const withdraw = useCallback(() => { setServiceConsent(false); }, []);
  return { consent, granted: Boolean(consent?.granted && consent.version === SERVICE_CONSENT_VERSION), allow, withdraw };
}
