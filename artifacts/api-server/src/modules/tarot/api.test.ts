import { openaiCircuit } from "../../lib/providerCircuit";
import express from "express";
import type { Server } from "node:http";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import router from "../../routes/tarot.js";
import { deck } from "./data/deck.js";
import { errorHandler } from "../../lib/errorHandler";

const ai = vi.hoisted(() => ({ reading: vi.fn(), chat: vi.fn(), narrative: vi.fn(), admit: vi.fn() }));
vi.mock("@workspace/db", () => ({ db: {}, readingsTable: {} }));
vi.mock("../../lib/logger.js", () => ({ logger: { error: vi.fn() } }));
vi.mock("../../lib/aiCostGuards.js", async (original) => ({ ...await original<object>(), consumeAiBudget: ai.admit }));
vi.mock("./ai/structuredTarotReader.js", async (original) => ({ ...await original<object>(), generateStructuredTarotReading: ai.reading }));
vi.mock("./chat/chatReader.js", () => ({ generateTarotChatReply: ai.chat }));
vi.mock("./ai/tarotReader.js", () => ({ generateTarotReading: ai.narrative }));

let server: Server;
let url: string;
const cards = deck.slice(0, 3).map((card, index) => ({ cardId: card.id, name: card.name, orientation: index === 1 ? "reversed" : "upright", position: `Position ${index + 1}` }));
const readingInput = { question: "What should I notice?", spreadType: "three", requiredCardCount: 3, cards };
const chatInput = { originalQuestion: readingInput.question, territory: "Clarity", spreadType: "three", cards: deck.slice(0, 3).map((card, index) => ({ card, isReversed: index === 1, position: cards[index]!.position })), initialReading: "A complete initial reading.", messages: [], followUp: "What is the next step?" };
async function post(path: string, body: unknown, signal?: AbortSignal) {
  return fetch(`${url}${path}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal });
}
beforeAll(async () => {
  const app = express();
  app.use(express.json());
  app.use(router);
  app.use(errorHandler);
  server = app.listen(0, "127.0.0.1");
  await new Promise<void>((resolve) => server.once("listening", resolve));
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("Missing test server");
  url = `http://127.0.0.1:${address.port}`;
});
afterAll(async () => { server.closeAllConnections(); await new Promise<void>((resolve) => server.close(() => resolve())); });
beforeEach(() => {
  openaiCircuit.reset(); ai.reading.mockReset(); ai.chat.mockReset(); ai.narrative.mockReset(); ai.admit.mockReset().mockResolvedValue(true); });

describe("Tarot HTTP response provenance", () => {
  it.each([
    ["/tarot/structured-reading", { ...readingInput, cards: Array(200).fill({}) }],
    ["/tarot/structured-reading", { ...readingInput, cards: [{ ...cards[0], keywords: Array(17).fill("extra") }] }],
    ["/tarot/chat", { ...chatInput, cards: Array(200).fill({}) }],
    ["/tarot/chat", { ...chatInput, messages: Array(200).fill({}) }],
    ["/tarot/chat", { ...chatInput, cards: [{ ...chatInput.cards[0], card: { ...deck[0], keywords: Array(17).fill("extra") } }] }],
  ])("returns a safe 400 for oversized collections at %s before provider admission", async (path, body) => {
    const response = await post(path as string, body);
    expect(response.status).toBe(400);
    const value = await response.json() as { error: string };
    expect(value).toEqual({ error: expect.any(String) });
    expect(value.error).not.toContain("extra");
    expect(ai.admit).not.toHaveBeenCalled();
    expect(ai.reading).not.toHaveBeenCalled();
    expect(ai.chat).not.toHaveBeenCalled();
    expect(ai.narrative).not.toHaveBeenCalled();
  });

  it("passes saved spreads through initial readings, detailed readings, and follow-ups", async () => {
    const spreadHistory = JSON.stringify({ availableReadings: 1, includedReadings: 1, omittedReadings: 0,
      readings: [{ id: "earlier", question: "Will we reconnect this month?", cards }] });
    ai.narrative.mockResolvedValue({ interpretation: "A reading", emotionalQuote: "A conclusion" });
    ai.reading.mockResolvedValue({ overall_summary: "Provider answer" });
    ai.chat.mockResolvedValue("An overall synthesis.");
    expect((await post("/tarot/reading", { question: readingInput.question, spreadType: "single", spreadHistory })).status).toBe(200);
    expect(ai.narrative).toHaveBeenCalledWith(expect.objectContaining({ spreadHistory }));
    expect((await post("/tarot/structured-reading", { ...readingInput, spreadHistory })).status).toBe(200);
    expect(ai.reading).toHaveBeenLastCalledWith(expect.objectContaining({ spreadHistory }));
    const originalReading = { signal_type: "mixed_signal", overall_summary: "Unclear.",
      cards: cards.map((card) => ({ card_name: card.name, position: card.position, orientation: card.orientation, meaning: "Symbolic reference." })),
      final_action_advice: "Timing is uncertain.", follow_up_invitation: "Which part?" };
    expect((await post("/tarot/structured-reading", { ...readingInput, depth: "detailed", originalReading, spreadHistory })).status).toBe(200);
    expect(ai.reading).toHaveBeenLastCalledWith(expect.objectContaining({ depth: "detailed", spreadHistory }));
    expect((await post("/tarot/chat", { ...chatInput, followUp: "Based on all our spreads, what do you think?", spreadHistory })).status).toBe(200);
    expect(ai.chat).toHaveBeenCalledWith(expect.objectContaining({ spreadHistory }));
  });
  it.each(["/tarot/reading", "/tarot/structured-reading", "/tarot/chat"])("rejects oversized history at %s before calling the provider", async (path) => {
    const response = await post(path, { ...readingInput, ...chatInput, spreadHistory: "x".repeat(24001) });
    expect(response.status).toBe(400);
    expect(ai.reading).not.toHaveBeenCalled();
    expect(ai.narrative).not.toHaveBeenCalled();
    expect(ai.chat).not.toHaveBeenCalled();
  });
  it("marks a successful provider response as api", async () => {
    ai.reading.mockResolvedValue({ overall_summary: "Provider answer" });
    const response = await post("/tarot/structured-reading", readingInput);
    expect(await response.json()).toMatchObject({ source: "api", overall_summary: "Provider answer" });
  });
  it("keeps a failed reading retryable without returning a substitute letter", async () => {
    ai.reading.mockRejectedValue(new Error("Provider unavailable"));
    const response = await post("/tarot/structured-reading", readingInput);
    expect(response.status).toBe(502);
    const body = await response.json();
    expect(body).toMatchObject({ code: "PROVIDER_UNAVAILABLE", retryable: true });
    expect(body).not.toHaveProperty("cards");
    expect(JSON.stringify(body)).not.toContain(readingInput.question);
  });
  it("requires the original cards for detail and reports provider failure without a fake upgrade", async () => {
    const originalReading = {
      signal_type: "mixed_signal", overall_summary: "Take one thoughtful step.",
      cards: cards.map((card) => ({ card_name: card.name, position: card.position, orientation: card.orientation, meaning: "A concise meaning." })),
      final_action_advice: "Leave time to listen.", follow_up_invitation: "What next?",
    };
    expect((await post("/tarot/structured-reading", { ...readingInput, depth: "detailed" })).status).toBe(400);
    ai.reading.mockRejectedValue(new Error("Provider unavailable"));
    const additionalContext = "I have fifteen minutes after work.";
    const response = await post("/tarot/structured-reading", { ...readingInput, depth: "detailed", originalReading, additionalContext });
    expect(response.status).toBe(502);
    expect(await response.json()).not.toHaveProperty("source", "local");
    expect(ai.reading).toHaveBeenCalledWith(expect.objectContaining({ depth: "detailed", originalReading, additionalContext }));
    expect((await post("/tarot/structured-reading", { ...readingInput, depth: "detailed", originalReading, additionalContext: "a".repeat(601) })).status).toBe(400);
    const changed = { ...originalReading, cards: [...originalReading.cards].reverse() };
    expect((await post("/tarot/structured-reading", { ...readingInput, depth: "detailed", originalReading: changed })).status).toBe(400);
  });
  it("keeps failed chat distinguishable from a provider reply", async () => {
    ai.chat.mockRejectedValueOnce(new Error("Offline"));
    expect(await (await post("/tarot/chat", chatInput)).json()).toMatchObject({ code: "PROVIDER_UNAVAILABLE", retryable: true });
    ai.chat.mockResolvedValueOnce("A complete provider reply.");
    expect(await (await post("/tarot/chat", chatInput)).json()).toMatchObject({ source: "api", message: "A complete provider reply." });
  });
  it.each(["reading", "chat"] as const)("aborts the %s provider request when the phone disconnects", async (kind) => {
    let resolveSignal!: (signal: AbortSignal) => void;
    const started = new Promise<AbortSignal>((resolve) => { resolveSignal = resolve; });
    ai[kind].mockImplementation(({ signal }: { signal: AbortSignal }) => new Promise((_, reject) => {
      resolveSignal(signal);
      signal.addEventListener("abort", () => reject(new Error("Cancelled")), { once: true });
    }));
    const controller = new AbortController();
    const pending = post(kind === "reading" ? "/tarot/structured-reading" : "/tarot/chat", kind === "reading" ? readingInput : chatInput, controller.signal).catch(() => undefined);
    const signal = await started;
    controller.abort();
    await pending;
    await vi.waitFor(() => expect(signal.aborted).toBe(true));
  });
});
