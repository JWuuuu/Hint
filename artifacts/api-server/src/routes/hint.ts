/**
 * Hint ambient chat route — standalone "Ask Hint" conversation
 * with no tarot reading attached.
 */

import {
  SendAmbientChatMessageBody,
  sendAmbientChatMessageBodyReaderReadingsMax,
  sendAmbientChatMessageBodyReaderReadingsItemCardsMax,
} from "@workspace/api-zod";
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

// The API types bound the values. Make every object strict here so extra
// profile fields are rejected instead of silently removed before validation.
const reader = SendAmbientChatMessageBody.shape.reader.unwrap();
const reading = reader.shape.readings.unwrap().element;
const savedReading = reading.strict().extend({
  date: z.iso.date(),
  cards: z.array(reading.shape.cards.element.strict()).min(1).max(sendAmbientChatMessageBodyReaderReadingsItemCardsMax),
});
const readerSchema = reader.strict().extend({
  dailyCard: reader.shape.dailyCard.unwrap().strict().optional(),
  readings: z.array(savedReading).min(1).max(sendAmbientChatMessageBodyReaderReadingsMax).optional(),
}).refine(value => JSON.stringify(value).length <= 1_500, "Reader context exceeds 1500 characters");

const ambientChatInputSchema = z.object({
  messages: z.preprocess(
    (value) => (Array.isArray(value) ? value.slice(-MAX_VALIDATED_TURNS) : value),
    z.array(chatMessageSchema).max(MAX_VALIDATED_TURNS),
  ),
  followUp,
  reader: readerSchema.optional(),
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
    reader: parsed.data.reader,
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
