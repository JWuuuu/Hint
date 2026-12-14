import { BACKGROUND_STYLES, preferredRoomBackground, type RoomBackgroundId } from "../tarot/logic/roomBackgrounds";
import type { SpreadType } from "./chat/types";
import { classicPreview, preferredCardFace, type TarotCardArtId } from "../tarot/logic/cardImageMap";
import {
  getDefaultTarotCardBackForStyle,
  isTarotCardBackId,
  type TarotCardBackId,
} from "../tarot/logic/cardBacks";

export { BACKGROUND_STYLES, type RoomBackgroundId };
export type RoomPresetId = "hint" | "dawn" | "rose";
export type DeckStyleId = "nocturne" | "ivory" | "rose";
export type CardFaceId = TarotCardArtId;
export type CardBackId = TarotCardBackId;


export interface TarotRoomSetup {
  presetId: RoomPresetId;
  deckStyleId: DeckStyleId;
  cardFaceId: CardFaceId;
  cardBackId: CardBackId;
  backgroundId: RoomBackgroundId;
  cardColor: string;
  spreadType: SpreadType;
  story?: string;
  question?: string;
  focusLabel?: string;
}

export interface SpreadChoice {
  id: SpreadType;
  label: string;
  description: string;
  positions: string;
  cardCount: number;
  bestFor: string;
  positionLabels: string[];
  layout: readonly {
    n: number;
    x: number;
    y: number;
  }[];
}

export const SPREAD_CHOICES: readonly SpreadChoice[] = [
  {
    id: "single",
    label: "One card",
    description: "The message",
    positions: "A single mirror for the heart of the question",
    cardCount: 1,
    bestFor: "Quick clarity, daily pulls, or one direct question.",
    positionLabels: ["The Message"],
    layout: [{ n: 1, x: 50, y: 50 }],
  },
  {
    id: "three",
    label: "Three cards",
    description: "Before, now, future",
    positions: "What shaped it, what is true now, what may unfold next",
    cardCount: 3,
    bestFor: "Sorting a situation into before, now, and future direction.",
    positionLabels: ["Before", "Now", "Future"],
    layout: [
      { n: 1, x: 23, y: 56 },
      { n: 2, x: 50, y: 42 },
      { n: 3, x: 77, y: 56 },
    ],
  },
  {
    id: "relationship",
    label: "Connection",
    description: "Me, them, between",
    positions: "Your side, their side, and the thread between",
    cardCount: 3,
    bestFor: "Understanding two sides of a relationship and the shared thread.",
    positionLabels: ["You", "Them", "Between"],
    layout: [
      { n: 1, x: 24, y: 60 },
      { n: 2, x: 76, y: 60 },
      { n: 3, x: 50, y: 34 },
    ],
  },
  {
    id: "futureLover",
    label: "Future Lover",
    description: "Arrival, attraction, and where it may move",
    positions: "Arrival, signal, draw, approach, challenge, gain, direction",
    cardCount: 7,
    bestFor: "When you want to look at who may enter, the pull, and future movement.",
    positionLabels: ["Arrival", "Signal", "Draw", "Approach", "Challenge", "Gain", "Direction"],
    layout: [
      { n: 1, x: 14, y: 20 },
      { n: 2, x: 27, y: 38 },
      { n: 3, x: 41, y: 56 },
      { n: 4, x: 50, y: 76 },
      { n: 5, x: 59, y: 56 },
      { n: 6, x: 73, y: 38 },
      { n: 7, x: 86, y: 20 },
    ],
  },
  {
    id: "peachBlossom",
    label: "Peach Blossom",
    description: "Attraction, appearance, block, and trend",
    positions: "Appears, image, block, trend, gain",
    cardCount: 5,
    bestFor: "For attraction, whether someone is appearing, and the relationship trend.",
    positionLabels: ["Appears", "Image", "Block", "Trend", "Gain"],
    layout: [
      { n: 1, x: 22, y: 26 },
      { n: 2, x: 78, y: 26 },
      { n: 3, x: 22, y: 72 },
      { n: 4, x: 78, y: 72 },
      { n: 5, x: 50, y: 50 },
    ],
  },
  {
    id: "reconciliation",
    label: "Reconciliation",
    description: "Whether a broken connection can reopen",
    positions: "You now, them now, break, positive, barrier, future, advice",
    cardCount: 7,
    bestFor: "When the question is whether a broken connection can reopen.",
    positionLabels: ["You now", "Them now", "Break", "Positive", "Barrier", "Future", "Advice"],
    layout: [
      { n: 1, x: 34, y: 24 },
      { n: 2, x: 66, y: 24 },
      { n: 3, x: 82, y: 48 },
      { n: 4, x: 66, y: 70 },
      { n: 5, x: 50, y: 82 },
      { n: 6, x: 34, y: 70 },
      { n: 7, x: 18, y: 48 },
    ],
  },
  {
    id: "trueHeart",
    label: "True Heart",
    description: "Their outer signal, feeling, block, truth, future",
    positions: "Outer, feeling, block, true view, future",
    cardCount: 5,
    bestFor: "For reading the other person's inner feeling, block, and possible future.",
    positionLabels: ["Outer", "Feeling", "Block", "True view", "Future"],
    layout: [
      { n: 1, x: 26, y: 28 },
      { n: 2, x: 50, y: 28 },
      { n: 3, x: 26, y: 68 },
      { n: 4, x: 50, y: 68 },
      { n: 5, x: 78, y: 48 },
    ],
  },
  {
    id: "loveTree",
    label: "Love Tree",
    description: "Roots, environment, past, future, and advice",
    positions: "Root, trunk, environment, past, future, crown, fruit",
    cardCount: 7,
    bestFor: "For relationship roots, environment, past, future, and advice.",
    positionLabels: ["Root", "Trunk", "Environment", "Past", "Future", "Crown", "Fruit"],
    layout: [
      { n: 1, x: 50, y: 80 },
      { n: 2, x: 50, y: 58 },
      { n: 3, x: 25, y: 52 },
      { n: 4, x: 75, y: 52 },
      { n: 5, x: 35, y: 34 },
      { n: 6, x: 65, y: 34 },
      { n: 7, x: 50, y: 18 },
    ],
  },
  {
    id: "xRelationship",
    label: "X Relationship",
    description: "Root, cause, two sides, obstacle, action, result",
    positions: "Root, cause, you, them, obstacle, help, block, action, result",
    cardCount: 9,
    bestFor: "For a complicated relationship with root, cause, status, strategy, and result.",
    positionLabels: ["Root", "Cause", "You", "Them", "Obstacle", "Help", "Block", "Action", "Result"],
    layout: [
      { n: 1, x: 18, y: 28 },
      { n: 2, x: 34, y: 42 },
      { n: 3, x: 50, y: 56 },
      { n: 4, x: 66, y: 42 },
      { n: 5, x: 82, y: 28 },
      { n: 6, x: 66, y: 70 },
      { n: 7, x: 50, y: 84 },
      { n: 8, x: 34, y: 70 },
      { n: 9, x: 18, y: 84 },
    ],
  },
] as const;

export interface RoomPreset {
  id: RoomPresetId;
  label: string;
  description: string;
  setup: TarotRoomSetup;
}

export interface VisualChoice<T extends string> {
  id: T;
  label: string;
  description: string;
  preview: string;
}

export interface CardFaceChoice {
  id: CardFaceId;
  label: string;
  description: string;
  previewCards: readonly string[];
}

export const DEFAULT_TAROT_ROOM_SETUP: TarotRoomSetup = {
  presetId: "hint",
  deckStyleId: "nocturne",
  cardFaceId: "hint-classic",
  cardBackId: getDefaultTarotCardBackForStyle("nocturne"),
  backgroundId: "stars",
  cardColor: "Deep navy with gold sky linework",
  spreadType: "trueHeart",
};

export const ROOM_PRESETS: readonly RoomPreset[] = [
  {
    id: "hint",
    label: "Hint Study",
    description: "A quiet star room for a clean, direct answer.",
    setup: DEFAULT_TAROT_ROOM_SETUP,
  },
  {
    id: "dawn",
    label: "Dawn Mirror",
    description: "A brighter room for sorting what changed and what comes next.",
    setup: {
      presetId: "dawn",
      deckStyleId: "ivory",
      cardFaceId: "hint-classic",
      cardBackId: getDefaultTarotCardBackForStyle("ivory"),
      backgroundId: "dawn",
      cardColor: "Ivory with warm gold",
      spreadType: "three",
    },
  },
  {
    id: "rose",
    label: "Rose Thread",
    description: "A softer room for relationships, attraction, and mixed signals.",
    setup: {
      presetId: "rose",
      deckStyleId: "rose",
      cardFaceId: "hint-classic",
      cardBackId: getDefaultTarotCardBackForStyle("rose"),
      backgroundId: "sea",
      cardColor: "Rose quartz with violet foil",
      spreadType: "relationship",
    },
  },
] as const;

export const DECK_STYLES: readonly VisualChoice<DeckStyleId>[] = [
  {
    id: "nocturne",
    label: "Sky Deck",
    description: "Navy cards with gold celestial linework.",
    preview: "linear-gradient(155deg, #101827, #070b14 58%, #171023)",
  },
  {
    id: "ivory",
    label: "Ivory Gold",
    description: "Bright cards with soft gold edges.",
    preview: "linear-gradient(155deg, #fff8ea, #eadcbf 58%, #f5f0e5)",
  },
  {
    id: "rose",
    label: "Rose Quartz",
    description: "Pink-violet cards for warmer readings.",
    preview: "linear-gradient(155deg, #ffe4ef, #c9b5ff 55%, #60406f)",
  },
] as const;

export const CARD_FACE_STYLES: readonly CardFaceChoice[] = [
  {
    id: "hint-classic",
    label: "Hint Classic",
    description: "Antique ink framed in navy and gold.",
    previewCards: ["0-fool", "2-high-priestess", "19-sun"],
  },
  {
    id: "sunset",
    label: "Violet Dusk",
    description: "Soft violet skies and warm sunset light.",
    previewCards: ["0-fool", "2-high-priestess", "19-sun"],
  },
  {
    id: "heritage",
    label: "Heritage",
    description: "Traditional symbols in bright, clear colors.",
    previewCards: ["0-fool", "2-high-priestess", "19-sun"],
  },
  {
    id: "ivory-gold",
    label: "Ivory Gold",
    description: "Black ink and gold leaf on warm ivory.",
    previewCards: ["0-fool", "2-high-priestess", "19-sun"],
  },
  ...(classicPreview ? [{
    id: "classic-remake" as const,
    label: "Classic Preview",
    description: "Restored symbols in navy and gold.",
    previewCards: ["0-fool", "seven-cups", "19-sun"],
  }] : []),
] as const;

const TAROT_ROOM_SETUP_STORAGE_KEY = "hint.tarotRoomSetup.v1";

function canUseBrowserStorage() {
  return typeof window !== "undefined" && typeof window.localStorage !== "undefined";
}

function isRoomPresetId(value: unknown): value is RoomPresetId {
  return ROOM_PRESETS.some((preset) => preset.id === value);
}

function isDeckStyleId(value: unknown): value is DeckStyleId {
  return DECK_STYLES.some((deck) => deck.id === value);
}

function isCardBackId(value: unknown): value is CardBackId {
  return isTarotCardBackId(value);
}

export function loadSavedTarotRoomSetup(): TarotRoomSetup | null {
  if (!canUseBrowserStorage()) return null;
  try {
    const raw = window.localStorage.getItem(TAROT_ROOM_SETUP_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<TarotRoomSetup>;
    return {
      ...DEFAULT_TAROT_ROOM_SETUP,
      presetId: isRoomPresetId(parsed.presetId) ? parsed.presetId : DEFAULT_TAROT_ROOM_SETUP.presetId,
      deckStyleId: isDeckStyleId(parsed.deckStyleId) ? parsed.deckStyleId : DEFAULT_TAROT_ROOM_SETUP.deckStyleId,
      cardFaceId: preferredCardFace(parsed.cardFaceId),
      cardBackId: isCardBackId(parsed.cardBackId) ? parsed.cardBackId : getDefaultTarotCardBackForStyle(
        isDeckStyleId(parsed.deckStyleId) ? parsed.deckStyleId : DEFAULT_TAROT_ROOM_SETUP.deckStyleId,
      ),
      backgroundId: preferredRoomBackground(parsed.backgroundId),
      cardColor: typeof parsed.cardColor === "string" ? parsed.cardColor : DEFAULT_TAROT_ROOM_SETUP.cardColor,
    };
  } catch {
    return null;
  }
}

export function saveTarotRoomSetupPreference(setup: TarotRoomSetup) {
  if (!canUseBrowserStorage()) return;
  const preference: TarotRoomSetup = {
    ...DEFAULT_TAROT_ROOM_SETUP,
    presetId: setup.presetId,
    deckStyleId: setup.deckStyleId,
    cardFaceId: preferredCardFace(setup.cardFaceId),
    cardBackId: setup.cardBackId,
    backgroundId: preferredRoomBackground(setup.backgroundId),
    cardColor: setup.cardColor,
    spreadType: setup.spreadType,
  };
  try {
    window.localStorage.setItem(TAROT_ROOM_SETUP_STORAGE_KEY, JSON.stringify(preference));
  } catch {
    // If storage is blocked, the in-memory setup still works for the current reading.
  }
}
