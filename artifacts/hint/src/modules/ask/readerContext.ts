import type { AmbientChatInputReader, AmbientSign } from "@workspace/api-client-react";
import { readBirthProfile } from "../../lib/astro/userBirthProfile";
import { wasDailyHistoryCleared } from "../../lib/clearHistory";
import { getCachedDailyReceipt, getSavedOpenedDailyReceipt } from "../../lib/dailyReceipts";
import type { HintLanguage } from "../../lib/i18n";
import { getAnonId, getLocalDateString } from "../../lib/identity";
import { serviceConsentGranted } from "../../lib/serviceConsent";
import { readChart } from "../astrology/chartState";
import { getDailyPullById } from "../home/data/dailyPulls";
import { zodiacSign } from "../me/utils";
import { listLocalTarotReadings } from "../readings/localTarotReadings";

const MAX_READER_CHARS = 1_500;

function openedCard(owner: string, language: HintLanguage): AmbientChatInputReader["dailyCard"] {
  const dailyKey = getLocalDateString();
  if (wasDailyHistoryCleared(owner, dailyKey)) return;
  const options = { anonId: owner, dailyKey };
  const receipt = getCachedDailyReceipt("daily-card", options) ?? getSavedOpenedDailyReceipt("daily-card", options);
  if (!receipt?.assignedCardId || receipt.historyExcluded || !receipt.openedAt ||
      getLocalDateString(new Date(receipt.openedAt)) !== dailyKey) return;

  const card = getDailyPullById(receipt.assignedCardId, language);
  // Unknown ids resolve to the first card in the deck for display only.
  if (card.cardId !== receipt.assignedCardId || !card.keyword) return;
  const orientation = receipt.orientation ?? card.orientation;
  if (orientation !== "upright" && orientation !== "reversed") return;
  return { name: card.cardName, orientation, keyword: card.keyword };
}

function oneLine(text: string | undefined, limit: number) {
  return text?.trim().replace(/\s+/g, " ").slice(0, limit).replace(/[\uD800-\uDBFF]$/, "") || undefined;
}

/** Read again on each turn so a reveal, a deletion or a consent change takes effect immediately. */
export function buildAskReader(owner: string, language: HintLanguage): AmbientChatInputReader | undefined {
  if (!serviceConsentGranted() || owner !== getAnonId()) return;
  const reader: AmbientChatInputReader = { language };
  const profile = readBirthProfile();
  // Saved free text can repeat birth details even when no profile fields are copied.
  const privateDetails = [profile?.birthDate, profile?.birthTime, profile?.birthPlace]
    .flatMap(value => typeof value === "string" && value.trim() ? [value.trim().toLowerCase()] : []);
  function includesBirthDetail(text: string | undefined) {
    const value = text?.toLowerCase();
    return value && privateDetails.some(detail => value.includes(detail));
  }

  if (profile?.id === owner && typeof profile.name === "string" && typeof profile.birthDate === "string") {
    const chart = readChart(owner, profile);
    const firstName = oneLine(profile.name.trim().split(/\s+/, 1)[0], 64);
    if (firstName && !includesBirthDetail(firstName)) reader.firstName = firstName;
    reader.sunSign = zodiacSign(profile.birthDate)?.toLowerCase() as AmbientSign | undefined;
    if (chart?.moonSign) reader.moonSign = chart.moonSign;
    if (chart?.risingSign) reader.risingSign = chart.risingSign;
  }
  const dailyCard = openedCard(owner, language);
  if (dailyCard) reader.dailyCard = dailyCard;

  const readings = listLocalTarotReadings(owner).slice(0, 3);
  for (const reading of readings) {
    const cards = reading.cards.map(({ name, orientation }) => ({ name, orientation }));
    if (cards.length > 10 || cards.some(card => card.name.length > 80 || includesBirthDetail(card.name))) continue;
    const entry = {
      date: getLocalDateString(new Date(reading.createdAt)),
      question: oneLine(reading.question, 300),
      spreadName: oneLine(reading.spreadLabel, 80) ?? reading.spreadType.slice(0, 80),
      cards,
      quote: oneLine(reading.shortAnswer, 200),
    };
    if (!entry.spreadName || [entry.question, entry.quote, entry.spreadName].some(includesBirthDetail)) continue;
    // Newest first. Measure the actual wire format, including escapes and array delimiters.
    const next = [...(reader.readings ?? []), entry];
    if (JSON.stringify({ ...reader, readings: next }).length > MAX_READER_CHARS) break;
    reader.readings = next;
  }
  return reader;
}
