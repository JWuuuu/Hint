import { useLanguage, type HintLanguage } from "../../../lib/i18n";

const nextLetter: Record<HintLanguage, string> = {
  en: "Next letter",
  zh: "下一封信",
  es: "Próxima carta",
  ja: "次の手紙",
  ko: "다음 편지",
};

export function nextLetterTime(day: string, language: HintLanguage) {
  const reset = new Date(`${day}T12:00:00`);
  reset.setHours(24, 0, 0, 0);
  const local = new Intl.DateTimeFormat(language, {
    month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZoneName: "short",
  }).format(reset);
  return { dateTime: reset.toISOString(), label: `${nextLetter[language]} · ${local}` };
}

export function NextLetterTime({ day, className }: { day: string; className: string }) {
  const { language } = useLanguage();
  const { dateTime, label } = nextLetterTime(day, language);
  return <p className={className}><time dateTime={dateTime}>{label}</time></p>;
}
