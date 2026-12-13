/**
 * AI tarot reader — calls OpenAI with the Hint persona.
 */

import type { DrawnCard } from "../logic/drawCards.js";
import {
  getOpenAIClient,
  openaiModel,
} from "../../../lib/openaiConfig.js";
import { HINT_SYSTEM_PROMPT, buildReadingPrompt } from "./tarotPrompt.js";

export interface TarotInterpretation {
  interpretation: string;
  emotionalQuote: string;
}

export async function generateTarotReading(params: {
  question: string;
  emotionalContext: string | null | undefined;
  drawnCards: DrawnCard[];
  spreadType: string;
  spreadHistory?: string;
  signal?: AbortSignal;
}): Promise<TarotInterpretation> {
  const userPrompt = buildReadingPrompt(params);

  const response = await getOpenAIClient().chat.completions.create({
    model: openaiModel,
    max_completion_tokens: 1024,
    messages: [
      { role: "system", content: HINT_SYSTEM_PROMPT },
      { role: "user", content: userPrompt },
    ],
  }, { signal: params.signal });

  const choice = response.choices[0];
  const fullText = choice?.message.content ?? "";
  if (choice?.finish_reason !== "stop" || choice.message.refusal || !fullText.trim()) {
    throw new Error("Tarot reading did not complete");
  }

  // The final line is the saved history summary. Don't create it from a
  // fragment of the letter if the provider omitted either part.
  const parts = fullText.trim().match(/^([\s\S]+)\r?\nQUOTE:[ \t]*([^\r\n]+)$/);
  const interpretation = parts?.[1].trim();
  const emotionalQuote = parts?.[2].trim().replace(/^["']|["']$/g, "").trim();
  if (!interpretation || !emotionalQuote) throw new Error("Tarot reading was incomplete");
  return { interpretation, emotionalQuote };
}
