import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const script = fileURLToPath(new URL("./check-isolated-restore.sh", import.meta.url));
// Keep real PostgreSQL clients out of reach even if the guard regresses.
const fixture = {
  PATH: "/nonexistent", HINT_ISOLATED_DB: "1", POSTGRES_DB: "hint_quality",
  POSTGRES_USER: "hint_test", PGPORT: "55439",
};
const shellTest = process.platform === "win32" ? test.skip : test;

for (const setting of ["PGHOST", "PGHOSTADDR", "PGSERVICE", "POSTGRES_DB", "POSTGRES_USER", "HINT_ISOLATED_DB"]) {
  shellTest(`restore refuses a connection override or incorrect ${setting}`, () => {
    const run = spawnSync("/bin/bash", [script], {
      encoding: "utf8", env: { ...fixture, [setting]: "unexpected" },
    });
    assert.equal(run.status, 1);
    assert.match(run.stderr, /Refusing to run outside the isolated database service/);
  });
}

shellTest("local restore refuses an arbitrary socket directory before opening a connection", () => {
  for (const args of [["--local"], ["--local", "/tmp"], ["--local", "/tmp/hint-db.12345678/.."]]) {
    const run = spawnSync("/bin/bash", [script, ...args], { encoding: "utf8", env: fixture });
    assert.equal(run.status, 1);
    assert.match(run.stderr, /Refusing an unrecognized local cluster/);
  }
});
