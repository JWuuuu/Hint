import { useCallback, useMemo, useSyncExternalStore } from "react";

/**
 * A person's choice about sharing with the services that write readings
 * (OpenAI) and calculate charts (AstrologyAPI). Hint asks once on a device,
 * before anything is sent to them, and Profile shows the choice so it can be
 * changed. A withdrawal is recorded, not erased, so the choice is never a guess.
 */
const KEY = "hint_service_consent_v1";
const CHANGED = "hint:service-consent-changed";
/** Raise this when the services, or what they receive, change: Hint then asks again. */
export const SERVICE_CONSENT_VERSION = 1;

export type ServiceConsent = { version: number; granted: boolean; at: string };

/** The newest choice when this device could not save it. */
let unsaved: string | null = null;

function parse(raw: string | null): ServiceConsent | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as Partial<ServiceConsent> | null;
    return value && typeof value.version === "number" && typeof value.granted === "boolean" && typeof value.at === "string"
      ? { version: value.version, granted: value.granted, at: value.at } : null;
  } catch { return null; }
}

function snapshot(): string | null {
  if (unsaved !== null) return unsaved;
  try { return window.localStorage.getItem(KEY); } catch { return null; }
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
  try { window.localStorage.setItem(KEY, raw); unsaved = null; }
  catch { unsaved = raw; }
  window.dispatchEvent(new Event(CHANGED));
  return consent;
}

/** Profile stays open without permission: it is where the choice, and saved history, are managed. */
const OPEN_WITHOUT_PERMISSION = new Set(["/app/profile", "/app/profile/settings", "/app/me", "/app/settings"]);

/** Whether the permission page stands in for the page at this address. */
export function permissionPageOwns(path: string, granted: boolean): boolean {
  const page = (path.split(/[?#]/, 1)[0] ?? "").replace(/\/+$/, "");
  return !granted && !OPEN_WITHOUT_PERMISSION.has(page);
}

export function subscribeServiceConsent(listener: () => void): () => void {
  const onStorage = (event: StorageEvent) => { if (event.key === null || event.key === KEY) listener(); };
  window.addEventListener(CHANGED, listener);
  window.addEventListener("storage", onStorage);
  return () => { window.removeEventListener(CHANGED, listener); window.removeEventListener("storage", onStorage); };
}

export function useServiceConsent() {
  const raw = useSyncExternalStore(subscribeServiceConsent, snapshot, () => null);
  const consent = useMemo(() => parse(raw), [raw]);
  const allow = useCallback(() => { setServiceConsent(true); }, []);
  const withdraw = useCallback(() => { setServiceConsent(false); }, []);
  return { consent, granted: Boolean(consent?.granted && consent.version === SERVICE_CONSENT_VERSION), allow, withdraw };
}
