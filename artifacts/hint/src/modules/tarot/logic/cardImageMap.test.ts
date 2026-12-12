import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { RITUAL_TAROT_DECK } from "./createHiddenDeck";
import { getTarotCardImage, preferredCardFace, readingCardFace } from "./cardImageMap";

describe("Tarot card artwork", () => {
  it("keeps new draws distinct while resolving both retired choices", () => {
    expect(preferredCardFace("original")).toBe("heritage");
    expect(preferredCardFace("hint-card-2")).toBe("hint-classic");
    expect(preferredCardFace("unknown")).toBe("hint-classic");
    const urls = new Set<string>();
    const images = new Set<string>();
    for (const { cardId } of RITUAL_TAROT_DECK) {
      for (const deck of ["hint-classic", "sunset", "heritage", "ivory-gold"] as const) {
        const url = getTarotCardImage(cardId, deck);
        expect(url).toContain("/decks/" + deck + "/cards/");
        urls.add(url!);
        const path = url!.slice(url!.indexOf("/brand/")).split("?")[0];
        const bytes = readFileSync(new URL("../../../../public" + path, import.meta.url));
        images.add(createHash("sha256").update(bytes).digest("hex"));
      }
      expect(getTarotCardImage(cardId, "hint-card-2")).toBe(getTarotCardImage(cardId, "hint-classic"));
    }
    expect(urls.size).toBe(312);
    expect(images.size).toBe(312);
    for (const id of ["missing", "constructor", "ten-cups-extra"]) {
      expect(getTarotCardImage(id, "sunset")).toBeNull();
    }
  });

  it("keeps the Seven and Eight of Wands on separate Ivory Gold faces", () => {
    expect(getTarotCardImage("seven-wands", "ivory-gold")).toContain("/ivory-gold/cards/Wands07.webp");
    expect(getTarotCardImage("eight-wands", "ivory-gold")).toContain("/ivory-gold/cards/Wands08.webp");
    expect(getTarotCardImage("eight-wands-extra", "ivory-gold")).toBeNull();
  });

  it("uses the saved room, then the archived face, then the original print", () => {
    expect(readingCardFace({ roomDesign: { cardArtId: "sunset" }, cardArtId: "original" })).toBe("sunset");
    expect(readingCardFace({ cardArtId: "heritage" })).toBe("heritage");
    expect(readingCardFace({})).toBe("original");
  });
});
