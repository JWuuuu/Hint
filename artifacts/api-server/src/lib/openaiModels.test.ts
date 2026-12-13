import { afterEach, beforeEach, expect, it, vi } from "vitest";

const send = vi.fn<typeof fetch>();
const warn = vi.hoisted(() => vi.fn());
vi.mock("./logger.js", () => ({ logger: { warn } }));

beforeEach(() => {
  vi.resetModules();
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-13T00:00:00Z"));
  vi.stubEnv("AI_INTEGRATIONS_OPENAI_API_KEY", "offline");
  vi.stubEnv("AI_INTEGRATIONS_OPENAI_BASE_URL", "https://fixture.invalid/v1");
  vi.stubEnv("OPENAI_MODEL_PROFILE", "next");
  vi.stubEnv("OPENAI_MODEL", "gpt-4o-mini");
  vi.stubGlobal("fetch", send);
  send.mockReset();
  warn.mockClear();
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

function reply() {
  return Response.json({ choices: [{ finish_reason: "stop", message: { content: "A quiet moment." } }] });
}

function rejected(status = 404, code = "model_not_found", headers?: Record<string, string>) {
  return Response.json({ error: { code, message: "private upstream detail" } }, { status, headers });
}

async function ask(signal?: AbortSignal) {
  const { generateAmbientChatReply } = await import("../modules/hint/chat/ambientReader.js");
  return generateAmbientChatReply({ messages: [], followUp: "How do I unwind?", signal });
}

function body(attempt: number) {
  return JSON.parse(String(send.mock.calls[attempt]![1]?.body));
}

it.each([
  [undefined, undefined, "gpt-4o-mini"],
  [undefined, "gpt-4o-mini", "gpt-4o-mini"],
  ["unexpected", "gpt-4o-mini", "gpt-4o-mini"],
  ["next", undefined, "gpt-6-luna"],
  ["next", "gpt-4o-mini", "gpt-6-luna"],
  [undefined, "gpt-6-luna", "gpt-6-luna"],
  ["next", "custom", "custom"],
])("builds Ask with profile %s and model %s", async (profile, configured, expected) => {
  vi.stubEnv("OPENAI_MODEL_PROFILE", profile);
  vi.stubEnv("OPENAI_MODEL", configured);
  send.mockResolvedValueOnce(reply());
  expect(await ask()).toBe("A quiet moment.");
  expect(send).toHaveBeenCalledOnce();
  expect(body(0)).toMatchObject({ model: expected, max_completion_tokens: 600 });
  if (expected === "gpt-6-luna") expect(body(0).reasoning_effort).toBe("none");
  else expect(body(0)).not.toHaveProperty("reasoning_effort");
});

it("preserves the exact Ask prompt and token cap when the new model is unavailable", async () => {
  send.mockResolvedValueOnce(rejected()).mockResolvedValueOnce(reply());
  expect(await ask()).toBe("A quiet moment.");
  expect(send).toHaveBeenCalledTimes(2);
  expect(body(1).model).toBe("gpt-4o-mini");
  expect(body(1)).not.toHaveProperty("reasoning_effort");
  expect(body(0)).toEqual({ ...body(1), model: "gpt-6-luna", reasoning_effort: "none" });
  expect(warn).toHaveBeenCalledOnce();
  expect(JSON.stringify(warn.mock.calls)).not.toMatch(/private|unwind|offline/);
});

it("stops after one fallback rejection", async () => {
  send.mockResolvedValueOnce(rejected()).mockResolvedValueOnce(rejected());
  await expect(ask()).rejects.toMatchObject({ status: 404 });
  expect(send).toHaveBeenCalledTimes(2);
});

it.each([
  [400, "invalid_request_error"], [401, "invalid_api_key"], [403, "permission_denied"],
  [404, "unknown_endpoint"], [429, "rate_limit_exceeded"], [503, "server_error"],
] as const)("does not switch on %d %s", async (status, code) => {
  send.mockResolvedValueOnce(rejected(status, code));
  await expect(ask()).rejects.toMatchObject({ status });
  expect(send).toHaveBeenCalledOnce();
});

it("respects provider backoff even on explicit model rejection", async () => {
  send.mockResolvedValueOnce(rejected(404, "model_not_found", { "Retry-After": "60" }));
  await expect(ask()).rejects.toMatchObject({ status: 404 });
  expect(send).toHaveBeenCalledOnce();
});

it("never replays a lost reply or a cancelled request", async () => {
  send.mockRejectedValueOnce(new TypeError("fetch failed"));
  await expect(ask()).rejects.toThrow();
  expect(send).toHaveBeenCalledOnce();
  const controller = new AbortController();
  send.mockImplementationOnce(async () => { controller.abort(); return rejected(); });
  await expect(ask(controller.signal)).rejects.toMatchObject({ name: "AbortError" });
  expect(send).toHaveBeenCalledTimes(2);
});

it("does not fall back after the old text model shuts down", async () => {
  vi.setSystemTime(new Date("2027-01-14T00:00:00Z"));
  send.mockResolvedValueOnce(rejected());
  await expect(ask()).rejects.toMatchObject({ status: 404 });
  expect(send).toHaveBeenCalledOnce();
});

it("leaves custom overrides alone and honors the existing transcription alias", async () => {
  vi.stubEnv("OPENAI_TTS_MODEL", "custom-voice-model");
  vi.stubEnv("OPENAI_TTS_VOICE", "sage");
  vi.stubEnv("OPENAI_TRANSCRIPTION_MODEL", undefined);
  vi.stubEnv("OPENAI_TRANSCRIBE_MODEL", "alias");
  const config = await import("./openaiConfig.js");
  expect(config.openaiTtsModel).toBe("custom-voice-model");
  expect(config.openaiTtsVoice).toBe("sage");
  expect(config.openaiTranscriptionModel).toBe("alias");
  vi.stubEnv("OPENAI_TRANSCRIPTION_MODEL", "current");
  vi.resetModules();
  expect((await import("./openaiConfig.js")).openaiTranscriptionModel).toBe("current");
});

it.each([
  ["single", [1], "I have ten minutes a day to learn piano. What should I focus on?"],
  ["three", [7, -12, 20], "Will I hear about the interview this week?"],
  ["relationship", [6, -18, 14], "Does talking again mean we are getting back together?"],
  ["three", [9, -4, 17], "Should I join a writing group or finish the draft alone?"],
  ["relationship", [8, -16, 19], "我跟朋友吵架後，這週適合主動聯絡嗎？"],
] as const)("keeps the %s reading prompt, cards and schema identical for %j", async (spreadType, indexes, question) => {
  const { deck } = await import("../modules/tarot/data/deck.js");
  const { spreads } = await import("../modules/tarot/data/spreads.js");
  const { generateStructuredTarotReading } = await import("../modules/tarot/ai/structuredTarotReader.js");
  const drawnCards = indexes.map((index, position) => ({
    card: deck[Math.abs(index)]!, isReversed: index < 0, position: spreads[spreadType]!.positions[position]!.name,
  }));
  // Stop at the transport boundary on each attempt. No synthetic reading is graded.
  send.mockResolvedValueOnce(rejected()).mockResolvedValueOnce(rejected(400, "fixture"));
  await expect(generateStructuredTarotReading({ question, drawnCards, spreadType, emotionalContext: null }))
    .rejects.toMatchObject({ status: 400 });
  expect(body(1)).toMatchObject({
    model: "gpt-4o-mini", max_completion_tokens: 1100 + 240 * indexes.length,
    response_format: { type: "json_schema", json_schema: { strict: true } },
  });
  expect(body(0)).toEqual({ ...body(1), model: "gpt-6-luna", reasoning_effort: "none" });
});
