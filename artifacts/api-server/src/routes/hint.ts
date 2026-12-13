/**
 * Hint ambient chat route — standalone "Ask Hint" conversation
 * with no tarot reading attached.
 */

import { Router } from "express";
import { followUp } from "../lib/requestLimits.js";
import { openaiCircuit, openaiRequest } from "../lib/providerCircuit.js";
import { requestTimeout } from "../lib/requestPolicy.js";
import * as z from "zod";
import { generateAmbientChatReply } from "../modules/hint/chat/ambientReader.js";
import { consumeAiBudget, withAiLease } from "../lib/aiCostGuards.js";

const router = Router();

const chatMessageSchema = z.object({
  role: z.enum(["user", "assistant"]),
  content: z.string().min(1).max(4000),
});

/** Turns validated per request. Older turns are dropped, not rejected: clients
 * that send a whole long conversation keep working, and the reader selects a
 * smaller context window from what remains. */
const MAX_VALIDATED_TURNS = 40;

const ambientChatInputSchema = z.object({
  messages: z.preprocess(
    (value) => (Array.isArray(value) ? value.slice(-MAX_VALIDATED_TURNS) : value),
    z.array(chatMessageSchema).max(MAX_VALIDATED_TURNS),
  ),
  followUp,
});

router.post("/hint/chat", withAiLease(async (req, res) => {
  const parsed = ambientChatInputSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Invalid input" });
    return;
  }

  openaiCircuit.check();
  if (!await consumeAiBudget(req, res, { feature: "hint_chat", dailyLimit: 20 })) {
    return;
  }

  const message = await openaiRequest(requestTimeout.provider, signal => generateAmbientChatReply({
    messages: parsed.data.messages,
    followUp: parsed.data.followUp,
    signal,
  }));

  if (res.destroyed) return;
  res.json({
    message,
    source: "api",
    createdAt: new Date().toISOString(),
  });
}));

export default router;
