import { Router, raw, type Request, type RequestHandler } from "express";
import { toFile } from "openai";
import { withOpenAIModel } from "../lib/openaiModels.js";
import { synthesizeSpeech } from "../lib/synthesizeSpeech.js";
import { openaiCircuit, openaiRequest } from "../lib/providerCircuit.js";
import { requestTimeout } from "../lib/requestPolicy.js";
import * as z from "zod";
import {
  getOpenAIClient,
  openaiApiKey,
  openaiTranscriptionModel,
} from "../lib/openaiConfig.js";
import { aiRequestSignal, consumeAiBudget, withAiLease } from "../lib/aiCostGuards.js";

const router = Router();

router.get("/speech/transcription/status", (_req, res) => {
  res.set("Cache-Control", "no-store").json({ available: Boolean(openaiApiKey) });
});

const audioTypes: Record<string, string> = {
  "audio/webm": "webm", "audio/ogg": "ogg", "audio/mp4": "m4a", "audio/x-m4a": "m4a", "audio/m4a": "m4a",
  "audio/aac": "m4a", "audio/mpeg": "mp3", "audio/wav": "wav", "audio/x-wav": "wav",
};
const audioType = (req: Request) => req.get("content-type")?.split(";")[0]?.trim().toLowerCase() ?? "";
const supportedAudio = (mime: string) => Object.hasOwn(audioTypes, mime);
// The app's Chinese is Simplified, but ISO 639-1 "zh" names no script, so the provider may answer in either.
// A prompt written in the wanted script is its documented way to choose one. It guides the recognition and
// converts nothing afterwards, so names and other-language words stay as they were recognised.
const simplifiedChinesePrompt = "以下是普通话的句子，用简体中文书写，其中的 English 词语保持原样。";
const traditionalChineseTag = /^zh-(hant|tw|hk|mo)\b/i;
const transcription: RequestHandler[] = [raw({ type: req => supportedAudio(audioType(req as Request)), limit: "4mb" }), withAiLease(async (req, res) => {
  const mime = audioType(req);
  if (!supportedAudio(mime)) { res.status(415).json({ error: "Unsupported audio format.", code: "UNSUPPORTED_AUDIO" }); return; }
  if (!Buffer.isBuffer(req.body) || !req.body.length) { res.status(400).json({ error: "The recording was empty.", code: "EMPTY_AUDIO" }); return; }
  // Region tags (en-US) arrive from native shells and d1fbcf8 clients.
  const tag = typeof req.query.language === "string" ? req.query.language : "en";
  const language = tag.split("-")[0]!.toLowerCase();
  if (!["en", "zh", "es", "ja", "ko"].includes(language)) { res.status(400).json({ error: "Unsupported language.", code: "UNSUPPORTED_LANGUAGE" }); return; }
  if (!openaiApiKey) { res.status(503).json({ error: "Voice transcription is not configured.", code: "SPEECH_UNAVAILABLE" }); return; }
  openaiCircuit.check();
  if (!await consumeAiBudget(req, res, { feature: "transcription", dailyLimit: 30 })) return;
  const signal = aiRequestSignal(req);
  const prompt = language === "zh" && !traditionalChineseTag.test(tag) ? simplifiedChinesePrompt : undefined;
  try {
    const result = await openaiRequest(requestTimeout.provider, async signal => {
      const file = await toFile(req.body, `voice.${audioTypes[mime]}`, { type: mime });
      return withOpenAIModel("transcription", openaiTranscriptionModel, signal, model =>
        getOpenAIClient().audio.transcriptions.create({
          model, file,
          ...(model === "gpt-transcribe" || model.startsWith("gpt-transcribe-")
            ? { languages: [language] }
            : { language }),
          response_format: "json", ...(prompt ? { prompt } : {}),
        }, { signal }),
      );
    });
    // Returned as recognised. Text that matches the prompt is never removed: a person can say those words.
    if (!signal.aborted && !res.destroyed) res.set("Cache-Control", "no-store").json({ text: result.text.trim() });
  } catch (error) {
    // A disconnected client needs no reply; provider failures go to the shared errorHandler (502/429).
    if (signal.aborted || res.destroyed) return;
    throw error;
  }
})];
router.post("/speech/transcription", ...transcription);
// Compatibility alias for builds from d1fbcf8, which upload to /api/transcribe; same handler and budget.
router.post("/transcribe", ...transcription);

const speechInputSchema = z.object({
  text: z.string().trim().min(1).max(4096),
});

router.post("/speech", withAiLease(async (req, res) => {
  const parsed = speechInputSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Invalid input" });
    return;
  }

  if (!openaiApiKey) {
    res.status(503).json({ error: "Speech is not configured.", code: "SPEECH_UNAVAILABLE" });
    return;
  }
  openaiCircuit.check();
  if (!await consumeAiBudget(req, res, { feature: "speech", dailyLimit: 10 })) {
    return;
  }

  const audio = await openaiRequest(requestTimeout.provider, async signal => {
    const bytes = await synthesizeSpeech(parsed.data.text, signal);
    if (!bytes.length) throw new Error("No speech returned");
    return bytes;
  });

  res
    .status(200)
    .set({
      "Content-Type": "audio/mpeg",
      "Content-Length": String(audio.byteLength),
      "Cache-Control": "no-store",
    })
    .send(audio);
}));

export default router;
