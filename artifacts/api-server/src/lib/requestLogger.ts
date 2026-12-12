import type { Request, Response } from "express";
import type { Logger } from "pino";
import pinoHttp from "pino-http";

export function requestLogger(output: Logger, routeName: (path: string) => string) {
  function completed(req: Request, res: Response, timing: { responseTime: number }) {
    // Completion can run outside the async context. Use the server-created ID
    // and the Express route pattern, never the caller's URL or query string.
    return {
      requestId: req.requestId,
      method: req.method,
      route: typeof req.route?.path === "string" ? routeName(req.route.path) : undefined,
      status: res.statusCode,
      responseTime: timing.responseTime,
    };
  }
  return pinoHttp<Request, Response>({
    logger: output,
    genReqId: req => req.requestId ?? "system",
    wrapSerializers: false,
    serializers: { req: () => undefined },
    customLogLevel: (_req, res, error) => error || res.statusCode >= 500 ? "error" : res.statusCode >= 400 ? "warn" : "info",
    customSuccessObject: completed,
    customErrorObject: (req, res, _error, timing) => completed(req, res, timing),
  });
}
