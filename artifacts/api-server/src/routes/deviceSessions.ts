import { recoveryHash, recoveryStatus, saveRecoveryCode, recoverDevice } from "../lib/deviceRecovery";
import { Router } from "express";
import { pool } from "@workspace/db";
import { issueDeviceSession, requireDeviceSession, tokenHash } from "../lib/deviceSession";
import { claimInvite, InviteAccessError, invitesRequired, normalizeInviteCode } from "../lib/testerInvites";
import { takeBudget, trustedIpKey, positiveLimit } from "../lib/durableBudget";
const router = Router();
router.use("/device-session", requireDeviceSession, async (req, _res, next) => {
  await takeBudget([{ key: `session-control:${req.deviceSession!.ownerId}`, limit: 60, windowMs: 60000 }]);
  next();
});
router.post("/device-sessions", async (req, res) => {
  res.set("Cache-Control", "no-store");
  if (process.env.HINT_DEVICE_ENROLLMENT_CLOSED === "1") {
    res.status(503).json({ error: "New beta connections are temporarily closed. Local features remain available.", code: "DEVICE_ENROLLMENT_CLOSED" }); return;
  }
  await takeBudget([
    { key: `enrollment:ip:${trustedIpKey(req)}`, limit: positiveLimit("HINT_ENROLLMENT_PER_IP_HOUR", 10), windowMs: 3600000 },
    { key: "enrollment:global", limit: positiveLimit("HINT_ENROLLMENT_GLOBAL_DAY", 200), windowMs: 86400000 },
  ]);
  const inviteCode: unknown = req.body?.inviteCode;
  // Without the requirement, a valid code is still recorded so those sessions
  // keep working once invites become required; other codes are ignored.
  if (!invitesRequired() && !normalizeInviteCode(inviteCode)) { res.status(201).json(await issueDeviceSession()); return; }
  // The budget above already counted this attempt, so wrong codes stay rate limited.
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const inviteId = await claimInvite(client, inviteCode).catch(error => {
      if (!invitesRequired() && error instanceof InviteAccessError) return null;
      throw error;
    });
    const session = await issueDeviceSession(inviteId, client);
    await client.query("COMMIT");
    res.status(201).json(session);
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    if (error instanceof InviteAccessError) { res.status(error.status).json({ error: error.message, code: error.code }); return; }
    throw error;
  } finally { client.release(); }
});
router.get("/device-session/recovery", async (req, res) => {
  const token = req.header("authorization")!.slice("Bearer ".length);
  const active = await recoveryStatus(req.deviceSession!.id, token);
  if (active === null) { res.status(401).json({ code: "DEVICE_SESSION_INVALID" }); return; }
  res.json({ active });
});

router.post("/device-session/recovery", async (req, res) => {
  const hash = recoveryHash(req.body?.recoveryCode);
  if (!hash) { res.status(400).json({ code: "INVALID_RECOVERY_FORMAT" }); return; }
  const token = req.header("authorization")!.slice("Bearer ".length);
  if (!await saveRecoveryCode(req.deviceSession!.id, token, hash)) {
    res.status(401).json({ code: "DEVICE_SESSION_INVALID" }); return;
  }
  res.status(204).end();
});

router.post("/device-recovery", async (req, res) => {
  res.set("Cache-Control", "no-store");
  await takeBudget([
    { key: `recovery:ip:${trustedIpKey(req)}`, limit: 8, windowMs: 3600000 },
    { key: "recovery:global", limit: 200, windowMs: 3600000 },
  ]);
  const previous = recoveryHash(req.body?.recoveryCode);
  const replacement = recoveryHash(req.body?.replacementCode);
  if (!previous || !replacement || previous === replacement) {
    res.status(400).json({ code: "INVALID_RECOVERY_FORMAT" }); return;
  }
  try {
    const session = await recoverDevice(previous, replacement);
    if (!session) { res.status(403).json({ code: "RECOVERY_UNAVAILABLE" }); return; }
    res.json(session);
  } catch (error) {
    if (error instanceof InviteAccessError && error.code === "INVITE_EXHAUSTED") {
      res.status(409).json({ code: error.code }); return;
    }
    throw error;
  }
});
router.get("/device-session", (req, res) => {
  res.json({ ownerId: req.deviceSession!.ownerId, expiresAt: req.deviceSession!.expiresAt.toISOString() });
});
router.delete("/device-session", async (req, res) => {
  // A disconnect queued by the previous phone must not revoke a completed transfer.
  const token = req.header("authorization")!.slice("Bearer ".length);
  const result = await pool.query("UPDATE device_sessions SET revoked_at=now() WHERE id=$1 AND token_hash=$2",
    [req.deviceSession!.id, tokenHash(token)]);
  if (!result.rowCount) { res.status(401).json({ code: "DEVICE_SESSION_INVALID" }); return; }
  res.status(204).send();
});
export default router;
