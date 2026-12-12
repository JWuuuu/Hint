import crypto from "node:crypto";
import { pool } from "@workspace/db";
import { tokenHash } from "./deviceSession";
import { checkInviteCapacity, InviteAccessError, invitesRequired } from "./testerInvites";

export function recoveryHash(input: unknown) {
  if (typeof input !== "string" || !/^[0-9a-f]{32}$/.test(input)) return null;
  return tokenHash("hint-recovery-v1:" + input);
}

// Only the current phone can ask if a code exists. Never return the digest.
export async function recoveryStatus(id: string, token: string): Promise<boolean | null> {
  const result = await pool.query(
    `SELECT recovery_hash IS NOT NULL AS active FROM device_sessions
      WHERE id=$1 AND token_hash=$2 AND revoked_at IS NULL AND expires_at > now()`, [id, tokenHash(token)]);
  return result.rows[0]?.active ?? null;
}

// An older request authenticated before a transfer cannot replace the new code.
export async function saveRecoveryCode(id: string, token: string, hash: string) {
  const result = await pool.query(
    `UPDATE device_sessions SET recovery_hash=$1 WHERE id=$2 AND token_hash=$3
      AND revoked_at IS NULL AND expires_at > now()`, [hash, id, tokenHash(token)]);
  return result.rowCount === 1;
}

export async function recoverDevice(previous: string, replacement: string) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const session = (await client.query(
      `SELECT id, invite_id FROM device_sessions
        WHERE recovery_hash=$1 AND revoked_at IS NULL FOR UPDATE`, [previous])).rows[0];
    if (!session || (!session.invite_id && invitesRequired())) {
      await client.query("ROLLBACK");
      return null;
    }
    if (session.invite_id) {
      const invite = (await client.query(
        "SELECT id,max_devices FROM tester_invites WHERE id=$1 AND revoked_at IS NULL FOR UPDATE",
        [session.invite_id])).rows[0];
      if (!invite) throw new InviteAccessError("INVITE_INVALID");
      await checkInviteCapacity(client, invite, session.id);
    }

    const token = "hint_ds_" + crypto.randomBytes(32).toString("hex");
    const result = await client.query(
      `UPDATE device_sessions
          SET token_hash=$1, recovery_hash=$2, expires_at=now()+interval '365 days'
        WHERE recovery_hash=$3 AND id=$4 AND revoked_at IS NULL
        RETURNING owner_id, expires_at`, [tokenHash(token), replacement, previous, session.id]);
    const row = result.rows[0];
    await client.query("COMMIT");
    if (!row) return null;
    return { token, ownerId: row.owner_id, expiresAt: row.expires_at.toISOString() };
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    if (error instanceof InviteAccessError && error.code === "INVITE_INVALID") return null;
    throw error;
  } finally { client.release(); }
}
