import { spawnSync } from "node:child_process";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

class SpeechSocket extends EventTarget {
  static current: SpeechSocket;
  send = vi.fn();
  close = vi.fn();
  constructor(readonly url: string) {
    super();
    SpeechSocket.current = this;
  }
  receive(event: unknown) {
    this.dispatchEvent(new MessageEvent("message", { data: JSON.stringify(event) }));
  }
}

beforeEach(() => {
  vi.resetModules();
  vi.stubEnv("AI_INTEGRATIONS_OPENAI_API_KEY", "test-only");
  vi.stubEnv("AI_INTEGRATIONS_OPENAI_BASE_URL", "https://speech.invalid/v1");
  vi.stubEnv("OPENAI_MODEL_PROFILE", "next");
  vi.stubEnv("OPENAI_TTS_MODEL", "gpt-4o-mini-tts");
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("Unexpected HTTP request")));
  vi.stubEnv("OPENAI_TTS_VOICE", "coral");
  vi.stubGlobal("WebSocket", SpeechSocket);
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

async function startSpeech() {
  const { synthesizeSpeech } = await import("./synthesizeSpeech.js");
  const controller = new AbortController();
  const audio = synthesizeSpeech("Should I wait?", controller.signal);
  const socket = SpeechSocket.current;
  socket.receive({ type: "session.created" });
  return { socket, audio, controller };
}

it("requests one read-aloud response and closes on cancellation", async () => {
  const { socket, audio, controller } = await startSpeech();
  expect(socket.url).toBe("wss://speech.invalid/v1/realtime?model=gpt-realtime-2.1-mini");
  expect(socket.send).toHaveBeenCalledOnce();
  expect(JSON.parse(socket.send.mock.calls[0]![0])).toMatchObject({
    type: "response.create",
    response: {
      instructions: expect.stringContaining("verbatim"),
      conversation: "none", output_modalities: ["audio"],
      audio: { output: { voice: "coral", format: { type: "audio/pcm", rate: 24000 } } },
      input: [{ role: "user", content: [{ type: "input_text", text: "Should I wait?" }] }],
    },
  });
  controller.abort();
  await expect(audio).rejects.toMatchObject({ name: "AbortError" });
  expect(socket.close).toHaveBeenCalledOnce();
});

it.each(["failed", "incomplete", "completed", "close", "rate_limit_exceeded"])("rejects missing or partial audio on %s", async status => {
  const { socket, audio } = await startSpeech();
  if (status !== "completed") socket.receive({ type: "response.output_audio.delta", delta: "AAAAAA==" });
  if (status === "close") socket.dispatchEvent(new Event("close"));
  else if (status === "rate_limit_exceeded") socket.receive({ type: "error", error: { code: status, message: "private" } });
  else socket.receive({ type: "response.done", response: { status } });
  await expect(audio).rejects.toMatchObject({ status: status === "rate_limit_exceeded" ? 429 : 502 });
  expect(socket.close).toHaveBeenCalledOnce();
});

const encoders = spawnSync("ffmpeg", ["-hide_banner", "-encoders"], { encoding: "utf8" });
it.skipIf(!encoders.stdout?.includes("libmp3lame"))("returns playable MP3 from multiple PCM events", async () => {
  const { socket, audio } = await startSpeech();
  const delta = Buffer.alloc(24_000).toString("base64");
  socket.receive({ type: "response.output_audio.delta", delta });
  socket.receive({ type: "response.output_audio.delta", delta });
  socket.receive({ type: "response.done", response: { status: "completed" } });
  const decoded = spawnSync("ffmpeg", ["-v", "error", "-f", "mp3", "-i", "pipe:0", "-f", "s16le", "pipe:1"], { input: await audio });
  expect(decoded.status).toBe(0);
  expect(decoded.stdout.length).toBeGreaterThanOrEqual(48_000);
  expect(decoded.stdout.length).toBeLessThan(52_000);
  expect(socket.close).toHaveBeenCalledOnce();
});

it("fails cleanly when the MP3 encoder is missing", async () => {
  const { socket, audio } = await startSpeech();
  vi.stubEnv("PATH", "/no-encoder-here");
  socket.receive({ type: "response.output_audio.delta", delta: "AAAAAA==" });
  socket.receive({ type: "response.done", response: { status: "completed" } });
  await expect(audio).rejects.toMatchObject({ status: 502 });
  expect(socket.close).toHaveBeenCalledOnce();
});

it("uses the MP3 endpoint once on explicit model rejection before generation", async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-13T00:00:00Z"));
  vi.mocked(fetch).mockResolvedValueOnce(new Response("test-mp3"));
  const { socket, audio } = await startSpeech();
  socket.receive({ type: "error", error: { code: "model_not_found" } });
  expect((await audio).toString()).toBe("test-mp3");
  expect(socket.close).toHaveBeenCalledOnce();
  expect(fetch).toHaveBeenCalledOnce();
  const [url, options] = vi.mocked(fetch).mock.calls[0]!;
  expect(String(url)).toBe("https://speech.invalid/v1/audio/speech");
  expect(JSON.parse(String(options?.body))).toMatchObject({
    model: "gpt-4o-mini-tts", input: "Should I wait?", voice: "coral", response_format: "mp3",
  });
});

it.each(["started", "retired"])("never falls back to paid speech when %s", async reason => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(reason === "started" ? "2026-12-13T00:00:00Z" : "2027-01-06T00:00:00Z"));
  const { socket, audio } = await startSpeech();
  if (reason === "started") socket.receive({ type: "response.created" });
  socket.receive({ type: "error", error: { code: "model_not_found" } });
  await expect(audio).rejects.toThrow();
  expect(fetch).not.toHaveBeenCalled();
  expect(socket.close).toHaveBeenCalledOnce();
});

it("closes the Realtime stream at the existing provider deadline without a second request", async () => {
  const { synthesizeSpeech } = await import("./synthesizeSpeech.js");
  const { openaiRequest } = await import("./providerCircuit.js");
  const { requestTimeout } = await import("./requestPolicy.js");
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  const reply = openaiRequest(requestTimeout.provider, signal => synthesizeSpeech("Read aloud.", signal));
  const failure = expect(reply).rejects.toMatchObject({ name: "ProviderUnavailable", status: 502 });
  await vi.advanceTimersByTimeAsync(requestTimeout.provider - 1);
  const socket = SpeechSocket.current;
  expect(socket.close).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(1);
  await failure;
  expect(socket.close).toHaveBeenCalledOnce();
  expect(fetch).not.toHaveBeenCalled();
});
