/**
 * Tarot API routes — thin handlers that delegate to the tarot module.
 * Business logic lives in src/modules/tarot, not here.
 */

import { Router } from "express";
import { followUp, question } from "../lib/requestLimits.js";
import { openaiCircuit, openaiRequest } from "../lib/providerCircuit.js";
import { requestTimeout } from "../lib/requestPolicy.js";
import * as z from "zod";
import { drawCards, type DrawnCard } from "../modules/tarot/logic/drawCards.js";
import { generateTarotReading } from "../modules/tarot/ai/tarotReader.js";
import {
  generateStructuredTarotReading,
  structuredTarotReadingSchema,
} from "../modules/tarot/ai/structuredTarotReader.js";
import {
  checkedSpreadRecommendation,
  generateSpreadRecommendation,
  spreadTypeSchema,
} from "../modules/tarot/ai/spreadRecommender.js";
import { generateTarotChatReply } from "../modules/tarot/chat/chatReader.js";
import { deck as TAROT_DECK } from "../modules/tarot/data/deck.js";
import { logger } from "../lib/logger.js";
import { consumeAiBudget, withAiLease } from "../lib/aiCostGuards.js";
import { db, readingsTable } from "@workspace/db";

const router = Router();

/* ─── POST /tarot/reading ──────────────────────────────────────── */

const readingInputSchema = z.object({
  question,
  spreadType: spreadTypeSchema,
  emotionalContext: z.string().max(2000).nullish(),
  anonId: z.string().max(200).nullish(),
  spreadHistory: z.string().max(24000).optional(),
});

/* ─── POST /tarot/spread-recommendation ───────────────────────── */

const spreadRecommendationInputSchema = z.object({
  question,
  language: z.enum(["en", "zh", "es", "ja", "ko"]).optional(),
  anonId: z.string().max(200).nullish(),
});

router.post("/tarot/spread-recommendation", withAiLease(async (req, res) => {
  const parsed = spreadRecommendationInputSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Invalid input" });
    return;
  }

  openaiCircuit.check();
  if (!await consumeAiBudget(req, res, { feature: "tarot_spread_recommendation", dailyLimit: 20 })) {
    return;
  }

  const { question, language } = parsed.data;
  const pick = await openaiRequest(requestTimeout.provider,
    signal => generateSpreadRecommendation(question, signal));
  if (!res.destroyed) res.json(checkedSpreadRecommendation(question, language, pick));
}));

router.post("/tarot/reading", withAiLease(async (req, res) => {
  const parsed = readingInputSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Invalid input" });
    return;
  }

  const { question, spreadType, emotionalContext, anonId, spreadHistory } = parsed.data;

  // Cards are predetermined server-side — before user interaction
  const drawnCards = drawCards(spreadType);

  openaiCircuit.check();
  if (!await consumeAiBudget(req, res, { feature: "tarot_reading", dailyLimit: 5 })) {
    return;
  }

  // Only a complete provider reply may become a history entry.
  const { interpretation, emotionalQuote } = await openaiRequest(requestTimeout.provider,
    signal => generateTarotReading({ question, emotionalContext, drawnCards, spreadType, spreadHistory, signal }));
  if (res.destroyed) return;

  // Persist a lightweight summary to the user's history when we know who they
  // are. Never let a save failure break the reading itself.
  if (anonId && drawnCards[0]) {
    try {
      await db.insert(readingsTable).values({
        anonId,
        cardName: drawnCards[0].card.name,
        whisper: emotionalQuote,
        spreadType,
        question,
        territory: emotionalContext ?? null,
      });
    } catch (err) {
      logger.error({ err }, "Failed to persist reading to history");
    }
  }

  const reading = {
    id: `reading-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    cards: drawnCards.map((draw) => ({
      card: {
        id: draw.card.id,
        name: draw.card.name,
        arcana: draw.card.arcana,
        suit: draw.card.suit,
        keywords: draw.card.keywords,
        upright: draw.card.upright,
        reversed: draw.card.reversed,
      },
      isReversed: draw.isReversed,
      position: draw.position,
    })),
    interpretation,
    emotionalQuote,
    spreadType,
    createdAt: new Date().toISOString(),
  };

  res.json(reading);
}));

/* ─── POST /tarot/structured-reading ───────────────────────────── */

// Canonical cards use at most five keywords; allow custom cards some headroom.
// Keep an upper bound so Zod v4 rejects oversized input before element parsing.
const MAX_CARD_KEYWORDS = 16;

const structuredReadingCardInputSchema = z.object({
  cardId: z.string().min(1).max(80),
  name: z.string().min(1).max(80),
  orientation: z.enum(["upright", "reversed"]),
  position: z.string().min(1).max(80),
  keywords: z.array(z.string()).max(MAX_CARD_KEYWORDS).optional(),
  upright: z.string().optional(),
  reversed: z.string().optional(),
  arcana: z.enum(["major", "minor"]).optional(),
  suit: z.string().nullable().optional(),
});

export const structuredReadingInputSchema = z.object({
  depth: z.enum(["brief", "detailed"]).default("brief"),
  originalReading: structuredTarotReadingSchema.optional(),
  additionalContext: z.string().max(600).optional(),
  spreadHistory: z.string().max(24000).optional(),
  question,
  spreadType: z.enum([
    "single",
    "three",
    "relationship",
    "futureLover",
    "peachBlossom",
    "reconciliation",
    "trueHeart",
    "loveTree",
    "xRelationship",
  ]),
  emotionalContext: z.string().max(2000).nullish(),
  focusLabel: z.string().max(200).nullish(),
  requiredCardCount: z.number().int().min(1).max(10),
  cards: z.array(structuredReadingCardInputSchema).min(1).max(10),
});

function rehydrateStructuredCards(cards: z.infer<typeof structuredReadingCardInputSchema>[]): DrawnCard[] {
  return cards.map((card) => {
    const canonical = TAROT_DECK.find((deckCard) => deckCard.id === card.cardId);
    return {
      card: canonical ?? {
        id: card.cardId,
        name: card.name,
        arcana: card.arcana ?? (/^\d+-/.test(card.cardId) ? "major" : "minor"),
        suit: card.suit ?? null,
        keywords: card.keywords ?? [],
        upright: card.upright ?? `${card.name} asks you to read the clearest signal in this position.`,
        reversed: card.reversed ?? `${card.name} reversed asks where this signal is blocked or delayed.`,
      },
      isReversed: card.orientation === "reversed",
      position: card.position,
    };
  });
}

router.post("/tarot/structured-reading", withAiLease(async (req, res) => {
  const parsed = structuredReadingInputSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Invalid input" });
    return;
  }

  const data = parsed.data;
  if (data.cards.length !== data.requiredCardCount) {
    res.status(400).json({ error: "Selected card count does not match the spread." });
    return;
  }
  if (data.depth === "detailed" && (!data.originalReading ||
      data.originalReading.cards.length !== data.cards.length ||
      data.cards.some((card, index) => {
        const original = data.originalReading!.cards[index]!;
        return original.card_name !== card.name || original.position !== card.position || original.orientation !== card.orientation;
      }))) {
    res.status(400).json({ error: "Detailed reading requires the original reading for the same selected cards." });
    return;
  }

  openaiCircuit.check();
  if (!await consumeAiBudget(req, res, { feature: "tarot_structured_reading", dailyLimit: 10 })) {
    return;
  }

  const drawnCards = rehydrateStructuredCards(data.cards);

  const reading = await openaiRequest(requestTimeout.tarotReading, signal => generateStructuredTarotReading({
    question: data.question,
    emotionalContext: data.emotionalContext,
    drawnCards,
    spreadType: data.spreadType,
    signal,
    depth: data.depth,
    originalReading: data.originalReading,
    additionalContext: data.additionalContext,
    spreadHistory: data.spreadHistory,
  }));
  if (!res.destroyed) res.json({ ...reading, source: "api" });
}));

/* ─── POST /tarot/chat ─────────────────────────────────────────── */

const cardDrawSchema = z.object({
  card: z.object({
    id: z.string(),
    name: z.string(),
    arcana: z.string(),
    suit: z.string().nullable().optional(),
    keywords: z.array(z.string()).max(MAX_CARD_KEYWORDS),
    upright: z.string(),
    reversed: z.string(),
  }),
  isReversed: z.boolean(),
  position: z.string(),
});

const chatMessageSchema = z.object({
  role: z.enum(["user", "assistant"]),
  content: z.string().min(1).max(4000),
});

export const chatInputSchema = z.object({
  originalQuestion: question,
  territory: z.string().min(1).max(200),
  emotionalContext: z.string().max(2000).nullish(),
  spreadType: z.enum([
    "single",
    "three",
    "relationship",
    "futureLover",
    "peachBlossom",
    "reconciliation",
    "trueHeart",
    "loveTree",
    "xRelationship",
  ]),
  cards: z.array(cardDrawSchema).min(1).max(10),
  initialReading: z.string().min(1).max(8000),
  messages: z.array(chatMessageSchema).max(40),
  followUp,
  spreadHistory: z.string().max(24000).optional(),
});

router.post("/tarot/chat", withAiLease(async (req, res) => {
  const parsed = chatInputSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Invalid input" });
    return;
  }

  const data = parsed.data;

  openaiCircuit.check();
  if (!await consumeAiBudget(req, res, { feature: "tarot_chat", dailyLimit: 20 })) {
    return;
  }

  // Rehydrate cards into the same DrawnCard shape the AI module expects
  // by matching the id back to the canonical deck where possible.
  const drawnCards: DrawnCard[] = data.cards.map((c) => {
    const canonical = TAROT_DECK.find((d) => d.id === c.card.id);
    return {
      card: canonical ?? {
        id: c.card.id,
        name: c.card.name,
        arcana: c.card.arcana as DrawnCard["card"]["arcana"],
        suit: (c.card.suit ?? null) as DrawnCard["card"]["suit"],
        keywords: c.card.keywords,
        upright: c.card.upright,
        reversed: c.card.reversed,
      },
      isReversed: c.isReversed,
      position: c.position,
    };
  });

  const message = await openaiRequest(requestTimeout.tarotChat, signal => generateTarotChatReply({
    originalQuestion: data.originalQuestion,
    territory: data.territory,
    emotionalContext: data.emotionalContext,
    spreadType: data.spreadType,
    cards: drawnCards,
    initialReading: data.initialReading,
    messages: data.messages,
    followUp: data.followUp,
    spreadHistory: data.spreadHistory,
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
