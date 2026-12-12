import { publicAsset } from "../../../lib/publicAsset";

declare const __HINT_CLASSIC_PREVIEW__: boolean;
export const classicPreview = typeof __HINT_CLASSIC_PREVIEW__ !== "undefined" && __HINT_CLASSIC_PREVIEW__;

export const DECK_ASSETS = {
  "classic-remake": { path: "decks/classic-remake/cards", version: "1", extension: "jpg" },
  original: { path: "cards", version: "20260616", extension: "jpg" },
  "hint-classic": {
    path: "decks/hint-classic/cards",
    version: import.meta.env?.MODE === "mobile" ? "20261212-progressive" : "20261212",
    extension: "jpg",
  },
  sunset: { path: "decks/sunset/cards", version: "1", extension: "webp" },
  heritage: { path: "decks/heritage/cards", version: "1", extension: "webp" },
  "ivory-gold": { path: "decks/ivory-gold/cards", version: "2", extension: "webp" },
} as const;

export type TarotCardArtId = keyof typeof DECK_ASSETS | "hint-card-2";

export function isTarotCardArtId(value: unknown): value is TarotCardArtId {
  return typeof value === "string" &&
    (value === "hint-card-2" || Object.prototype.hasOwnProperty.call(DECK_ASSETS, value));
}

// Upgrade preferences for future draws without changing archived artwork.
export function preferredCardFace(value: unknown) {
  if (value === "classic-remake" && !classicPreview) return "hint-classic";
  if (value === "original") return "heritage";
  return isTarotCardArtId(value) && value !== "hint-card-2" ? value : "hint-classic";
}

export function readingCardFace(reading: {
  roomDesign?: { cardArtId?: TarotCardArtId };
  cardArtId?: TarotCardArtId;
}): TarotCardArtId {
  return reading.roomDesign?.cardArtId ?? reading.cardArtId ?? "original";
}

const MAJOR_CARD_IMAGES: Record<string, string> = {
  "0-fool": "00-TheFool",
  "1-magician": "01-TheMagician",
  "2-high-priestess": "02-TheHighPriestess",
  "3-empress": "03-TheEmpress",
  "4-emperor": "04-TheEmperor",
  "5-hierophant": "05-TheHierophant",
  "6-lovers": "06-TheLovers",
  "7-chariot": "07-TheChariot",
  "8-strength": "08-Strength",
  "9-hermit": "09-TheHermit",
  "10-wheel": "10-WheelOfFortune",
  "11-justice": "11-Justice",
  "12-hanged-man": "12-TheHangedMan",
  "13-death": "13-Death",
  "14-temperance": "14-Temperance",
  "15-devil": "15-TheDevil",
  "16-tower": "16-TheTower",
  "17-star": "17-TheStar",
  "18-moon": "18-TheMoon",
  "19-sun": "19-TheSun",
  "20-judgement": "20-Judgement",
  "21-world": "21-TheWorld",
};

const MINOR_RANK_NUMBERS: Record<string, string> = {
  ace: "01",
  two: "02",
  three: "03",
  four: "04",
  five: "05",
  six: "06",
  seven: "07",
  eight: "08",
  nine: "09",
  ten: "10",
  page: "11",
  knight: "12",
  queen: "13",
  king: "14",
};

const MINOR_SUIT_PREFIXES: Record<string, string> = {
  cups: "Cups",
  pentacles: "Pentacles",
  swords: "Swords",
  wands: "Wands",
};

export function tarotCardFileName(cardId: string): string | null {
  const majorImage = Object.prototype.hasOwnProperty.call(MAJOR_CARD_IMAGES, cardId) ? MAJOR_CARD_IMAGES[cardId] : undefined;
  if (majorImage) return majorImage;

  const [rank, suit, extra] = cardId.split("-");
  if (extra !== undefined) return null;
  const rankNumber = rank ? MINOR_RANK_NUMBERS[rank] : undefined;
  const suitPrefix = suit ? MINOR_SUIT_PREFIXES[suit] : undefined;

  if (typeof rankNumber !== "string" || typeof suitPrefix !== "string") return null;
  return `${suitPrefix}${rankNumber}`;
}

export function getTarotCardImage(cardId: string, cardArtId: TarotCardArtId = "original"): string | null {
  const fileName = tarotCardFileName(cardId);
  if (!fileName) return null;
  const fallback = cardArtId === "hint-card-2" || (cardArtId === "classic-remake" && !classicPreview);
  const deck = DECK_ASSETS[fallback ? "hint-classic" : cardArtId] ?? DECK_ASSETS.original;
  const path = publicAsset(`brand/tarot/${deck.path}`);
  return `${path}/${fileName}.${deck.extension}?v=${deck.version}`;
}
