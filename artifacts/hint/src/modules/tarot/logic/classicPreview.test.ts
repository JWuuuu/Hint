// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";

afterEach(() => { vi.unstubAllGlobals(); vi.resetModules(); localStorage.clear(); });

it.each([false, true])("keeps the Classic archive separate with preview enabled = %s", async enabled => {
  vi.stubGlobal("__HINT_CLASSIC_PREVIEW__", enabled);
  const { CARD_FACE_STYLES } = await import("../../hold/useHoldFlow");
  const { RITUAL_TAROT_DECK } = await import("./createHiddenDeck");
  const { getTarotCardImage, preferredCardFace } = await import("./cardImageMap");
  const { saveLocalTarotReading, getLocalTarotReading } = await import("../../readings/localTarotReadings");
  const { buildTarotReceiptModel } = await import("./shareReceipt");
  expect(CARD_FACE_STYLES.some(face => face.id === "classic-remake")).toBe(enabled);
  const deck = enabled ? "classic-remake" : "hint-classic";
  expect(preferredCardFace("classic-remake")).toBe(deck);
  const urls = new Set<string>();
  for (const card of RITUAL_TAROT_DECK) {
    const url = getTarotCardImage(card.cardId, "classic-remake")!;
    expect(url).toContain("/decks/" + deck + "/cards/");
    expect(getTarotCardImage(card.cardId, "hint-classic")).toContain("/decks/hint-classic/cards/");
    urls.add(url);
  }
  expect(urls.size).toBe(78);
  for (const count of [7, 9]) {
    const cards = RITUAL_TAROT_DECK.slice(0, count).map((card, index) => ({
      ...card, keywords: [...card.keywords], positionLabel: String(index + 1),
      orientation: index % 2 ? "upright" as const : "reversed" as const,
    }));
    const { reading, saved } = saveLocalTarotReading({
      anonId: "fixture", cardArtId: deck, cards, spreadType: "loveTree", spreadLabel: "Review",
      shortAnswer: "A test", questionMeaning: "", cardMeanings: [],
    });
    expect(saved).toBe(true);
    const restored = getLocalTarotReading(reading.id, "fixture")!;
    expect(restored.cardArtId).toBe(deck);
    const receipt = buildTarotReceiptModel(restored, false, "https://fixture.test");
    expect(receipt.cards.map(row => row.image)).toEqual(cards.map(card => getTarotCardImage(card.cardId, deck)));
    expect(receipt.cards.map(row => row.orientation)).toEqual(cards.map(card => card.orientation));
  }
});
