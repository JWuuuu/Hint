import express, { type Express } from "express";
import { IncomingMessage, ServerResponse } from "node:http";
import { Socket } from "node:net";
import { expect, it } from "vitest";
import { createLogger } from "./logger";
import { requestLogger } from "./requestLogger";
import { requestContext, safeRequestPath } from "./requestContext";

function capture() {
  const lines: string[] = [];
  const log = createLogger({ write: line => lines.push(line) });
  log.level = "info";
  return { log, lines };
}

// Pass through Express and Pino's real finish listeners without opening a port.
function request(app: Express, url: string) {
  return new Promise<{ id: string; body: Record<string, unknown> }>((resolve, reject) => {
    const req = new IncomingMessage(new Socket());
    req.url = url;
    req.method = "GET";
    req.headers = { "x-request-id": "private-spoof", authorization: "Bearer private-key", cookie: "private-cookie" };
    const res = new ServerResponse(req);
    res.end = ((body: Buffer) => {
      res.emit("finish");
      resolve({ id: String(res.getHeader("x-request-id")), body: JSON.parse(body.toString()) });
      return res;
    }) as typeof res.end;
    res.on("error", reject);
    app(req, res);
  });
}

it("keeps async route and completion logs correlated across concurrent requests", async () => {
  const { log, lines } = capture();
  const app = express();
  app.use(requestContext);
  app.use(requestLogger(log, safeRequestPath));
  app.get("/ok", async (_req, res) => {
    await new Promise(resolve => setImmediate(resolve));
    log.info({ status: 200 }, "Healthy");
    res.json({ ok: true });
  });
  app.get("/compatibility/invite/:token", async (_req, res) => {
    await Promise.resolve();
    const err = new Error("private-provider-key");
    log.error({ err, status: 503, installationId: "private-install", recoveryCode: "private-recovery",
      nested: { headers: { authorization: "Bearer private-token" }, body: { apiKey: "private-key" } } }, "Provider failed");
    res.err = err;
    res.status(503).json({ error: "Please retry.", code: "PROVIDER_UNAVAILABLE", retryable: true,
      retryAfter: 15, requestId: "private-spoof", stack: err.stack, cause: { message: err.message } });
  });

  const [ok, failure] = await Promise.all([
    request(app, "/ok?api_key=private-query"), request(app, "/compatibility/invite/private-invite"),
  ]);
  expect(ok.id).toMatch(/^[0-9a-f-]{36}$/);
  expect(failure.id).toMatch(/^[0-9a-f-]{36}$/);
  expect(failure.id).not.toBe(ok.id);
  expect(ok.body).toEqual({ ok: true });
  expect(failure.body).toEqual({ error: "Please retry.", code: "PROVIDER_UNAVAILABLE", retryable: true,
    retryAfter: 15, requestId: failure.id });
  const records = lines.map(line => JSON.parse(line));
  expect(records).toHaveLength(4);
  expect(records.filter(row => row.requestId === ok.id && row.status === 200)).toHaveLength(2);
  expect(records.filter(row => row.requestId === failure.id && row.status === 503 && row.level === 50)).toHaveLength(2);
  expect(records).toContainEqual(expect.objectContaining({ route: "/compatibility/invite/[token]", method: "GET" }));
  expect(lines.join("")).not.toMatch(/private|stack|authorization|installationId|cookie|apiKey/i);
});

it("drops implicit error messages, raw credentials and nested data in process logs", () => {
  const { log, lines } = capture();
  log.error(new Error("private message"));
  log.error({ err: new Error("private cause"), token: "private-token", keys: [{ key: "private-key" }] });
  log.warn("Bearer private-token");
  expect(lines).toHaveLength(3);
  expect(lines.every(line => JSON.parse(line).requestId === "system")).toBe(true);
  expect(JSON.parse(lines[0]!)).toMatchObject({ errorType: "Error", level: 50 });
  expect(lines.join("")).not.toMatch(/private|stack|bearer/i);
});

it("does not return a stack accidentally passed as an error string", async () => {
  const app = express();
  app.use(requestContext);
  app.get("/bad", (_req, res) => {
    res.status(500).json({ error: new Error("private").stack, details: { stack: "private" } });
  });
  const { id, body } = await request(app, "/bad");
  expect(body).toEqual({ code: "HTTP_500", requestId: id, error: "The request could not be completed." });
});
