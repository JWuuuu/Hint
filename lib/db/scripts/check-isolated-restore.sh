#!/usr/bin/env bash
# Use the disposable server's own tools and stream the dump into a second database.
set -euo pipefail
if [[ ${HINT_ISOLATED_DB:-} != 1 || ${POSTGRES_DB:-} != hint_quality || ${POSTGRES_USER:-} != hint_test ||
      -n ${PGHOST:-} || -n ${PGHOSTADDR:-} || -n ${PGSERVICE:-} ]]; then
  echo "Refusing to run outside the isolated database service." >&2
  exit 1
fi
export PGUSER=hint_test PGHOST=/var/run/postgresql
if (( $# )); then
  # Only accept the private socket created by run-local-postgres.sh.
  if [[ $# != 2 || $1 != --local || ! ${2:-} =~ ^(/private)?/tmp/hint-db\.[a-zA-Z0-9]{8}$ ||
        ${PGPORT:-} != 55439 || ! -O $2 || ! -S $2/.s.PGSQL.55439 ]]; then
    echo "Refusing an unrecognized local cluster." >&2
    exit 1
  fi
  export PGHOST=$2
  if [[ $(psql -XAt -d hint_quality -c 'SHOW cluster_name') != "${2##*/}" ]]; then
    echo "Local cluster identity mismatch." >&2
    exit 1
  fi
fi
createdb --template=hint_quality hint_restore_fixture
psql -X -v ON_ERROR_STOP=1 -d hint_restore_fixture <<'SQL'
DO $$
DECLARE
  reader uuid := gen_random_uuid();
  invite uuid;
BEGIN
  INSERT INTO tester_invites(code_hash,label,max_devices)
    VALUES (repeat('3',64),'Restore test',1) RETURNING id INTO invite;
  INSERT INTO device_sessions(owner_id, token_hash, recovery_hash, expires_at, invite_id)
    VALUES (reader, repeat('1',64), repeat('2',64), now()+interval '1 day', invite);
  INSERT INTO journal_entries(anon_id,body,client_request_id)
    VALUES (reader::text,'Restore fixture',gen_random_uuid());
  INSERT INTO profiles(anon_id,name,birth_date,timezone)
    VALUES (reader::text,'Restore reader','2000-01-01','Asia/Taipei');
  INSERT INTO readings(anon_id,card_name,whisper,spread_type)
    VALUES (reader::text,'The Sun','Restored reading','single');
  INSERT INTO daily_receipts(anonymous_device_id,daily_key,feature_type,opened_at,expires_at,history_excluded)
    VALUES (reader::text,'2026-12-11','daily-card',now(),now()+interval '1 day',true);
  INSERT INTO history_clears(owner_id,cleared_at,through_day)
    VALUES (reader::text,now(),'2026-12-11');
END $$;
SQL
createdb --template=template0 hint_restore_result
pg_dump -Fc hint_restore_fixture | pg_restore --exit-on-error --single-transaction -d hint_restore_result
psql -X -v ON_ERROR_STOP=1 -d hint_restore_result <<'SQL'
DO $$
DECLARE failed_constraint text;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM device_sessions s
    JOIN tester_invites i ON i.id=s.invite_id
    JOIN journal_entries j ON j.anon_id=s.owner_id::text
    JOIN profiles p ON p.anon_id=s.owner_id::text
    JOIN readings r ON r.anon_id=s.owner_id::text
    JOIN daily_receipts d ON d.anonymous_device_id=s.owner_id::text
    JOIN history_clears h ON h.owner_id=s.owner_id::text
    WHERE s.recovery_hash=repeat('2',64) AND s.token_hash=repeat('1',64)
      AND i.code_hash=repeat('3',64) AND i.max_devices=1
      AND j.body='Restore fixture' AND j.client_request_id IS NOT NULL
      AND p.name='Restore reader' AND p.timezone='Asia/Taipei'
      AND r.card_name='The Sun' AND r.whisper='Restored reading'
      AND d.daily_key='2026-12-11' AND d.feature_type='daily-card'
      AND d.opened_at IS NOT NULL AND d.history_excluded AND h.through_day=d.daily_key
  ) THEN RAISE EXCEPTION 'Missing reader data or history controls after restore'; END IF;
  IF NOT EXISTS (SELECT FROM hint_schema_migrations WHERE name='20261211_01_device_recovery.sql')
    OR to_regclass('device_sessions_recovery_unique') IS NULL
  THEN RAISE EXCEPTION 'Missing recovery migration or index'; END IF;
  BEGIN
    INSERT INTO device_sessions(owner_id,token_hash,recovery_hash,expires_at)
      VALUES (gen_random_uuid(),repeat('4',64),repeat('2',64),now()+interval '1 day');
    RAISE EXCEPTION 'Duplicate recovery code accepted after restore';
  EXCEPTION WHEN unique_violation THEN
    GET STACKED DIAGNOSTICS failed_constraint = CONSTRAINT_NAME;
    IF failed_constraint IS DISTINCT FROM 'device_sessions_recovery_unique' THEN RAISE; END IF;
  END;
END $$;
BEGIN;
UPDATE device_sessions SET recovery_hash=NULL WHERE recovery_hash=repeat('2',64);
ROLLBACK;
DO $$
BEGIN
  IF NOT EXISTS (SELECT FROM device_sessions WHERE recovery_hash=repeat('2',64))
  THEN RAISE EXCEPTION 'Recovery code lost after rollback'; END IF;
END $$;
SQL
