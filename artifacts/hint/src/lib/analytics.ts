import { getAnonId } from "./identity";

export type AnalyticsEventName =
  | "app_opened"
  | "daily_card_pulled"
  | "reading_completed"
  | "follow_up_sent"
  | "paywall_viewed"
  | "reading_saved";

type AnalyticsProperties = Record<
  string,
  string | number | boolean | null | undefined
>;

type PostHogLike = {
  capture: (event: string, properties?: AnalyticsProperties) => void;
  identify?: (distinctId: string) => void;
};

declare global {
  interface Window {
    posthog?: PostHogLike;
  }
}

const publicPaths = new Set([
  "/", "/privacy", "/terms", "/disclaimer", "/contact", "/about", "/download",
  "/app", "/app/daily", "/app/tarot", "/app/animal-tarot", "/app/astrology",
  "/app/collection", "/app/profile", "/app/profile/settings", "/app/ask",
  "/app/rooms", "/app/readings", "/app/compatibility", "/app/dream",
  "/app/journal", "/app/personalities",
]);

export function trackEvent(
  event: AnalyticsEventName,
  properties: AnalyticsProperties = {},
): void {
  try {
    // Collectors can attach the current URL themselves. Skip private links
    // before even identifying the reader, including on a cold launch.
    const { pathname, search, hash } = window.location;
    const base = import.meta.env.BASE_URL.replace(/\/$/, "");
    const path = base && pathname.startsWith(`${base}/`) ? pathname.slice(base.length) : pathname;
    if (search || hash || !publicPaths.has(path)) return;

    const payload = {
      ...properties,
      anonId: getAnonId(),
      path,
      ...(event === "app_opened" ? { route: path } : {}),
      timestamp: new Date().toISOString(),
    };

    if (window.posthog) {
      window.posthog.identify?.(payload.anonId);
      window.posthog.capture(event, payload);
      return;
    }

    if (import.meta.env.DEV) {
      console.info("[analytics]", event, payload);
    }
  } catch {
    // Analytics must never interrupt the reading flow.
  }
}
