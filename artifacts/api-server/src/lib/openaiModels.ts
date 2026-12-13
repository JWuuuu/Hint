import { APIError } from "openai";
import { logger } from "./logger.js";

// Upgrade only Hint's configured aliases. Explicit custom models and snapshots
// stay pinned, even when the profile is enabled for the other services.
export const openaiModels = {
  text: { current: "gpt-4o-mini", next: "gpt-6-luna", retirement: Date.parse("2027-01-14") },
  speech: { current: "gpt-4o-mini-tts", next: "gpt-realtime-2.1-mini", retirement: Date.parse("2027-01-06") },
  transcription: { current: "gpt-4o-mini-transcribe", next: "gpt-transcribe", retirement: Date.parse("2027-02-26") },
} as const;
const upgrade = process.env.OPENAI_MODEL_PROFILE === "next";

export async function withOpenAIModel<T>(
  feature: keyof typeof openaiModels,
  configured: string,
  signal: AbortSignal | null | undefined,
  request: (model: string) => Promise<T>,
): Promise<T> {
  signal?.throwIfAborted();
  const { current, next, retirement } = openaiModels[feature];
  if (!upgrade || configured !== current) return request(configured);

  try {
    return await request(next);
  } catch (error) {
    signal?.throwIfAborted();
    // A lost response can still be billed. Only an explicit pre-generation
    // rejection is safe to replay under the original lease and deadline.
    if (!(error instanceof APIError) || error.status !== 404 || error.code !== "model_not_found") throw error;
    if (error.headers?.has("retry-after") || Date.now() >= retirement) throw error;
    logger.warn(`Using the previous ${feature} model after a model rejection.`);
    return request(current);
  }
}
