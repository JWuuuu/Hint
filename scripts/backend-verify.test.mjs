import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

// Exercise the real shell entry point with local stand-ins. Never start a server.
function verify(t, { database = 0, cases = 64, api = 0, build = 0, pgVersion = "18.1" } = {}) {
  const dir = mkdtempSync(join(tmpdir(), "hint-verifier-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const root = join(dir, "checkout");
  mkdirSync(join(root, "scripts"), { recursive: true });
  mkdirSync(join(root, "lib/db/scripts"), { recursive: true });
  const script = join(root, "scripts/backend-verify.sh");
  copyFileSync(new URL("backend-verify.sh", import.meta.url), script);
  function tool(name, text) {
    writeFileSync(join(dir, name), "#!/bin/bash\nset -eu\n" + text, { mode: 0o700 });
  }
  for (const name of ["postgres", "pg_ctl", "initdb", "psql", "createdb", "pg_dump", "pg_restore"]) {
    tool(name, 'echo "' + name + " (PostgreSQL) " + pgVersion + '"');
  }
  tool("node", "echo v24.1.0");
  const guard = [
    '[[ "$DATABASE_URL" == postgresql://synthetic:synthetic@127.0.0.1:1/synthetic ]]',
    '! env | grep -qE "^(PGSERVICE|PGHOSTADDR|OPENAI_API_KEY|NODE_OPTIONS)=" || exit 99',
    '[[ "$HINT_ISOLATED_DB" == 0 && "$HINT_VERIFY_LOCAL" == 1 ]]',
  ].join("\n");
  writeFileSync(join(root, "lib/db/scripts/run-local-postgres.sh"), [
    "set -eu", guard, "echo database-fixture", "echo 'Backup and restore drill passed.'",
    "echo 'Passed " + cases + "/" + cases + " PostgreSQL integration tests.'",
    "echo 'Removed temporary cluster.'", "exit " + database,
  ].join("\n"));
  tool("pnpm", [
    guard, 'case "$*" in',
    '--version) echo 11.5.0 ;;',
    '"--filter @workspace/api-server test") echo api-fixture; exit ' + api + ' ;;',
    '"--filter @workspace/api-server run build") [[ "$NODE_ENV" == production ]]; echo build-fixture; exit ' + build + ' ;;',
    "*) exit 99 ;;", "esac",
  ].join("\n"));
  const result = spawnSync("/bin/bash", [script], {
    cwd: dir, encoding: "utf8", timeout: 10_000,
    env: {
      HOME: dir, PATH: dir + ":/usr/bin:/bin", DATABASE_URL: "postgresql://invalid.invalid/no",
      PGHOSTADDR: "192.0.2.1", PGSERVICE: "foreign", HINT_ISOLATED_DB: "1",
      OPENAI_API_KEY: "synthetic-private", NODE_OPTIONS: "--no-warnings",
    },
  });
  const log = readFileSync(join(dir, "backend-verify-1212.log"), "utf8").trimEnd();
  assert.doesNotMatch(log, /synthetic-private|invalid\.invalid/);
  return { status: result.status, log, last: log.split("\n").at(-1) };
}

test("checks isolated database, API command and production build in order", t => {
  const { status, log, last } = verify(t);
  assert.equal(status, 0, log);
  assert.match(log, /database-fixture.*api-fixture.*build-fixture/s);
  assert.match(last, /^PASS /);
});

for (const stage of ["database", "api", "build"]) {
  test("a failed " + stage + " cannot be hidden by later checks", t => {
    const { status, log, last } = verify(t, { [stage]: 1 });
    assert.equal(status, 1, log);
    assert.match(log, /build-fixture/);
    assert.match(last, /^FAIL /);
  });
}

test("an unsupported PostgreSQL major skips database access and fails the run", t => {
  const { status, log, last } = verify(t, { pgVersion: "17.9" });
  assert.equal(status, 1, log);
  assert.doesNotMatch(log, /database-fixture/);
  assert.match(last, /^FAIL .*PostgreSQL 18 FAIL .*restore PENDING/);
});

test("an older suite missing the two contention cases cannot pass", t => {
  const { status, last } = verify(t, { cases: 62 });
  assert.equal(status, 1);
  assert.match(last, /^FAIL .*restore FAIL/);
});
