# Release migration 10 and the Hint API on Render

**Prepared only.** Use this in a separately authorized release window. This procedure upgrades the database already bound to the API. For a change of database, use the [database move runbook](../database-move-runbook.md) instead and return here for the API checks. Confirm the reported January 5, 2027 database cutoff in the account. Resolve any expiry within the beta or rollback window before proceeding.

Keep the new iPhone and iPad build out of distribution until the API passes. An older server may ignore [`historyDate`](../../artifacts/api-server/src/routes/history.ts) and overwrite today's note when editing a previous day.

## 1. Pin the release and recovery path

- [ ] Record the approver, operator, UTC window, stop time, reviewed full Git SHA from [JWuuuu/Hint](https://github.com/JWuuuu/Hint), previous successful deploy ID and artifact, service ID, database ID, region, API origin, active settings and secret **references**. Confirm the SHA is available to Render. Do not deploy a moving branch tip.
- [ ] Confirm the previous artifact is available and credential enforcing. Check its compatibility with the upgraded schema and any clients already in use. If no compatible build exists, prepare a forward fix and a maintenance window that allows recovery.
- [ ] Check matching backend evidence, including the isolated migration, restore and socket tests. The [integration log](../integration-log-1212.md) records a local pass at `e8cce605`. Revalidate any later backend changes in isolation. Never point fixture tools at a hosted database.
- [ ] In Render, pause automatic deploys and Blueprint sync. Clear any competing rollout. Compare the active service with [render.yaml](../../render.yaml). Applying this file can change billing. Confirm paid web service support for maintenance and pre-deploy before continuing. Check the database plan and recovery window independently. If the active service lacks the configured hook, hold the release until an authorized configuration change is scheduled. Avoid any configuration save that triggers deployment before backup.
- [ ] Confirm `mydailyhint-api` runs Node 24 from the repository root. Its `DATABASE_URL` must resolve to the recorded internal target (Blueprint name `mydailyhint-db`). Check table ownership and permission to alter `device_sessions` and update the ledger. A database moved since the Blueprint was written must retain its approved binding.
- [ ] Verify `NODE_ENV=production`, `HINT_TESTER_INVITES_REQUIRED=1`, approved exact `HINT_ALLOWED_ORIGINS`, provider credentials, model access, spending limits and logging. Check [provider overrides](../../artifacts/api-server/src/lib/openaiConfig.ts). Confirm the [access limits](../../artifacts/api-server/docs/testflight-access.md) against the invitation plan.
- [ ] Verify `HINT_TRUSTED_PROXIES` separately. This Blueprint omits it. [The API defaults to no proxy trust](../../artifacts/api-server/src/lib/accessPolicy.ts). Use `1` only for a verified single trusted hop on every route or specify verified addresses. Resolve unknown ingress paths before testing quotas.

## 2. Freeze writes and verify a restorable backup

Use a private Mac terminal with PostgreSQL 18 clients and Node 24. Use an encrypted directory outside Git. Configure [private connection files](../database-move-runbook.md#1-prepare-two-separate-databases) with service entries `hint_live` for the approved target and `hint_restore` for a **different, empty, isolated** PostgreSQL 18 instance. Use direct TLS endpoints, least access and owner access for the restore. Keep secrets out of commands, screenshots and logs.

Set `PGSERVICEFILE`, `PGPASSFILE` and `BACKUP_ROOT` to absolute protected paths and `REVIEWED_SHA` to the approved full SHA. Start a fresh Bash session at the reviewed checkout root. Keep this Mac session open for steps 2 to 5. Run each block separately and stop on any error.

```bash
set +x
set -euo pipefail
umask 077
unset DATABASE_URL PGPASSWORD PGSERVICE PGHOST PGHOSTADDR PGPORT PGDATABASE PGUSER PGOPTIONS
: "${PGSERVICEFILE:?}" "${PGPASSFILE:?}" "${BACKUP_ROOT:?}" "${REVIEWED_SHA:?}"
export PGSERVICEFILE PGPASSFILE PGCONNECT_TIMEOUT=10 LC_ALL=C
test "$(git rev-parse HEAD)" = "$REVIEWED_SHA"
test -z "$(git status --porcelain)"
node -v | grep '^v24\.'
for tool in pg_dump pg_restore psql; do "$tool" --version | grep -E 'PostgreSQL\) 18\.'; done
work=$(mktemp -d "$BACKUP_ROOT/hint-release.XXXXXXXX")
live=service=hint_live
restore=service=hint_restore
query() { psql -X -w -v ON_ERROR_STOP=1 -d "$1" "${@:2}"; }
for db in "$live" "$restore"; do query "$db" -c '\conninfo' -c 'SHOW server_version'; done
test "$(query "$live" -Atc 'SHOW server_version_num')" -lt 190000
test "$(query "$restore" -Atc 'SHOW server_version_num')" -ge 180000
test "$(query "$restore" -Atc 'SHOW server_version_num')" -lt 190000
```

Match both hosts, database names and users to the two recorded resource IDs. Stop if they could be the same resource. Enable **Settings › Maintenance Mode** on the paid API. Also stop private writers, jobs and invite tools. Let in-flight requests finish. Closing enrollment alone leaves existing clients able to write. Record freeze time. Investigate remaining transactions and unknown connections before proceeding.

```bash
query "$live" -c "SELECT usename, state, count(*) FROM pg_stat_activity
  WHERE datname=current_database() AND pid<>pg_backend_pid()
    AND backend_type='client backend' GROUP BY usename,state"
```

Only known idle connections and readiness reads may remain. Compare each ledger entry to the approved SQL files. Accept only the exact first nine or all ten. Check record counts without exporting reader text to the terminal.

```bash
ledger() {
  query "$1" -Atc 'SELECT name,sha256 FROM public.hint_schema_migrations ORDER BY name COLLATE "C"'
}
counts() {
  query "$1" -At <<'SQL'
SELECT format('SELECT %L, count(*) FROM %I.%I;', tablename, schemaname, tablename)
FROM pg_tables WHERE schemaname='public' AND tablename<>'hint_schema_migrations'
ORDER BY tablename COLLATE "C"
\gexec
SQL
}
for file in lib/db/migrations/[0-9]*.sql; do
  printf '%s|%s\n' "${file##*/}" "$(shasum -a 256 "$file" | cut -d' ' -f1)"
done > "$work/expected"
test "$(wc -l < "$work/expected")" -eq 10
ledger "$live" > "$work/before"
n=$(awk 'END {print NR}' "$work/before")
test "$n" -eq 9 || test "$n" -eq 10
head -n "$n" "$work/expected" > "$work/prefix"
diff -u "$work/prefix" "$work/before"
counts "$live" > "$work/counts"
pg_dump --no-password --dbname="$live" --format=custom --quote-all-identifiers \
  --file="$work/hint.dump"
(cd "$work" && shasum -a 256 hint.dump > hint.dump.sha256 &&
  shasum -a 256 -c hint.dump.sha256 && pg_restore --list hint.dump > contents.txt)
printf 'Backup folder %s, starting ledger %s/10\n' "$work" "$n"
```

Review `contents.txt` for ledger, session, profile, reading, journal, receipt, invite and quota tables, data, constraints and indexes. Secure an independent encrypted copy and checksum. Reconfirm the isolated destination before restoring.

```bash
query "$restore" -c '\conninfo'
test "$(query "$restore" -Atc "SELECT count(*) FROM pg_class c
  JOIN pg_namespace n ON n.oid=c.relnamespace
  WHERE n.nspname !~ '^pg_' AND n.nspname<>'information_schema'
    AND c.relkind IN ('r','p','v','m','S','f')")" -eq 0
(cd "$work" && shasum -a 256 -c hint.dump.sha256)
pg_restore --no-password --dbname="$restore" --exit-on-error --single-transaction \
  --no-owner --no-privileges --no-tablespaces "$work/hint.dump"
ledger "$restore" > "$work/restored"
counts "$restore" > "$work/restored.counts"
diff -u "$work/before" "$work/restored"
diff -u "$work/counts" "$work/restored.counts"
```

Require two empty diffs. Never point the API at the rehearsal copy. Reapply approved ownership and grants before using any recovered database for service.

## 3. Deploy the reviewed SHA with the migration hook

After backup verification, select **mydailyhint-api › Deploys › Manual Deploy › Deploy a specific commit**. Check the full SHA, service settings, migration hook and binding again. Monitor the following stages in the deploy log. These are the configured Render commands, executed once by the service.

| Order | Expected command or setting |
| --- | --- |
| Build | `corepack enable && corepack prepare pnpm@11.5.0 --activate && pnpm install --frozen-lockfile && pnpm run build:api` |
| Pre-deploy | `pnpm --filter @workspace/db run migrate && pnpm --filter @workspace/db run migrate:check` |
| Start | `pnpm run start:api` |
| Health check | `/api/readyz` |

From nine rows, expect exactly `Applied 20261211_01_device_recovery.sql`. From ten, expect no `Applied` line. In both cases require `Migrations complete.` then `Migration ledger is current.` The [runner](../../lib/db/scripts/migrate.mjs) commits each file and its ledger entry together. A failed start can therefore leave migration 10 committed. Never run a second migration in parallel, edit ledger rows or use schema push.

On the Mac, keep writes frozen and verify the [new column and index](../../lib/db/migrations/20261211_01_device_recovery.sql). Both DDL statements use `IF NOT EXISTS`, so the objects need inspection even if the ledger passed.

```bash
ledger "$live" > "$work/after"
counts "$live" > "$work/after.counts"
diff -u "$work/expected" "$work/after"
diff -u "$work/counts" "$work/after.counts"
query "$live" -c "SELECT data_type,is_nullable,column_default FROM information_schema.columns
  WHERE table_schema='public' AND table_name='device_sessions' AND column_name='recovery_hash'"
query "$live" -c "SELECT indisvalid,indisready,indisunique,pg_get_indexdef(indexrelid)
  FROM pg_index WHERE indrelid='public.device_sessions'::regclass
  AND indexrelid=to_regclass('public.device_sessions_recovery_unique')"
```

Require empty diffs, one nullable `text` column without a default and one valid, ready, unique index on `recovery_hash` restricted to `recovery_hash IS NOT NULL`.

## 4. Require 10/10 and the correct API

Maintenance blocks public probes with HTTP 503. Open a shell on the **running new instance** in the repository root. Compare `RENDER_GIT_COMMIT` and service ID with the approved records. Read the two hashes from this deployment's [build metadata](../../artifacts/api-server/docs/build-provenance.md). A local rebuild can have a different hash.

```bash
set -euo pipefail
printf '%s %s\n' "${RENDER_SERVICE_ID:?}" "${RENDER_GIT_COMMIT:?}"
EXPECTED_BUILD=$(node -p 'require("./artifacts/api-server/dist/build-provenance.json").artifactSha256')
export EXPECTED_BUILD
node -p 'require("./artifacts/api-server/dist/build-provenance.json").schemaSha256'
printf 'Build %s\n' "$EXPECTED_BUILD"
export API_ORIGIN="http://127.0.0.1:${PORT:?}"
```

For these ten reviewed SQL files the schema digest must equal `ff183d1ec7189ef4aca097e8c832d9f42cd62cdeceb6247d0a472bee61a2d48f`. Use the following block first in that shell, then on the Mac as directed below.

```bash
node --input-type=module <<'JS'
import assert from "node:assert/strict";
const { API_ORIGIN: origin, EXPECTED_BUILD: build } = process.env;
assert.match(build, /^[a-f0-9]{64}$/);
const url = new URL(origin);
assert.equal(url.origin, origin);
assert.ok(url.protocol === "https:" || /^http:\/\/127\.0\.0\.1:\d+$/.test(origin));
const schema = "ff183d1ec7189ef4aca097e8c832d9f42cd62cdeceb6247d0a472bee61a2d48f";
for (let pass = 1; pass <= 2; pass++) {
  for (const [route, status] of [["health", "ready"], ["readyz", "ready"], ["healthz", "ok"]]) {
    const response = await fetch(origin + "/api/" + route, {
      redirect: "error", cache: "no-store", signal: AbortSignal.timeout(10000)
    });
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.equal(body.status, status);
    if (route === "health") {
      assert.equal(body.version, "sha256:" + build);
      assert.equal(body.migrationCount, 10);
      assert.equal(body.expectedMigrationCount, 10);
    }
    if (route === "healthz") {
      assert.equal(response.headers.get("x-hint-build"), "sha256:" + build);
      assert.equal(response.headers.get("x-hint-schema"), "sha256:" + schema);
    }
  }
  console.log("PASS", pass, "ready 10/10", build);
}
JS
```

Verify every serving instance and the target database ID. A timeout, redirect, malformed body, 503, null count, 9/9, 10/9, unknown version or digest mismatch blocks the release. [Liveness alone](../../artifacts/api-server/src/routes/health.ts) does not check PostgreSQL.

## 5. Reopen carefully, then build the app

1. In the Mac session, export `EXPECTED_BUILD` with the recorded 64-character artifact hash and `API_ORIGIN` with the approved public HTTPS API origin, no path or trailing slash. These are public values. Keep invitations and scheduled jobs paused. Check that new enrollment is enabled for the authorized smoke test (`HINT_DEVICE_ENROLLMENT_CLOSED` unset or `0`).
2. After private checks pass, disable maintenance. Treat writes as possible immediately. Repeat the entire Node probe above on the Mac. Require both passes and verify that an unauthenticated private read gets HTTP 401.

```bash
test "$(curl --proto '=https' -sS -o /dev/null -w '%{http_code}' --max-time 10 \
  "$API_ORIGIN/api/device-session")" = 401
```

3. With authorized synthetic test data, check returning history, a wrong invitation followed by successful enrollment, one live reading, retry without duplication and relaunch. Watch 5xx, latency, quotas and database connections. If checks fail, close traffic again.
4. Follow the [TestFlight checklist](testflight-checklist.md) on the same reviewed SHA and API origin. Before wider testing, verify yesterday's Daily edit leaves today unchanged on both iPhone and iPad. Keep recovery hidden until a separate two-device transfer and interrupted retry pass.
5. Resume jobs and invitations only within the approved scope. Restore external database restrictions and the agreed deployment automation after reconciling the Blueprint. Record UTC times, IDs, digests, backup reference, ledger counts, check results and decision. Keep reader data and secrets out of the record.

## Rollback

| Failure | Action |
| --- | --- |
| Before migration or failed hook | Keep maintenance on. Read the ledger again. If unchanged, confirm the previous deploy still serves its recorded version and passes readiness, authentication and prior-history checks before reopening. Any uncertain commit requires inspection first. |
| Migration 10 committed, API failed | Leave the additive column, index and ledger intact. Prefer a corrected build. For a proven compatible prior build, inspect its saved environment, database binding, invite controls and health path, then use **Deploys › prior successful deploy › Rollback › Rollback to this deploy**. Verify the active settings afterward. Render can reuse earlier environment values. A nine-file runner rejects migration 10. Use the ten-file ledger comparison above. |
| Prior API lacks dated edits or recovery | Keep affected traffic closed if new clients may use those routes. Roll forward to a compatible API. A passing older readiness result cannot protect today's note. A fallback without 10/10 never clears the new app for release. |
| Suspected data damage | Quiesce all writers and preserve the current state. Recover to a separate database from the verified dump or available point in time. Reconcile subsequent letters, deletions, revocations, invite use and recovery codes before any separately approved switch. Follow the [move and rollback checks](../database-move-runbook.md#rollback). Never restore over live data. |
| New mobile build distributed | Stop distribution, preserve existing installs and keep the compatible API available. Follow [TestFlight recovery](testflight-checklist.md#stop-or-replace-a-build). |

Keep auto-deploys paused until the cause is fixed. Verify the last known good API identity, database binding, saved history and access controls before resuming. Repeat steps 3 to 5 for the repaired release.

[Render deploy order](https://render.com/docs/deploys) · [Maintenance](https://render.com/docs/maintenance-mode) · [Backups](https://render.com/docs/postgresql-backups) · [Rollback behavior](https://render.com/docs/rollbacks) · [pg_dump](https://www.postgresql.org/docs/18/app-pgdump.html) · [pg_restore](https://www.postgresql.org/docs/18/app-pgrestore.html)
