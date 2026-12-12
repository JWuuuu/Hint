import { AsyncLocalStorage } from "node:async_hooks";
import { randomUUID } from "node:crypto";
import type { RequestHandler } from "express";

declare global { namespace Express { interface Request { requestId?: string } } }

const requestIds = new AsyncLocalStorage<string>();
export function currentRequestId() {
  return requestIds.getStore();
}

export function safeRequestPath(value: string | undefined) {
  let path = value?.split("?")[0] ?? "/";
  try { path = decodeURIComponent(path); } catch { return "[invalid-path]"; }
  return path.replace(/\/compatibility\/invite\/[^/]+/gi, "/compatibility/invite/[token]");
}

function publicText(value: unknown) {
  if (typeof value !== "string" || /[\r\n]/.test(value)) return undefined;
  return value;
}

// Error objects can include stack traces, database details or provider responses.
// Only forward fields the app uses for errors, crisis support and readiness.
function errorBody(payload: unknown, status: number, requestId: string) {
  const data = payload && typeof payload === "object" ? payload as Record<string, unknown> : {};
  const result: Record<string, unknown> = {
    error: publicText(data.error) ?? "The request could not be completed.",
    code: typeof data.code === "string" && /^[A-Z][A-Z0-9_]{0,63}$/.test(data.code) ? data.code : `HTTP_${status}`,
    requestId,
  };
  if (typeof data.retryable === "boolean") result.retryable = data.retryable;
  if (typeof data.retryAfter === "number") result.retryAfter = data.retryAfter;
  if (data.safety === "crisis") {
    result.safety = "crisis";
    result.message = publicText(data.message);
  }
  if (data.status === "unavailable") {
    result.status = data.status;
    result.version = publicText(data.version);
    for (const field of ["migrationCount", "expectedMigrationCount"]) {
      if (data[field] === null || typeof data[field] === "number") result[field] = data[field];
    }
  }
  return result;
}

export const requestContext: RequestHandler = (req, res, next) => {
  const id = randomUUID();
  req.requestId = id;
  res.set("X-Request-Id", id);
  const json = res.json.bind(res);
  res.json = ((payload: unknown) =>
    json(res.statusCode >= 400 ? errorBody(payload, res.statusCode, id) : payload)) as typeof res.json;
  requestIds.run(id, next);
};
