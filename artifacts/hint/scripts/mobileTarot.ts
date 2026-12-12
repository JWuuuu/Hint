import { copyFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { mobileCardBackFile, TAROT_CARD_BACK_FILES } from "../src/modules/tarot/logic/cardBacks";
import { DECK_ASSETS, tarotCardFileName } from "../src/modules/tarot/logic/cardImageMap";
import { RITUAL_TAROT_DECK } from "../src/modules/tarot/logic/createHiddenDeck";

export const mobileDecks = ["hint-classic", "sunset", "heritage", "ivory-gold"] as const;

// Copy only files the app resolves. The separate Classic preview adds its
// approved originals after the normal mobile build finishes.
export function copyMobileTarot(source: string, optimized: string, destination: string) {
  function copy(root: string, file: string) {
    const output = join(destination, file);
    mkdirSync(dirname(output), { recursive: true });
    copyFileSync(join(root, file), output);
  }

  for (const id of TAROT_CARD_BACK_FILES) {
    copy(optimized, join("card-backs", mobileCardBackFile(id)));
  }

  // Daily, archived readings and the image error fallback use the original prints.
  for (const id of [...mobileDecks, "original"] as const) {
    const deck = DECK_ASSETS[id];
    const root = id === "hint-classic" ? optimized : source;
    for (const { cardId } of RITUAL_TAROT_DECK) {
      const name = tarotCardFileName(cardId);
      if (!name) throw new Error(`Missing tarot image name for ${cardId}`);
      copy(root, join(deck.path, `${name}.${deck.extension}`));
    }
  }
}
