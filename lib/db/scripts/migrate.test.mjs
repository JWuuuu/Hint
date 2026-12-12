import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { test } from "node:test";
import pg from "pg";

const dir = new URL("../migrations/", import.meta.url);
const files = (await readdir(dir)).filter(name => /^\d.*\.sql$/.test(name)).sort();
const ledger = await Promise.all(files.map(async name => ({
  name, sha256: createHash("sha256").update(await readFile(new URL(name, dir))).digest("hex"),
})));

function runner(t, rows, check = false) {
  const queries = [];
  const args = process.argv;
  const url = process.env.DATABASE_URL;
  process.argv = ["node", "migrate.mjs", ...(check ? ["--check"] : [])];
  process.env.DATABASE_URL = "postgresql://invalid.invalid/test";
  t.after(() => {
    process.argv = args;
    if (url === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = url;
  });
  t.mock.method(pg.Client.prototype, "connect", async () => {});
  t.mock.method(pg.Client.prototype, "end", async () => queries.push("end"));
  t.mock.method(pg.Client.prototype, "query", async (sql, values) => {
    queries.push(sql);
    if (sql.startsWith("SELECT") && sql.includes("FROM hint_schema_migrations")) {
      return { rows: values ? rows.filter(row => row.name === values[0]) : rows };
    }
    return { rows: [] };
  });
  return {
    run: () => import(`./migrate.mjs?test=${encodeURIComponent(t.name)}`),
    queries,
  };
}

for (const check of [false, true]) {
  test(`refuses a missing intermediate entry before applying any SQL (check=${check})`, async t => {
    const { run, queries } = runner(t, ledger.filter((_, index) => index !== 1), check);
    await assert.rejects(run(), /Missing earlier migration/);
    assert.ok(!queries.includes("BEGIN"));
    assert.match(queries.at(-2), /advisory_unlock/);
    assert.equal(queries.at(-1), "end");
  });

  test(`refuses a migration from a newer build (check=${check})`, async t => {
    const { run, queries } = runner(t, [...ledger, { name: "20990101_00_future.sql", sha256: "extra" }], check);
    await assert.rejects(run(), /Unknown applied migration/);
    assert.ok(!queries.includes("BEGIN"));
  });
}

test("checks all applied digests before extending the ledger", async t => {
  const { run, queries } = runner(t, [{ ...ledger[0], sha256: "changed" }]);
  await assert.rejects(run(), /Previously applied migration was changed/);
  assert.ok(!queries.includes("BEGIN"));
});

test("check mode reports the first unapplied file without writes", async t => {
  const { run, queries } = runner(t, ledger.slice(0, -1), true);
  await assert.rejects(run(), { message: `Pending migration: ${files.at(-1)}` });
  assert.ok(queries.every(sql => sql === "end" || sql.startsWith("SELECT")));
});

test("accepts an up-to-date database without relying on query order", async t => {
  const { run, queries } = runner(t, [...ledger].reverse(), true);
  await run();
  assert.ok(queries.every(sql => sql === "end" || sql.startsWith("SELECT")));
});

test("applies only the missing suffix inside a transaction", async t => {
  const { run, queries } = runner(t, ledger.slice(0, -1));
  await run();
  assert.equal(queries.filter(sql => sql === "BEGIN").length, 1);
  assert.match(queries.at(-4), /^INSERT INTO hint_schema_migrations/);
  assert.equal(queries.at(-3), "COMMIT");
});
