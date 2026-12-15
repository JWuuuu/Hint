import { createRequestLifetime } from "./requestLifetime";

// A previous server reporting 9 of 9 still ignores historyDate.
const requiredMigrations = 10;
const historyHealthTimeout = 75_000;

export class ApiCompatibilityError extends Error {
  readonly status = 503;
  readonly data = { code: "API_UPDATE_REQUIRED" };

  constructor() {
    super("Hint could not confirm the server version. Please try again.");
  }
}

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
  if (!/^(POST|PATCH)$/i.test(method)) return;
  const target = new URL(url, "https://relative.invalid");
  const prefix = target.pathname.lastIndexOf("/api/");
  if (prefix === -1) return;
  const route = target.pathname.slice(prefix + 5).replace(/\/$/, "").toLowerCase();
  if (route !== "daily-pull" && route !== "daily-pull/history") return;

  const data = dailyBody(body);
  if (route === "daily-pull" && !("historyDate" in data)) return;
  if (!calendarDay(data.date) || !calendarDay(data.historyDate) || data.historyDate >= data.date) {
    throw new ApiCompatibilityError();
  }

  // A rollback after the probe must hit a missing route, never the old
  // handler that would silently apply a historical note to today's card.
  const api = target.pathname.slice(0, prefix) + "/api/";
  const base = url.startsWith("/") ? api : target.origin + api;
  const destination = base + "daily-pull/history" + target.search + target.hash;
  return checkHealth(base + "health", signal).then(() => destination);
}

function calendarDay(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const day = new Date(value);
  return Number.isFinite(day.getTime()) && day.toISOString().slice(0, 10) === value;
}

async function checkHealth(url: string, caller: AbortSignal) {
  caller.throwIfAborted();
  const deadline = new AbortController();
  // Give a sleeping host time to wake. Never retry the note itself.
  const timer = setTimeout(() => deadline.abort(), historyHealthTimeout);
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
