import type { HintLanguage } from "../../lib/i18n";
import { getDailyPullById } from "../home/data/dailyPulls";
import { buildDailyReceiptModel } from "../receipt-printer/receiptModel";
import { buildTarotReceiptModel } from "../tarot/logic/shareReceipt";
import type { SharedResult } from "./resultLink";

export function sharedReading(result: SharedResult, language: HintLanguage) {
  if (result.spread === "daily") {
    return buildDailyReceiptModel({
      date: result.date, card: getDailyPullById(result.cards[0].cardId, language),
      scores: [], lucky: [], overallScore: 0,
    }, language, false);
  }
  return buildTarotReceiptModel({
    createdAt: result.date + "T12:00:00", cards: result.cards, spreadType: result.spread,
    cardArtId: "hint-classic", shortAnswer: "",
  }, false, undefined, language);
}
