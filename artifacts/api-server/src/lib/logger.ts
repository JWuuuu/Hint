import pino, { type DestinationStream } from "pino";
import { currentRequestId, safeRequestPath } from "./requestContext";

const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
const digest = /^(?:unknown|sha256:[a-f0-9]{64})$/;

// Keep only diagnostic scalars. Never serialize request bodies, credentials,
// error messages or nested provider objects, even under unfamiliar field names.
function logFields(data: Record<string, unknown>) {
  const requestId = typeof data.requestId === "string" && uuid.test(data.requestId)
    ? data.requestId : currentRequestId() ?? "system";
  const fields: Record<string, unknown> = { requestId };
  for (const key of ["status", "responseTime", "port", "served"]) {
    if (typeof data[key] === "number") fields[key] = data[key];
  }
  for (const key of ["build", "schema"]) {
    if (typeof data[key] === "string" && digest.test(data[key])) fields[key] = data[key];
  }
  const type = data.err instanceof Error ? data.err.name : data.errorType;
  if (typeof type === "string") {
    fields.errorType = /^(?:[A-Za-z]{0,48}Error|ProviderUnavailable|BudgetExceeded)$/.test(type) ? type : "Error";
  }
  if (typeof data.reason === "string" && /^(metadata|migration|database|timeout)$/.test(data.reason)) fields.reason = data.reason;
  if (data.event === "safety.crisis_support") fields.event = data.event;
  if (typeof data.method === "string" && /^[A-Z]{3,10}$/.test(data.method)) fields.method = data.method;
  if (typeof data.route === "string") fields.route = safeRequestPath(data.route);
  return fields;
}

export function createLogger(stream?: DestinationStream) {
  return pino({
    level: process.env.LOG_LEVEL ?? "info",
    formatters: { log: logFields },
    hooks: {
      logMethod(args, method) {
        // Pino otherwise uses err.message when the caller omits a label.
        const [data, label] = args;
        if (typeof data === "string") method.call(this, data);
        else method.call(this, data, typeof label === "string" ? label : "API event");
      },
    },
    serializers: {
      msg(label) {
        return typeof label === "string" && /^[a-zA-Z .;-]{1,128}$/.test(label) && !/bearer|token|password|secret|api[- ]?key|sk-/i.test(label)
          ? label : "[redacted]";
      },
    },
  }, stream);
}

export const logger = createLogger();
