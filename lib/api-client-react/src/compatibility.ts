import { createRequestLifetime } from "./requestLifetime";

// Pin the contract in this app. A previous server reporting 9 of 9 is still too old.
const requiredMigrations = 10;

export class ApiCompatibilityError extends Error {
  readonly status = 503;
  readonly data = { code: "API_UPDATE_REQUIRED" };

  constructor() {
    super("Hint could not confirm the server version. Please try again.");
  }
}

const guarded = new Set([
  "POST device-sessions", "DELETE device-session", "POST device-recovery",
  "GET device-session/recovery", "POST device-session/recovery",
  "POST hint/chat", "POST tarot/reading", "POST tarot/chat", "POST tarot/structured-reading",
  "POST tarot/spread-recommendation", "POST speech", "POST speech/transcription", "POST transcribe",
  "POST astro/geo-details", "POST astro/timezone", "POST astro/natal", "POST astro/transits",
  "POST astro/synastry", "POST astrology/birth-chart", "POST astrology/recalculate-chart",
  "POST ai/astro-interpretation", "GET visual/nasa/apod",
]);

function dailyBody(body?: BodyInit | null) {
  // Both app transports serialize Daily JSON before calling this guard. Never
  // guess at the date of an uninspectable body (e.g. a Request stream).
  if (typeof body === "string") {
    try {
      const value = JSON.parse(body);
      if (value && typeof value === "object" && !Array.isArray(value)) return value;
    } catch { /* Unreadable requests stay on the phone. */ }
  }
  throw new ApiCompatibilityError();
}

export function apiPreflight(url: string, method: string, body: BodyInit | null | undefined, signal: AbortSignal) {
  const target = new URL(url, "https://relative.invalid");
  const prefix = target.pathname.lastIndexOf("/api/");
  if (prefix === -1) return;
  const route = target.pathname.slice(prefix + 5).replace(/\/$/, "").toLowerCase();
  const key = method.toUpperCase() + " " + route;
  let destination = url;
  if (/^(POST|PATCH) daily-pull(\/history)?$/.test(key)) {
    const data = dailyBody(body);
    if ("historyDate" in data || route.endsWith("/history")) {
      if (!data.date || !data.historyDate || data.historyDate >= data.date) throw new ApiCompatibilityError();
      // If the server rolls back between health and PATCH, an older handler
      // would ignore historyDate and save today's note. It cannot match this path.
      destination = url.replace(/\/daily-pull\/?(?=[?#]|$)/i, "/daily-pull/history");
    }
  } else if (/^(POST daily-receipts\/(get-or-create|sync)|PATCH daily-receipts\/open)$/.test(key)) {
    const { featureType } = dailyBody(body);
    if (featureType !== "daily-card" && featureType !== "daily-tarot") return;
  } else if (!guarded.has(key) && !/^POST compatibility\/invite\/[^/]+\/complete$/.test(key)) {
    return;
  }

  // Keep the configured API prefix but never forward invite tokens, queries,
  // cookies, referrers, authorization headers or request bodies to the probe.
  target.search = target.hash = "";
  target.pathname = target.pathname.slice(0, prefix) + "/api/health";
  const health = url.startsWith("/") ? target.pathname : target.href;
  return checkHealth(health, signal).then(() => destination);
}

async function checkHealth(url: string, caller: AbortSignal) {
  caller.throwIfAborted();
  const deadline = new AbortController();
  const timer = setTimeout(() => deadline.abort(), 4000);
  const lifetime = createRequestLifetime(caller, deadline.signal);
  try {
    // A successful read must never authorize a later save or queued edit.
    const response = await lifetime.waitFor(fetch(url, {
      method: "GET", cache: "no-store", credentials: "omit", redirect: "error",
      referrerPolicy: "no-referrer", signal: lifetime.signal,
    }));
    if (response.status !== 200 || response.redirected ||
        !/^application\/json\b/i.test(response.headers.get("content-type") ?? "")) throw new ApiCompatibilityError();
    const health = await lifetime.waitFor(response.json());
    if (health?.status !== "ready" || health.migrationCount !== requiredMigrations ||
        health.expectedMigrationCount !== requiredMigrations) throw new ApiCompatibilityError();
  } catch {
    caller.throwIfAborted();
    throw new ApiCompatibilityError();
  } finally {
    clearTimeout(timer);
    lifetime.dispose();
  }
}
