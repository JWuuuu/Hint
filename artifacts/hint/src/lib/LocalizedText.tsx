import { useLanguage, translatedLabel, type HintLanguage } from "./i18n";

/** Translate authored page copy without adding elements or changing layout. */
export function translateText(text: string, language: HintLanguage = "en"): string {
  const normalized = text.replace(/\s+/g, " ").trim();
  const translated = translatedLabel(normalized, language);
  return translated ? `${text.match(/^\s*/)?.[0] ?? ""}${translated}${text.match(/\s*$/)?.[0] ?? ""}` : text;
}
export function LocalizedText({ text }: { text: string }) {
  const { language } = useLanguage();
  return <>{translateText(text, language)}</>;
}
