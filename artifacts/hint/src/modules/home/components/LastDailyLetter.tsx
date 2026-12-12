import { useEffect, useState } from "react";
import { wasDailyHistoryCleared } from "../../../lib/clearHistory";
import { getLocalDateString } from "../../../lib/identity";
import { useLanguage, type HintLanguage } from "../../../lib/i18n";
import { LocalizedText } from "../../../lib/LocalizedText";
import { listLocalDailyReadings, subscribeToLocalDailyReadings } from "../../readings/localDailyReadings";
import { getDailyPullById } from "../data/dailyPulls";

const lastLetter: Record<HintLanguage, string> = {
  en: "Your last letter: ",
  zh: "上一封信：",
  es: "Tu última carta: ",
  ja: "前の手紙：",
  ko: "지난 편지: ",
};

export function LastDailyLetter({ today }: { today: string }) {
  const { language } = useLanguage();
  const [letters, setLetters] = useState(() => listLocalDailyReadings());
  useEffect(() => subscribeToLocalDailyReadings(() => setLetters(listLocalDailyReadings())), []);

  // Only opened cards enter saved Daily history. Use the letter's own day,
  // so a change of time zone cannot turn yesterday's letter into today's.
  for (const letter of letters) {
    if (!letter.cardId || !/^daily-\d{4}-\d{2}-\d{2}$/.test(letter.id)) continue;
    const day = letter.id.slice(6);
    if (day >= today || wasDailyHistoryCleared(letter.anonId, day)) continue;
    const date = new Date(`${day}T12:00:00`);
    if (getLocalDateString(date) !== day) continue;
    const card = getDailyPullById(letter.cardId, language);
    if (card.cardId !== letter.cardId) continue;
    const label = date.toLocaleDateString(language, {
      month: "short", day: "numeric", year: day.slice(0, 4) === today.slice(0, 4) ? undefined : "numeric",
    });
    return <>{lastLetter[language]}{card.cardName}{language === "zh" || language === "ja" ? "、" : ", "}<time dateTime={day}>{label}</time></>;
  }

  return <LocalizedText text="The universe left you a little note." />;
}
