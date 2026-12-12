import type { HintLanguage } from "./index";

type Dictionary = Record<string, string>;
export type LanguagePack = { messages: Dictionary; literals: Dictionary; aliases?: Map<string, string> };
export type LanguageSources = Record<HintLanguage, LanguagePack | (() => Promise<LanguagePack>)>;

export function createLanguageStore(sources: LanguageSources) {
  const messages = {} as Record<HintLanguage, Dictionary>;
  const literals = {} as Record<HintLanguage, Dictionary>;
  let englishKeys: Map<string, string> | undefined;
  const pending = new Map<HintLanguage, Promise<void>>();

  function install(language: HintLanguage, pack: LanguagePack) {
    messages[language] = pack.messages;
    literals[language] = pack.literals;
    if (pack.aliases) englishKeys = pack.aliases;
    if (language === "en") englishKeys ??= new Map(Object.entries(pack.messages).map(([key, text]) => [text, key]));
  }

  for (const code of Object.keys(sources) as HintLanguage[]) {
    const source = sources[code];
    if (typeof source !== "function") install(code, source);
  }

  const ready = (language: HintLanguage) => Boolean(messages[language]);
  function load(language: HintLanguage) {
    const source = sources[language];
    if (ready(language) || typeof source !== "function") return Promise.resolve();
    const loading = pending.get(language);
    if (loading) return loading;
    const request = source().then(pack => install(language, pack)).finally(() => pending.delete(language));
    pending.set(language, request);
    return request;
  }
  function label(text: string, language: HintLanguage) {
    const key = englishKeys?.get(text);
    return literals[language]?.[text] ?? (key ? messages[language]?.[key] : undefined);
  }
  return { messages, literals, label, ready, load };
}
