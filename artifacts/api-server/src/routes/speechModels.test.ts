import { IncomingMessage, ServerResponse } from "node:http";
import { Socket } from "node:net";
import express from "express";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const budget = vi.hoisted(() => vi.fn(async () => true));
vi.mock("@workspace/db", () => ({ pool: {} }));
vi.mock("../lib/aiCostGuards.js", async original => ({ ...await original<object>(), consumeAiBudget: budget }));
vi.mock("../lib/logger", () => ({ logger: { warn: vi.fn(), error: vi.fn() } }));
const send = vi.fn<typeof fetch>();

beforeEach(() => {
  vi.resetModules();
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-13T00:00:00Z"));
  vi.stubEnv("AI_INTEGRATIONS_OPENAI_API_KEY", "offline");
  vi.stubEnv("AI_INTEGRATIONS_OPENAI_BASE_URL", "https://fixture.invalid/v1");
  vi.stubEnv("OPENAI_MODEL_PROFILE", "next");
  vi.stubEnv("OPENAI_TTS_MODEL", "gpt-4o-mini-tts");
  vi.stubEnv("OPENAI_TRANSCRIPTION_MODEL", "gpt-4o-mini-transcribe");
  vi.stubGlobal("fetch", Object.assign(send, { Response }));
  vi.stubGlobal("WebSocket", vi.fn());
  send.mockReset();
  budget.mockClear();
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

// Use the real raw body parser and SDK multipart encoding without opening a socket.
async function post(path: string) {
  const { default: speech } = await import("./speech");
  const { errorHandler } = await import("../lib/errorHandler");
  const app = express();
  app.use(express.json(), speech, errorHandler);
  const req = new IncomingMessage(new Socket());
  req.method = "POST";
  req.url = path;
  const reading = path === "/speech";
  const bytes = Buffer.from(reading ? JSON.stringify({ text: "Read this." }) : "audio bytes");
  req.headers = { "content-length": String(bytes.length), "content-type": reading ? "application/json" : "audio/x-m4a" };
  const res = new ServerResponse(req);
  const body = await new Promise<string>(resolve => {
    res.end = (chunk?: unknown) => { resolve(String(chunk)); return res; };
    app(req, res);
    req.push(bytes);
    req.complete = true;
    req.push(null);
  });
  return { status: res.statusCode, type: res.getHeader("content-type"), body };
}

function upload(attempt: number) {
  const [url, options] = send.mock.calls[attempt]!;
  expect(String(url)).toBe("https://fixture.invalid/v1/audio/transcriptions");
  return options?.body as FormData;
}

function missingModel() {
  return Response.json({ error: { code: "model_not_found", message: "private" } }, { status: 404 });
}

it("uploads a voice clip with the new language field and the existing script prompt", async () => {
  send.mockResolvedValueOnce(Response.json({ text: " 今天的天空很蓝。 " }));
  const response = await post("/speech/transcription?language=zh-CN");
  expect(response.status).toBe(200);
  expect(JSON.parse(response.body)).toEqual({ text: "今天的天空很蓝。" });
  const data = upload(0);
  expect(data.get("model")).toBe("gpt-transcribe");
  expect(data.getAll("languages[]")).toEqual(["zh"]);
  expect(data.has("language")).toBe(false);
  expect(data.get("prompt")).toContain("简体中文");
  expect((data.get("file") as File).name).toBe("voice.m4a");
  expect(send).toHaveBeenCalledOnce();
});

it("switches the multipart language field on fallback and charges one budget", async () => {
  send.mockResolvedValueOnce(missingModel()).mockResolvedValueOnce(Response.json({ text: "原文" }));
  const response = await post("/transcribe?language=zh-TW");
  expect(response.status).toBe(200);
  expect(JSON.parse(response.body)).toEqual({ text: "原文" });
  expect(send).toHaveBeenCalledTimes(2);
  expect(budget).toHaveBeenCalledOnce();
  expect(upload(0).get("languages[]")).toBe("zh");
  expect(upload(1).get("language")).toBe("zh");
  expect(upload(1).has("languages[]")).toBe(false);
  expect(upload(1).get("model")).toBe("gpt-4o-mini-transcribe");
  for (const data of [upload(0), upload(1)]) {
    expect(data.has("prompt")).toBe(false);
    expect(await (data.get("file") as File).text()).toBe("audio bytes");
  }
});

it("uses the shared unavailable response when the transcription fallback has retired", async () => {
  vi.setSystemTime(new Date("2027-02-26T00:00:00Z"));
  send.mockResolvedValueOnce(missingModel());
  const response = await post("/speech/transcription?language=en");
  expect(response.status).toBe(502);
  expect(JSON.parse(response.body).code).toBe("PROVIDER_UNAVAILABLE");
  expect(response.body).not.toContain("private");
  expect(send).toHaveBeenCalledOnce();
});

it("keeps MP3 speech unchanged until activation", async () => {
  vi.stubEnv("OPENAI_MODEL_PROFILE", undefined);
  send.mockResolvedValueOnce(new Response("mock mp3"));
  expect(await post("/speech")).toEqual({ status: 200, type: "audio/mpeg", body: "mock mp3" });
  expect(JSON.parse(String(send.mock.calls[0]![1]?.body)).model).toBe("gpt-4o-mini-tts");
  expect(WebSocket).not.toHaveBeenCalled();
});

it("does not consume a speech budget or try either provider without credentials", async () => {
  vi.stubEnv("AI_INTEGRATIONS_OPENAI_API_KEY", "");
  expect((await post("/speech")).status).toBe(503);
  expect(budget).not.toHaveBeenCalled();
  expect(send).not.toHaveBeenCalled();
  expect(WebSocket).not.toHaveBeenCalled();
});
