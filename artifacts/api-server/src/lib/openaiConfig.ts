import OpenAI from "openai";
import { openaiModels } from "./openaiModels.js";
import { requestTimeout } from "./requestPolicy";

export const openaiApiKey =
  process.env.AI_INTEGRATIONS_OPENAI_API_KEY ?? process.env.OPENAI_API_KEY;

export const openaiBaseURL =
  process.env.AI_INTEGRATIONS_OPENAI_BASE_URL ??
  process.env.OPENAI_BASE_URL ??
  undefined;

export const openaiModel = process.env.OPENAI_MODEL ?? openaiModels.text.current;

export const openaiTtsModel =
  process.env.OPENAI_TTS_MODEL ?? openaiModels.speech.current;

export const openaiTtsVoice = process.env.OPENAI_TTS_VOICE ?? "coral";

/** Server speech-to-text for devices without working on-device recognition. */
export const openaiTranscriptionModel =
  process.env.OPENAI_TRANSCRIPTION_MODEL ||
  // Name used by the d1fbcf8 deployment config.
  process.env.OPENAI_TRANSCRIBE_MODEL ||
  openaiModels.transcription.current;

export function requireOpenAIKey(): string {
  if (!openaiApiKey) {
    throw new Error("Missing OpenAI credentials. Set OPENAI_API_KEY.");
  }

  return openaiApiKey;
}

let openaiClient: OpenAI | null = null;

export function getOpenAIClient(): OpenAI {
  openaiClient ??= new OpenAI({
    apiKey: requireOpenAIKey(),
    baseURL: openaiBaseURL,
    // Calls can already be billed if the reply is lost. The user controls resends.
    maxRetries: 0,
    timeout: requestTimeout.provider,
  });

  return openaiClient;
}
