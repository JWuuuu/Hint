-- Only readers who explicitly create a recovery code have a value here.
ALTER TABLE device_sessions ADD COLUMN IF NOT EXISTS recovery_hash text;
CREATE UNIQUE INDEX IF NOT EXISTS device_sessions_recovery_unique
  ON device_sessions(recovery_hash) WHERE recovery_hash IS NOT NULL;
