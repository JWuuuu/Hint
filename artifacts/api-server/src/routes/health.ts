import { Router, type IRouter } from "express";
import { HealthCheckResponse } from "@workspace/api-zod";
import { pool } from "@workspace/db";
import { expectedMigrations } from "../lib/schemaReadiness";
import { buildProvenance } from "../lib/buildProvenance";
import { logger } from "../lib/logger";

const router: IRouter = Router();

router.get("/healthz", (_req, res) => {
  res.set({ "Cache-Control": "no-store", "X-Hint-Build": buildProvenance.build, "X-Hint-Schema": buildProvenance.schema });
  const data = HealthCheckResponse.parse({ status: "ok" });
  res.json(data);
});

type Readiness = "ready" | "metadata" | "migration" | "database" | "timeout";
let pending: Promise<Readiness> | undefined;
let lastStatus: Readiness | undefined;

async function checkLedger(): Promise<Readiness> {
  const expected = expectedMigrations();
  if (!expected.length) return "metadata";
  // Bound the driver read as well as the HTTP wait. A dropped connection
  // should not hold a pool slot until the server's statement timeout.
  const query = {
    text: "SELECT name,sha256 FROM hint_schema_migrations WHERE name = ANY($1::text[])",
    values: [expected.map(row => row.name)],
    query_timeout: 2500,
  };
  const result = await pool.query(query);
  return expected.every(row => result.rows.some(applied => applied.name === row.name && applied.sha256 === row.sha256))
    ? "ready" : "migration";
}

async function checkReadiness(): Promise<Readiness> {
  let timer: NodeJS.Timeout | undefined;
  const deadline = new Promise<Readiness>(resolve => {
    timer = setTimeout(() => resolve("timeout"), 3000);
  });
  try {
    const status = await Promise.race([checkLedger().catch(() => "database" as const), deadline]);
    if (status !== lastStatus) {
      if (status !== "ready") logger.warn({ ...buildProvenance, reason: status }, "API readiness failed");
      else if (lastStatus) logger.info(buildProvenance, "API readiness recovered");
      lastStatus = status;
    }
    return status;
  } finally {
    clearTimeout(timer);
    pending = undefined;
  }
}

function draining() {
  return process.env.HINT_DRAINING === "1";
}

router.get("/readyz", async (_req, res) => {
  res.set("Cache-Control", "no-store");
  // Share only an in-flight check. The next probe must see any recovery.
  const status = draining() ? "unavailable" : await (pending ??= checkReadiness());
  const ready = status === "ready" && !draining();
  res.status(ready ? 200 : 503).json({ status: ready ? "ready" : "unavailable" });
});

export default router;
