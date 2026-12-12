import { Router, type IRouter, type RequestHandler } from "express";
import { HealthCheckResponse } from "@workspace/api-zod";
import { pool } from "@workspace/db";
import { expectedMigrations } from "../lib/schemaReadiness";
import { buildProvenance } from "../lib/buildProvenance";
import { logger } from "../lib/logger";
import { requestTimeout, retryRead } from "../lib/requestPolicy";

const router: IRouter = Router();

router.get("/healthz", (_req, res) => {
  res.set({ "Cache-Control": "no-store", "X-Hint-Build": buildProvenance.build, "X-Hint-Schema": buildProvenance.schema });
  const data = HealthCheckResponse.parse({ status: "ok" });
  res.json(data);
});

type Readiness = "ready" | "metadata" | "migration" | "database" | "timeout";
type Probe = { status: Readiness; migrationCount: number | null; expectedMigrationCount: number | null };
const unknownCounts = { migrationCount: null, expectedMigrationCount: null };
let pending: Promise<Probe> | undefined;
let lastStatus: Readiness | undefined;

async function checkLedger(signal: AbortSignal): Promise<Probe> {
  const expected = expectedMigrations();
  if (!expected.length) return { status: "metadata", ...unknownCounts };
  const expectedMigrationCount = expected.length;
  const until = Date.now() + requestTimeout.ledger;
  // Count the actual ledger, including any newer migrations during a rolling deploy.
  // Readiness still requires every digest this build needs to be present.
  const result = await retryRead(signal, () => {
    const remaining = until - Date.now();
    if (remaining <= 0 || draining()) throw new Error("Probe ended");
    const query = { text: "SELECT name,sha256 FROM hint_schema_migrations", query_timeout: remaining };
    return pool.query(query);
  });
  const matches = expected.every(row => result.rows.some(applied => applied.name === row.name && applied.sha256 === row.sha256));
  return { status: matches ? "ready" : "migration", migrationCount: result.rows.length, expectedMigrationCount };
}

async function checkReadiness(): Promise<Probe> {
  const controller = new AbortController();
  let timer: NodeJS.Timeout | undefined;
  const deadline = new Promise<Probe>(resolve => {
    timer = setTimeout(() => {
      resolve({ status: "timeout", ...unknownCounts });
      controller.abort();
    }, requestTimeout.readiness);
  });
  try {
    const result = await Promise.race([checkLedger(controller.signal).catch((): Probe => ({ status: "database", ...unknownCounts })), deadline]);
    if (result.status !== lastStatus) {
      if (result.status !== "ready") logger.warn({ ...buildProvenance, reason: result.status }, "API readiness failed");
      else if (lastStatus) logger.info(buildProvenance, "API readiness recovered");
      lastStatus = result.status;
    }
    return result;
  } finally {
    clearTimeout(timer);
    pending = undefined;
  }
}

function draining() {
  return process.env.HINT_DRAINING === "1";
}

function readiness(details: boolean): RequestHandler {
  return async (_req, res) => {
    res.set("Cache-Control", "no-store");
    // Share only an in-flight check. The next probe must see any recovery.
    const result = draining() ? undefined : await (pending ??= checkReadiness());
    const ready = result?.status === "ready" && !draining();
    const status = ready ? "ready" : "unavailable";
    if (!ready) res.set("Retry-After", "2");
    res.status(ready ? 200 : 503);
    if (!details) {
      res.json({ status });
      return;
    }
    res.json({
      status,
      version: buildProvenance.build,
      migrationCount: result?.migrationCount ?? null,
      expectedMigrationCount: result?.expectedMigrationCount ?? null,
    });
  };
}

router.get("/readyz", readiness(false));
router.get("/health", readiness(true));

export default router;
