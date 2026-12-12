import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import pg from "pg";

const migrationDir = fileURLToPath(new URL("../migrations/", import.meta.url));
if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is required");
const checkOnly = process.argv.includes("--check");
const names = (await readdir(migrationDir)).filter(name => /^\d.*\.sql$/.test(name)).sort();
if (!names.length) throw new Error("No database migrations found.");
const client = new pg.Client({ connectionString: process.env.DATABASE_URL, connectionTimeoutMillis: 10000 });
await client.connect();
try {
  await client.query("SELECT pg_advisory_lock(718095904)");
  if (!checkOnly) await client.query("CREATE TABLE IF NOT EXISTS hint_schema_migrations (name text PRIMARY KEY, sha256 text NOT NULL, applied_at timestamptz NOT NULL DEFAULT now())");
  const { rows } = await client.query("SELECT name, sha256 FROM hint_schema_migrations");
  const applied = new Map(rows.map(row => [row.name, row.sha256]));
  // Only a contiguous prefix can be extended safely. Never backfill a gap
  // under a newer schema, even if the missing file would run successfully.
  for (const name of applied.keys()) {
    if (!names.includes(name)) throw new Error(`Unknown applied migration: ${name}`);
  }
  const migrations = await Promise.all(names.map(async name => {
    const source = await readFile(new URL(`../migrations/${name}`, import.meta.url), "utf8");
    return { name, source, digest: createHash("sha256").update(source).digest("hex") };
  }));
  for (const { name, digest } of migrations.slice(0, applied.size)) {
    if (!applied.has(name)) throw new Error(`Missing earlier migration: ${name}`);
    if (applied.get(name) !== digest) throw new Error(`Previously applied migration was changed: ${name}`);
  }
  for (const { name, source, digest } of migrations.slice(applied.size)) {
    if (checkOnly) throw new Error(`Pending migration: ${name}`);
    // Early reviewed SQL files contain their own outer transaction; the runner owns it now.
    const sql = source.replace(/^\s*(BEGIN|COMMIT);\s*$/gm, "");
    await client.query("BEGIN");
    try {
      await client.query(sql);
      await client.query("INSERT INTO hint_schema_migrations(name,sha256) VALUES ($1,$2)", [name, digest]);
      await client.query("COMMIT");
      console.log(`Applied ${name}`);
    } catch (error) { await client.query("ROLLBACK"); throw error; }
  }
  console.log(checkOnly ? "Migration ledger is current." : "Migrations complete.");
} finally {
  await client.query("SELECT pg_advisory_unlock(718095904)").catch(() => {});
  await client.end();
}
