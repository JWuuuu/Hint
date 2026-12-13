import { loadDotEnv } from "./lib/env";

loadDotEnv();

const { default: app } = await import("./app");
const { logger } = await import("./lib/logger");

const { pool } = await import("@workspace/db");
const { buildProvenance } = await import("./lib/buildProvenance");

// pg removes failed idle clients itself. An unhandled pool error would
// terminate the API and interrupt unrelated requests during a database restart.
pool.on("error", () => logger.warn(buildProvenance, "Idle database connection lost"));

const rawPort =
  (process.env["NODE_ENV"] === "production" ? process.env["PORT"] : undefined) ??
  process.env["API_PORT"] ??
  "5050";

const port = Number(rawPort);

if (!Number.isInteger(port) || port <= 0 || port > 65535) {
  logger.error("Invalid API port");
  process.exit(1);
}

const server = app.listen(port, (err) => {
  if (err) {
    logger.error({ err }, "Error listening on port");
    process.exit(1);
  }

  logger.info({ port }, "Server listening");
});
server.requestTimeout = 150000;
server.headersTimeout = 15000;
let draining = false;
async function shutdown() {
  if (draining) return;
  draining = true;
  process.env.HINT_DRAINING = "1";
  logger.info("Draining API requests");
  const force = setTimeout(() => { server.closeAllConnections(); process.exit(1); }, 150000);
  force.unref();
  server.close(async () => {
    await pool.end();
    clearTimeout(force);
    process.exit(0);
  });
  server.closeIdleConnections();
}
process.once("SIGTERM", shutdown);
process.once("SIGINT", shutdown);
