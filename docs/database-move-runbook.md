# Move Hint to paid PostgreSQL

**Complete the move before January 5, 2027**, the reported expiry of the free database. Confirm the exact cutoff in the account and schedule an earlier window that leaves time for a retry. This document is for a future authorized move. No live commands have been run.

Keep the original database untouched and offline to writers until the new one passes the checks below. The [Blueprint](../render.yaml) names the API `mydailyhint-api` and its database `mydailyhint-db`. The API's Starter plan does not establish the database plan.

## 1. Prepare two separate databases

1. Record the source resource ID, region, engine version, current release ID, previous API artifact, active database binding and permissions. Keep the original connection secret available in the secret manager. Pin the reviewed release and pause automatic deploys and Blueprint sync.
2. Provision a **new, empty paid PostgreSQL 18 database** in the API's region and workspace. Give it a distinct name, enough storage for the data and indexes, and no application traffic. Record the target resource ID and verify the two IDs differ. Rehearse the steps on a separate disposable restore before the final window. Never point `backend-verify.sh`, the integration tests or their fixture scripts at a hosted database.
3. Use a trusted Mac with PostgreSQL 18 clients, Node 24, `curl` and `shasum`. On encrypted storage outside the checkout, prepare two [libpq service entries](https://www.postgresql.org/docs/18/libpq-pgservice.html), `hint_free` and `hint_paid`. Each needs its own direct external hostname, port, database and user, plus `sslmode=verify-full` and `sslrootcert=system`. Use a source role that can read every table and the target owner for the restore. Limit external access to the operator's IP. Use a private [password file](https://www.postgresql.org/docs/18/libpq-pgpass.html) with exact host, port, database and user matches. Set both files to mode `0600`. Keep passwords, URLs, dumps and row data out of logs, shell history and Git.

Start a fresh `/bin/bash` at the reviewed checkout root. Use the same shell for these blocks. Set `PGSERVICEFILE`, `PGPASSFILE` and `BACKUP_ROOT` to the absolute paths of those files and an existing protected directory. Stop on any error. Do not proceed from an uncertain or partial restore.

```bash
set +x
set -euo pipefail
umask 077
export PATH="/opt/homebrew/opt/postgresql@18/bin:/opt/homebrew/opt/node@24/bin:$PATH"
unset DATABASE_URL PGPASSWORD PGSERVICE PGHOST PGHOSTADDR PGPORT PGDATABASE PGUSER PGOPTIONS
: "${PGSERVICEFILE:?}" "${PGPASSFILE:?}" "${BACKUP_ROOT:?}"
export PGSERVICEFILE PGPASSFILE PGCONNECT_TIMEOUT=10 LC_ALL=C
work=$(mktemp -d "$BACKUP_ROOT/hint-move.XXXXXXXX")
src='service=hint_free'
dst='service=hint_paid'
sql() { psql -X -w -v ON_ERROR_STOP=1 -d "$1" "${@:2}"; }
for tool in psql pg_dump pg_restore; do
  "$tool" --version | grep -E 'PostgreSQL\) 18\.'
done
node --version | grep '^v24\.'
for db in "$src" "$dst"; do
  sql "$db" -c '\conninfo' -c 'SHOW server_version'
done
test "$(sql "$src" -Atc 'SHOW server_version_num')" -lt 190000
paid_version=$(sql "$dst" -Atc 'SHOW server_version_num')
test "$paid_version" -ge 180000
test "$paid_version" -lt 190000
```

Match both TLS connections, hosts, users and database names to their recorded resource IDs. If either host is wrong, either database is unidentifiable, or the source is newer than 18, stop. Review any extra extensions, schemas or custom grants before continuing.

## 2. Freeze writes and capture the final copy

Put ingress into maintenance mode, allowing only the operator and health probes. Stop old API instances, workers, scheduled jobs and invitation tools. Drain outstanding transactions. Closing enrollment alone leaves other writes possible. Record the UTC freeze time. Require zero remaining application connections, including idle pools, and investigate any unrecognized session. Keep writes blocked through step 4.

```bash
sql "$src" -c "SELECT usename, state, count(*) FROM pg_stat_activity
  WHERE datname = current_database() AND backend_type = 'client backend'
    AND pid <> pg_backend_pid() GROUP BY usename, state"

ledger() {
  sql "$1" -Atc 'SELECT name,sha256 FROM public.hint_schema_migrations ORDER BY name COLLATE "C"'
}
counts() {
  sql "$1" -At <<'SQL'
SELECT format('SELECT %L, count(*) FROM %I.%I;', tablename, schemaname, tablename)
FROM pg_tables WHERE schemaname = 'public' AND tablename <> 'hint_schema_migrations'
ORDER BY tablename COLLATE "C"
\gexec
SQL
}
ledger "$src" > "$work/source.ledger"
counts "$src" > "$work/source.counts"
for f in lib/db/migrations/[0-9]*.sql; do
  printf '%s|%s\n' "${f##*/}" "$(shasum -a 256 "$f" | cut -d' ' -f1)"
done > "$work/expected.ledger"
test "$(wc -l < "$work/expected.ledger")" -eq 10
n=$(awk 'END {print NR}' "$work/source.ledger")
test "$n" -eq 9 || test "$n" -eq 10
head -n "$n" "$work/expected.ledger" > "$work/prefix.ledger"
diff -u "$work/prefix.ledger" "$work/source.ledger"
```

Only the first nine reviewed files or all ten may be present. A nine-row source needs `20261211_01_device_recovery.sql` on the paid target. Stop for any other difference. Check that the count list includes sessions, invitations, profiles, readings, daily pulls and receipts, journal entries, history clears, budgets and leases.

```bash
pg_dump --no-password --dbname="$src" --format=custom --quote-all-identifiers \
  --file="$work/hint.dump"
(
  cd "$work"
  shasum -a 256 hint.dump > hint.dump.sha256
  shasum -a 256 -c hint.dump.sha256
  pg_restore --list hint.dump > contents.txt
)
```

Inspect the table of contents for the expected tables, data, constraints, indexes and ledger. Retain an independent encrypted copy of the archive and checksum. The free plan has no managed recovery guarantee.

## 3. Restore into the empty paid target

Reconfirm the paid host and resource ID. If a previous attempt left objects, stop and use a fresh empty target. Never run `--clean` against the source.

```bash
sql "$dst" -c '\conninfo'
test "$(sql "$dst" -Atc "SELECT count(*) FROM pg_class c
  JOIN pg_namespace n ON n.oid=c.relnamespace
  WHERE n.nspname !~ '^pg_' AND n.nspname <> 'information_schema'
    AND c.relkind IN ('r','p','v','m','S','f')")" -eq 0
(cd "$work" && shasum -a 256 -c hint.dump.sha256)
pg_restore --no-password --dbname="$dst" --exit-on-error --single-transaction \
  --no-owner --no-privileges --no-tablespaces "$work/hint.dump"
ledger "$dst" > "$work/restore.ledger"
counts "$dst" > "$work/restore.counts"
diff -u "$work/source.ledger" "$work/restore.ledger"
diff -u "$work/source.counts" "$work/restore.counts"
counts "$src" > "$work/frozen.counts"
diff -u "$work/source.counts" "$work/frozen.counts"
```

Require three empty diffs. Reapply the reviewed runtime permissions on the paid database because the restore omitted ownership and grants. Verify the migration role can alter the tables and the API role can read the ledger and use the application tables. Keep both databases isolated from normal traffic. Run `sql "$dst" -c 'ANALYZE'` to refresh planner statistics.

## 4. Switch the binding and prove readiness

Update the approved Blueprint/database binding and every writer's `DATABASE_URL` to the **paid internal connection**. Inspect the proposed changes for accidental recreation or deletion of the old resource. A future Blueprint sync must not restore the free binding. Keep scheduled writers stopped. Only the reviewed API may start behind the maintenance gate after successful migration.

Confirm the account supports the pre-deploy hook. The command in `render.yaml` runs `pnpm --filter @workspace/db run migrate` followed by `pnpm --filter @workspace/db run migrate:check` on the target. If the hook is unavailable, run the same two commands in a private release job with only the paid database secret injected before starting the API. Expect one new migration from nine, or none from ten. Require `Migration ledger is current.` Stop on any other outcome. Never edit the ledger manually or use schema push.

```bash
ledger "$dst" > "$work/final.ledger"
diff -u "$work/expected.ledger" "$work/final.ledger"
counts "$dst" > "$work/final.counts"
diff -u "$work/source.counts" "$work/final.counts"
sql "$dst" -c "SELECT indisvalid, indisready, indisunique, pg_get_indexdef(indexrelid)
  FROM pg_index WHERE indrelid='public.device_sessions'::regclass
    AND indexrelid=to_regclass('public.device_sessions_recovery_unique')"
```

Require empty diffs and one valid, ready, unique index on `recovery_hash` with predicate `recovery_hash IS NOT NULL`. Verify the active deployment's paid resource binding independently. Two databases can have identical ledgers.

Set `API_ORIGIN` to the authorized HTTPS API origin without a trailing slash and `BUILD_METADATA` to the local path of that deployment's verified `dist/build-provenance.json`. Check twice.

```bash
: "${API_ORIGIN:?}" "${BUILD_METADATA:?}"
for probe in 1 2; do
  code=$(curl --proto '=https' --silent --show-error --max-time 15 \
    -o "$work/health.json" -w '%{http_code}' "$API_ORIGIN/api/health")
  test "$code" = 200
  node - "$work/health.json" "$BUILD_METADATA" <<'JS'
const fs = require("node:fs");
const assert = require("node:assert/strict");
const read = file => JSON.parse(fs.readFileSync(file, "utf8"));
const health = read(process.argv[2]);
const build = read(process.argv[3]);
assert.match(build.artifactSha256, /^[a-f0-9]{64}$/);
assert.equal(health.version, "sha256:" + build.artifactSha256);
assert.equal(health.status, "ready");
assert.equal(health.migrationCount, 10);
assert.equal(health.expectedMigrationCount, 10);
console.log("Ready with 10 of 10 migrations");
JS
done
```

A 503, null count, bad digest, unknown version or unexpected count blocks reopening. `/api/healthz` alone can pass with the database offline. Confirm `/api/readyz` is also green and an existing synthetic tester can retrieve previously saved history. Treat any write during a smoke test as a new write for rollback.

Resume traffic and jobs against the paid database only. Confirm a synthetic letter survives relaunch, a revoked credential stays rejected and the old database has no application connections. Watch failed requests, latency and connection usage. Confirm the paid recovery window, restore external access restrictions, then re-enable deployment automation. Retain the old database and protected archive through the approved rollback window. Record only resource IDs, timestamps, counts, checksums and check outcomes.

## Rollback

| When | Action |
| --- | --- |
| Before switching | Stop the move. Leave the source unchanged. Restore the prior service configuration and verify its recorded readiness and existing history before reopening. Investigate any failed restore on an isolated copy. |
| After switching, before new writes | Keep ingress paused. Stop every target writer, verify the original source is still available and unchanged, and restore the previous binding for all services and the Blueprint. Restart the original credential-enforcing release with its matching migration bundle. Verify source identity, the original ledger, readiness and saved history before reopening. An older API may only expose `/api/readyz`. |
| After any new writes, uncertain write status or source expiry | Freeze traffic again and preserve both states. Do not point clients at the stale source. Prefer a compatible previous API on the paid database or fix forward. For data damage, restore the latest verified recovery point to a separate database and reconcile new letters, deletions, session revocations and consumed codes before repeating the checks. Obtain approval for any data loss. Never remove migration rows to make an old release start. |

## References

[Hint readiness](../artifacts/api-server/src/routes/health.ts) · [Migration runner](../lib/db/scripts/migrate.mjs) · [Production artifact identity](../artifacts/api-server/docs/build-provenance.md) · [Render connections](https://render.com/docs/postgresql-creating-connecting) · [Render backups](https://render.com/docs/postgresql-backups) · [PostgreSQL 18 pg_dump](https://www.postgresql.org/docs/18/app-pgdump.html) · [PostgreSQL 18 pg_restore](https://www.postgresql.org/docs/18/app-pgrestore.html)
