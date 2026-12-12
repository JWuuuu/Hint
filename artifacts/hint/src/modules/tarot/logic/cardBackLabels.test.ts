import { expect, it } from "vitest";
import { LANGUAGE_OPTIONS } from "../../../lib/i18n";
import { TAROT_CARD_BACK_CHOICES } from "./cardBacks";
import { cardBackLabel } from "./cardBackLabels";

it.each(LANGUAGE_OPTIONS)("names every distinct back in $code", ({ code }) => {
  const labels = TAROT_CARD_BACK_CHOICES.map(back => cardBackLabel(back, code));
  expect(new Set(labels).size).toBe(labels.length);
  for (const back of TAROT_CARD_BACK_CHOICES) {
    const label = cardBackLabel(back, code);
    expect(label).not.toMatch(/undefined|\.png|_/);
    if (code !== "en") expect(label).not.toBe(cardBackLabel(back, "en"));
    if (code === "zh" || code === "ja" || code === "ko") expect(label).not.toMatch(/[a-z]/i);
  }
});
