import type { ChatCompletionCreateParamsNonStreaming } from "openai/resources/chat/completions";
import type OpenAI from "openai";
import { getOpenAIClient, openaiModel } from "./openaiConfig.js";
import { withOpenAIModel } from "./openaiModels.js";

export function createChatCompletion(
  params: Omit<ChatCompletionCreateParamsNonStreaming, "model">,
  options: OpenAI.RequestOptions,
) {
  return withOpenAIModel("text", openaiModel, options.signal, model =>
    getOpenAIClient().chat.completions.create({
      ...params,
      model,
      // Keep the existing token cap available for visible text on Luna.
      ...(model === "gpt-6-luna" || model.startsWith("gpt-6-luna-") ? { reasoning_effort: "none" } : {}),
    }, options),
  );
}
