#!/usr/bin/env bash
# Run from a checkout with the locked API dependencies installed. Never use a service cluster.
set -euo pipefail
cd "$(dirname "$0")/../../.."
umask 077

# Keep local credentials, provider keys and libpq overrides out of the rehearsal.
if [[ ${1:-} != --isolated ]]; then
  exec env -i HOME="$HOME" PATH="/opt/homebrew/opt/postgresql@18/bin:/opt/homebrew/opt/node@24/bin:$PATH" \
    /bin/bash lib/db/scripts/run-local-postgres.sh --isolated
fi
if [[ -n ${PGHOSTADDR:-} || -n ${PGSERVICE:-} || -n ${PGHOST:-} ]]; then
  echo "Refusing a database connection override." >&2
  exit 1
fi
if [[ $(postgres --version) != "postgres (PostgreSQL) 18."* || $(node --version) != v24.* ]]; then
  echo "PostgreSQL 18 and Node 24 are required." >&2
  exit 1
fi
if [[ ! -f artifacts/api-server/node_modules/vitest/vitest.mjs || ! -d lib/db/node_modules/pg ]]; then
  echo "Install the locked API and database dependencies first." >&2
  exit 1
fi

export LOG_LEVEL=warn HINT_ISOLATED_DB=1 POSTGRES_DB=hint_quality POSTGRES_USER=hint_test PGPORT=55439
export DATABASE_URL=postgresql://hint_test:isolated-test-only@127.0.0.1:55439/hint_quality
cluster=$(mktemp -d /tmp/hint-db.XXXXXXXX)
cluster=$(cd "$cluster" && pwd -P)
cleanup() {
  if [[ -f "$cluster/data/postmaster.pid" ]]; then
    pg_ctl -D "$cluster/data" -m fast -w stop || {
      echo "Could not stop the temporary cluster at $cluster/data. Keeping it for inspection." >&2
      exit 1
    }
  fi
  rm -rf -- "$cluster"
  echo "Removed temporary cluster."
}
trap cleanup EXIT
trap 'exit 130' INT TERM HUP

postgres --version
node --version
initdb -D "$cluster/data" -U postgres --locale=C -E UTF8 --auth-local=trust --auth-host=scram-sha-256 --no-sync >/dev/null
# A private socket is used for setup. The API suites require this exact loopback port.
pg_ctl -D "$cluster/data" -l "$cluster/postgres.log" -w start \
  -o "-h 127.0.0.1 -p $PGPORT -k $cluster -c cluster_name=${cluster##*/}" || {
  cat "$cluster/postgres.log" >&2
  exit 1
}
psql -X -h "$cluster" -U postgres -d postgres -v ON_ERROR_STOP=1 <<'SQL'
CREATE ROLE hint_test LOGIN CREATEDB PASSWORD 'isolated-test-only';
CREATE DATABASE hint_quality OWNER hint_test;
SQL
if [[ $(psql -XAt -d "$DATABASE_URL" -c 'SHOW cluster_name') != "${cluster##*/}" ]]; then
  echo "Port 55439 does not belong to this rehearsal." >&2
  exit 1
fi

node lib/db/scripts/migrate.mjs
node lib/db/scripts/migrate.mjs
node lib/db/scripts/migrate.mjs --check
# The restore uses clones, so the integration suite can still run if the drill fails.
drill=0
if bash lib/db/scripts/check-isolated-restore.sh --local "$cluster" &&
   DATABASE_URL="${DATABASE_URL%/*}/hint_restore_result" node lib/db/scripts/migrate.mjs --check; then
  echo "Backup and restore drill passed."
else
  echo "Backup and restore drill failed." >&2
  drill=1
fi
cd artifacts/api-server
node node_modules/vitest/vitest.mjs run .integration.test.ts --reporter=default --reporter=json --outputFile.json="$cluster/tests.json"
node - "$cluster/tests.json" <<'JS'
const results = require(process.argv[2]);
// The original 62 plus enrollment and recovery contention across devices.
if (!results.success || results.numPassedTests < 64 || results.numPassedTests !== results.numTotalTests) {
  throw new Error("Incomplete PostgreSQL integration run");
}
console.log(`Passed ${results.numPassedTests}/${results.numTotalTests} PostgreSQL integration tests.`);
JS
exit "$drill"
