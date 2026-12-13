import crypto from "node:crypto";
import { pool } from "@workspace/db";
import type { Request } from "express";
export type BudgetRule = { key: string; limit: number; windowMs: number };
export class BudgetExceeded extends Error {
  constructor(public retryAfter: number) { super("Request limit reached. Please retry later."); }
}
export function positiveLimit(name: string, fallback: number) {
  const value = Number(process.env[name]);
  return Number.isSafeInteger(value) && value > 0 ? value : fallback;
}
/** Use the client resolved by Express under the configured proxy policy. */
export function trustedIpKey(req: Request) {
  return crypto.createHash("sha256").update(req.ip || req.socket.remoteAddress || "unknown").digest("hex");
}
/** Reserve counters in a stable order, keeping shared ceilings last. A refusal rolls back the whole request. */
export async function takeBudget(rules: BudgetRule[], leaseOwner?: string): Promise<string | null> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const now = Number((await client.query("SELECT extract(epoch FROM now()) * 1000 AS ms")).rows[0].ms);
    // Cleanup must not make unrelated phones wait on the same expired rows.
    await client.query(`DELETE FROM request_budgets WHERE ctid IN (
      SELECT ctid FROM request_budgets WHERE expires_at <= now()
      ORDER BY expires_at LIMIT 128 FOR UPDATE SKIP LOCKED
    )`);
    const ordered = [...rules].sort((a, b) =>
      Number(a.key.includes(":global")) - Number(b.key.includes(":global")) || a.key.localeCompare(b.key));
    for (const rule of ordered) {
      const start = new Date(Math.floor(now / rule.windowMs) * rule.windowMs);
      const expiry = new Date(start.getTime() + rule.windowMs);
      const reserved = await client.query(
        `INSERT INTO request_budgets(bucket_key,period_start,used,expires_at) VALUES ($1,$2,1,$3)
         ON CONFLICT(bucket_key,period_start) DO UPDATE SET used=request_budgets.used+1
         WHERE request_budgets.used < $4`, [rule.key, start, expiry, rule.limit]);
      if (!reserved.rowCount) throw new BudgetExceeded(Math.max(1, Math.ceil((expiry.getTime() - now) / 1000)));
    }
    let lease: string | null = null;
    if (leaseOwner) {
      // Serialize only the provider count-and-insert. Ordinary budgets never touch this table.
      await client.query("LOCK TABLE provider_leases IN SHARE ROW EXCLUSIVE MODE");
      await client.query("DELETE FROM provider_leases WHERE expires_at <= now()");
      const active = Number((await client.query("SELECT count(*) AS count FROM provider_leases")).rows[0].count);
      if (active >= positiveLimit("HINT_PROVIDER_MAX_CONCURRENT", 8)) throw new BudgetExceeded(30);
      lease = crypto.randomUUID();
      // Crash/release-failure safety net. Request scopes normally release after provider work settles.
      await client.query("INSERT INTO provider_leases(id,owner_id,expires_at) VALUES ($1,$2,now()+interval '10 minutes')", [lease, leaseOwner]);
    }
    await client.query("COMMIT");
    return lease;
  } catch (error) { await client.query("ROLLBACK"); throw error; }
  finally { client.release(); }
}
export async function releaseProviderLease(id: string) { await pool.query("DELETE FROM provider_leases WHERE id=$1", [id]); }
