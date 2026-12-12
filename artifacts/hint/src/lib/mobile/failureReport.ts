import { registerPlugin } from "@capacitor/core";
import { useLayoutEffect } from "react";
import type { HintLanguage } from "../i18n";

const routes = [
  ["/", "today"], ["/daily", "daily"], ["/tarot", "tarot"], ["/ask", "ask"],
  ["/astrology", "astrology"], ["/readings", "history"], ["/profile", "profile"],
  ["/profile/settings", "settings"], ["/settings", "settings"], ["/rooms", "rooms"],
  ["/animal-tarot", "animalTarot"], ["/compatibility", "compatibility"], ["/dream", "dream"],
  ["/journal", "journal"], ["/login", "login"], ["/signup", "login"],
  ["PrivacyPolicyView", "privacy"], ["TermsView", "terms"], ["ContactView", "support"],
  ["DisclaimerView", "disclaimer"], ["AboutView", "about"],
] as const;
const routeNames = new Map<string, typeof routes[number][1]>(routes);

type Screen = typeof routes[number][1];
type FailureScreen = Screen | "letter" | "storage" | "services" | "editProfile" | "onboarding" | "tester" | "consent" | "recovery" | "other";
type FailureCode = "APP_ERROR" | "PROMISE_ERROR" | "ROOM_ERROR" | "STARTUP_ERROR" | "CONNECTION_ERROR" |
  "STORAGE_ERROR" | "REQUEST_FAILED" | "REQUEST_TIMEOUT" | "ACCESS_DENIED" | "RATE_LIMITED" | "SERVER_ERROR";

const report = registerPlugin<{
  setScreen(options: { screen: FailureScreen }): Promise<void>;
  record(options: { code: FailureCode }): Promise<void>;
  takeCrash(): Promise<{ crashed: boolean }>;
  copyReport(options: { language: HintLanguage }): Promise<void>;
}>("HintFailureReport");

export function hasFailureReport() {
  return typeof window !== "undefined" && window.Capacitor?.getPlatform?.() === "ios";
}

// ProductRouter passes paths relative to /app. Never send a route, even for a
// saved letter, an invite link, or a screen we do not yet recognize.
export function failureScreen(route: string): FailureScreen {
  const path = route.split(/[?#]/, 1)[0]!;
  if (path.startsWith("/readings/")) return "letter";
  if (path.startsWith("/tarot/")) return "tarot";
  if (path.startsWith("/animal-tarot/")) return "animalTarot";
  if (path.startsWith("/compatibility/")) return "compatibility";
  return routeNames.get(path) ?? "other";
}

export function useFailureScreen(screen: FailureScreen) {
  useLayoutEffect(() => {
    if (hasFailureReport()) void report.setScreen({ screen }).catch(() => {});
  }, [screen]);
}

export function ReportScreen({ name }: { name: FailureScreen }) {
  useFailureScreen(name);
  return null;
}

export function recordFailure(code: FailureCode) {
  if (hasFailureReport()) void report.record({ code }).catch(() => {});
}

export function recordRequestFailure(status: number | "timeout" | "network") {
  if (status === "timeout") return recordFailure("REQUEST_TIMEOUT");
  if (status === 401 || status === 403) return recordFailure("ACCESS_DENIED");
  if (status === 429) return recordFailure("RATE_LIMITED");
  if (typeof status === "number" && status >= 500) return recordFailure("SERVER_ERROR");
  recordFailure("REQUEST_FAILED");
}

function onError() { recordFailure("APP_ERROR"); }
function onRejection() { recordFailure("PROMISE_ERROR"); }

export function startFailureReport() {
  if (!hasFailureReport()) return;
  window.addEventListener("error", onError);
  window.addEventListener("unhandledrejection", onRejection);
}

export async function takePreviousCrash() {
  if (!hasFailureReport()) return false;
  try { return (await report.takeCrash()).crashed === true; }
  catch { return false; }
}

export async function copyFailureReport(language: HintLanguage) {
  await report.copyReport({ language });
}
