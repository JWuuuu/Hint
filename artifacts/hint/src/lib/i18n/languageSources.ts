import type { HintLanguage } from "./index";
import type { LanguagePack, LanguageSources } from "./languageStore";
import { LITERAL_COPY } from "../literalCopy";
import { TRANSLATIONS } from "./translationCatalog";

// Keep the authored tables available synchronously to the copy checks.
// Mobile emits these as separate imports at build time.
function languagePack(code: HintLanguage): LanguagePack {
  const literals = Object.fromEntries(Object.entries(LITERAL_COPY).map(([text, row]) => [text, row[code]]));
  return { messages: TRANSLATIONS[code], literals };
}

export const languageSources = {
  en: languagePack("en"), zh: languagePack("zh"), es: languagePack("es"),
  ja: languagePack("ja"), ko: languagePack("ko"),
} satisfies LanguageSources;
