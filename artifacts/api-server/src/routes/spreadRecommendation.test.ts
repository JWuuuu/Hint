import express from "express";
import { IncomingMessage, ServerResponse } from "node:http";
import { Socket } from "node:net";
import { RecommendTarotSpreadResponse } from "@workspace/api-zod";
import { beforeEach, expect, it, vi } from "vitest";
import router from "./tarot";

const completion = vi.hoisted(() => vi.fn());
vi.mock("../lib/chatCompletion", () => ({ createChatCompletion: completion }));
vi.mock("@workspace/db", () => ({ pool: {}, db: {}, readingsTable: {} }));
vi.mock("../lib/durableBudget", async original => ({
  ...await original<object>(), takeBudget: async () => "fixture", releaseProviderLease: async () => {},
}));

const app = express();
app.use(express.json());
app.use((req, _res, next) => {
  req.deviceSession = { id: "test", ownerId: "fixture", expiresAt: new Date(Date.now() + 60000) };
  next();
});
app.use("/api", router);

function post(body: object) {
  const req = new IncomingMessage(new Socket());
  Object.defineProperty(req.socket, "remoteAddress", { value: "127.0.0.1" });
  req.method = "POST";
  req.url = "/api/tarot/spread-recommendation";
  const bytes = Buffer.from(JSON.stringify(body));
  req.headers = { "content-type": "application/json", "content-length": String(bytes.length) };
  const res = new ServerResponse(req);
  const result = new Promise<{ status: number; body: unknown }>(resolve => {
    res.end = (chunk?: unknown) => {
      resolve({ status: res.statusCode, body: JSON.parse(String(chunk)) });
      return res;
    };
    app(req, res);
  });
  req.push(bytes);
  req.complete = true;
  req.push(null);
  return result;
}

function reply(pick: object) {
  completion.mockResolvedValueOnce({
    choices: [{ finish_reason: "stop", message: { content: JSON.stringify({ ...pick, confidence: "high" }) } }],
  });
}

beforeEach(() => { completion.mockReset(); });

it("accepts a legacy request and keeps the reason in the question language", async () => {
  reply({ questionClass: "pastLove", spreadType: "reconciliation", reason: "Yes, definitely." });
  const result = await post({ question: "¿Volverá mi ex?", anonId: null });
  expect(result.status).toBe(200);
  expect(RecommendTarotSpreadResponse.parse(result.body)).toMatchObject({
    questionClass: "pastLove", spreadType: "reconciliation", reason: expect.stringContaining("relación pasada"),
    source: "api", confidence: "high",
  });
  expect(completion.mock.calls[0][0].messages[0].content).toContain("Timing is not Peach Blossom");
});

it.each(["relationship", "futureLover", "peachBlossom", "reconciliation", "trueHeart", "loveTree", "xRelationship"])(
  "rejects %s for timing and returns a localized reason", async spreadType => {
    reply({ questionClass: "timing", spreadType });
    const result = await post({ question: "Is now the right time to act?", language: "zh" });
    expect(result.status).toBe(200);
    expect(RecommendTarotSpreadResponse.parse(result.body)).toMatchObject({
      questionClass: "timing", spreadType: "three", reason: expect.stringContaining("时机"), source: "local",
    });
  },
);

it.each([
  { questionClass: "feelings", spreadType: "trueHeart" },
  { questionClass: "work", spreadType: "single" },
  { spreadType: "three" },
  { questionClass: "unknown", spreadType: "peachBlossom" },
])("checks the pair against the question before accepting it", async pick => {
  reply(pick);
  const result = await post({ question: "What should I know before my next job move?" });
  expect(result.body).toMatchObject({ questionClass: "work", spreadType: "three", source: "local" });
});

it("accepts an old response without a class in the public schema", () => {
  expect(RecommendTarotSpreadResponse.safeParse({
    spreadType: "three", reason: "Timing", focusLabel: "Timing", confidence: "medium", source: "api",
  }).success).toBe(true);
});

it("rejects an empty question before requesting a recommendation", async () => {
  expect((await post({ question: "  " })).status).toBe(400);
  expect(completion).not.toHaveBeenCalled();
});

it("maps a non-love class back to three even when both guesses suggest romance", async () => {
  reply({ questionClass: "general", spreadType: "trueHeart" });
  const result = await post({ question: "Are we compatible?" });
  expect(result.body).toMatchObject({ questionClass: "general", spreadType: "three", source: "local" });
});

it("uses a consistent model classification when the phrases have no opinion", async () => {
  reply({ questionClass: "feelings", spreadType: "trueHeart" });
  const result = await post({ question: "Could there be a spark beneath all that teasing?", language: "es" });
  expect(result.status).toBe(200);
  expect(RecommendTarotSpreadResponse.parse(result.body)).toMatchObject({
    questionClass: "feelings", spreadType: "trueHeart", source: "api",
    reason: expect.stringContaining("sentimientos"),
  });
});

it.each([
  ["How does my brother feel about me?", "feelings", "trueHeart"],
  ["Could there be a spark beneath all that teasing?", "feelings", "relationship"],
  ["Could there be a spark beneath all that teasing?", "work", "trueHeart"],
  ["Could there be a spark beneath all that teasing?", undefined, "trueHeart"],
])("keeps Three Card for guarded questions and invalid pairs", async (question, questionClass, spreadType) => {
  reply({ questionClass, spreadType });
  const result = await post({ question });
  expect(result.body).toMatchObject({ questionClass: "general", spreadType: "three", source: "local" });
});
