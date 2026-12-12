import { limitProfileHistory } from "../../modules/readings/limitProfileHistory";
import { getAnonId, getLocalDateString } from "../../lib/identity";
import { listLocalDailyReadings } from "../../modules/readings/localDailyReadings";
import {
  listLocalTarotReadings,
  type LocalTarotReading,
} from "../../modules/readings/localTarotReadings";
import { RITUAL_TAROT_DECK } from "../../modules/tarot/logic/createHiddenDeck";
import { getTarotCardImage } from "../../modules/tarot/logic/cardImageMap";

export type CollectionSource = "daily" | "tarot" | "animal" | "reward" | "preview";

export type CollectionCard = {
  cardId: string;
  name: string;
  unlocked: boolean;
  sources: CollectionSource[];
  firstSeenAt?: string;
  lastSeenAt?: string;
  count: number;
  image: string | null;
  rare: boolean;
};

export type CardCollectionSummary = {
  total: number;
  unlocked: number;
  locked: number;
  rareUnlocked: number;
  cards: CollectionCard[];
  recent: CollectionCard[];
};

const NAME_TO_ID = new Map(
  RITUAL_TAROT_DECK.map((card) => [normalizeName(card.name), card.cardId]),
);

const LOCAL_UNLOCKS_STORAGE_KEY = "hint_local_collection_unlocks_v1";
const LOCAL_UNLOCKS_UPDATED_EVENT = "hint:local-collection-unlocks-updated";
const DAILY_REWARD_STORAGE_KEY = "hint_daily_collection_rewards_v1";
const DAILY_REWARD_UPDATED_EVENT = "hint:daily-collection-reward-updated";

type LocalCollectionUnlock = {
  anonId: string;
  cardId: string;
  source: CollectionSource;
  createdAt: string;
};

export type DailyCollectionReward = {
  anonId: string;
  dayKey: string;
  cardId: string;
  assignedAt: string;
  expiresAt: string;
  openedAt?: string;
  lastSeenAt?: string;
};

function normalizeName(name: string): string {
  return name.toLowerCase().replace(/^the\s+/, "").replace(/[^a-z0-9]+/g, "");
}

function sourceRank(source: CollectionSource): number {
  return source === "tarot" ? 0 : source === "daily" ? 1 : source === "animal" ? 2 : source === "reward" ? 3 : 4;
}

function isRare(cardId: string): boolean {
  return /^(?:[0-9]|1[0-9]|2[0-1])-/.test(cardId);
}

function addSeen(
  seen: Map<string, { sources: Set<CollectionSource>; dates: string[]; count: number }>,
  cardId: string | undefined,
  source: CollectionSource,
  createdAt: string,
) {
  if (!cardId) return;
  const current = seen.get(cardId) ?? { sources: new Set<CollectionSource>(), dates: [], count: 0 };
  current.sources.add(source);
  current.dates.push(createdAt);
  current.count += 1;
  seen.set(cardId, current);
}

function dailyCardId(cardName: string): string | undefined {
  return typeof cardName === "string" ? NAME_TO_ID.get(normalizeName(cardName)) : undefined;
}

function nextLocalMidnight(date = new Date()): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1);
}

function hashString(value: string): number {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function pickDailyRewardCardId(anonId: string, dayKey: string): string {
  const rareCards = RITUAL_TAROT_DECK.filter((card) => isRare(card.cardId));
  const index = hashString(`${anonId}:${dayKey}:collection-reward`) % rareCards.length;
  return rareCards[index]?.cardId ?? RITUAL_TAROT_DECK[0]!.cardId;
}

function readCollectionRows<T>(key: string): T[] | null {
  try {
    const rows = JSON.parse(localStorage.getItem(key) ?? "[]");
    return Array.isArray(rows) ? rows : null;
  } catch { return null; }
}

function writeLocalUnlocks(unlocks: LocalCollectionUnlock[]): boolean {
  try {
    const value = JSON.stringify(unlocks);
    localStorage.setItem(LOCAL_UNLOCKS_STORAGE_KEY, value);
    if (localStorage.getItem(LOCAL_UNLOCKS_STORAGE_KEY) !== value) return false;
    window.dispatchEvent(new Event(LOCAL_UNLOCKS_UPDATED_EVENT));
    return true;
  } catch {
    return false;
  }
}

function storeDailyReward(reward: DailyCollectionReward) {
  const stored = readCollectionRows<DailyCollectionReward>(DAILY_REWARD_STORAGE_KEY);
  if (!stored) return;
  const existing = stored.filter(item => item?.anonId !== reward.anonId || item.dayKey !== reward.dayKey);
  const value = JSON.stringify(limitProfileHistory([reward, ...existing], reward.anonId, 90));
  try {
    localStorage.setItem(DAILY_REWARD_STORAGE_KEY, value);
    if (localStorage.getItem(DAILY_REWARD_STORAGE_KEY) === value) window.dispatchEvent(new Event(DAILY_REWARD_UPDATED_EVENT));
  } catch {
    // The reward can still be shown from component state if persistence fails.
  }
}

function tarotCards(reading: LocalTarotReading) {
  return reading.cards.map((card) => ({
    cardId: card.cardId || dailyCardId(card.name),
    createdAt: reading.createdAt,
  }));
}

export function getCardCollectionSummary(anonId = getAnonId()): CardCollectionSummary {
  const seen = new Map<string, { sources: Set<CollectionSource>; dates: string[]; count: number }>();

  for (const reading of listLocalTarotReadings(anonId)) {
    for (const card of tarotCards(reading)) {
      addSeen(seen, card.cardId, "tarot", card.createdAt);
    }
  }

  for (const reading of listLocalDailyReadings(anonId)) {
    addSeen(seen, reading.cardId ?? dailyCardId(reading.cardName), "daily", reading.createdAt);
  }

  for (const unlock of (readCollectionRows<LocalCollectionUnlock>(LOCAL_UNLOCKS_STORAGE_KEY) ?? []).filter(item => item?.anonId === anonId)) {
    addSeen(seen, unlock.cardId, unlock.source, unlock.createdAt);
  }

  const cards = RITUAL_TAROT_DECK.map((card) => {
    const record = seen.get(card.cardId);
    const dates = record?.dates.slice().sort() ?? [];
    const sources = record ? [...record.sources].sort((a, b) => sourceRank(a) - sourceRank(b)) : [];
    return {
      cardId: card.cardId,
      name: card.name,
      unlocked: Boolean(record),
      sources,
      firstSeenAt: dates[0],
      lastSeenAt: dates[dates.length - 1],
      count: record?.count ?? 0,
      image: getTarotCardImage(card.cardId, "hint-classic") ?? getTarotCardImage(card.cardId),
      rare: isRare(card.cardId),
    };
  });

  const recent = cards
    .filter((card) => card.unlocked && card.lastSeenAt)
    .sort((a, b) => new Date(b.lastSeenAt ?? 0).getTime() - new Date(a.lastSeenAt ?? 0).getTime())
    .slice(0, 6);

  const unlocked = cards.filter((card) => card.unlocked).length;
  const rareUnlocked = cards.filter((card) => card.unlocked && card.rare).length;

  return {
    total: cards.length,
    unlocked,
    locked: cards.length - unlocked,
    rareUnlocked,
    cards,
    recent,
  };
}

export function saveLocalCollectionUnlock(
  cardId: string,
  source: CollectionSource = "reward",
  anonId = getAnonId(),
): LocalCollectionUnlock | null {
  const existing = readCollectionRows<LocalCollectionUnlock>(LOCAL_UNLOCKS_STORAGE_KEY);
  if (!existing) return null;
  const previous = existing.find(item => item?.anonId === anonId && item.cardId === cardId && item.source === source);
  if (previous) return previous;
  const createdAt = new Date().toISOString();
  const unlock: LocalCollectionUnlock = {
    anonId,
    cardId,
    source,
    createdAt,
  };
  return writeLocalUnlocks(limitProfileHistory([unlock, ...existing], anonId, 160)) ? unlock : null;
}

export function getDailyCollectionReward(anonId = getAnonId(), now = new Date()): DailyCollectionReward {
  const rewards = (readCollectionRows<DailyCollectionReward>(DAILY_REWARD_STORAGE_KEY) ?? []).filter(item => item?.anonId === anonId);
  const timestamp = now.toISOString();
  const nowTime = now.getTime();
  const todayKey = getLocalDateString(now);
  const todayReward = rewards.find((item) => item.dayKey === todayKey);

  if (todayReward) {
    return todayReward;
  }

  const activeReward = rewards
    .filter((item) => new Date(item.expiresAt).getTime() > nowTime)
    .sort((a, b) => new Date(b.assignedAt).getTime() - new Date(a.assignedAt).getTime())[0];

  if (activeReward) {
    return activeReward;
  }

  const reward: DailyCollectionReward = {
    anonId,
    dayKey: todayKey,
    cardId: pickDailyRewardCardId(anonId, todayKey),
    assignedAt: timestamp,
    expiresAt: nextLocalMidnight(now).toISOString(),
    lastSeenAt: timestamp,
  };
  storeDailyReward(reward);
  return reward;
}

export function openDailyCollectionReward(cardId: string, anonId = getAnonId(), now = new Date()): DailyCollectionReward {
  const reward = getDailyCollectionReward(anonId, now);
  if (cardId !== reward.cardId) return reward;

  const timestamp = now.toISOString();
  const openedReward: DailyCollectionReward = {
    ...reward,
    cardId: reward.cardId,
    openedAt: reward.openedAt ?? timestamp,
    lastSeenAt: timestamp,
  };

  storeDailyReward(openedReward);
  return openedReward;
}

export function subscribeToDailyCollectionReward(onChange: () => void): () => void {
  window.addEventListener(DAILY_REWARD_UPDATED_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(DAILY_REWARD_UPDATED_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

export function subscribeToLocalCollectionUnlocks(onChange: () => void): () => void {
  window.addEventListener(LOCAL_UNLOCKS_UPDATED_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(LOCAL_UNLOCKS_UPDATED_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}
