import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

import { languageSources } from "./languageSources";
import { createLanguageStore } from "./languageStore";

const packs = createLanguageStore(languageSources);
export const TRANSLATIONS = packs.messages;
export const translatedLabel = packs.label;
export const literalCopy = packs.literals;

export type HintLanguage = "en" | "zh" | "es" | "ja" | "ko";

const LANGUAGE_STORAGE_KEY = "hint-language";

export const LANGUAGE_OPTIONS: Array<{
  code: HintLanguage;
  label: string;
  shortLabel: string;
  htmlLang: string;
}> = [
  { code: "en", label: "English", shortLabel: "EN", htmlLang: "en" },
  { code: "zh", label: "简体中文", shortLabel: "中文", htmlLang: "zh-CN" },
  { code: "es", label: "Español", shortLabel: "ES", htmlLang: "es" },
  { code: "ja", label: "日本語", shortLabel: "日本語", htmlLang: "ja" },
  { code: "ko", label: "한국어", shortLabel: "한국어", htmlLang: "ko" },
];

const KNOWN_LANGUAGE_CODES = new Set<HintLanguage>(
  LANGUAGE_OPTIONS.map((option) => option.code),
);

interface LanguageContextValue {
  language: HintLanguage;
  languages: typeof LANGUAGE_OPTIONS;
  setLanguage: (language: HintLanguage) => void;
  toggleLanguage: () => void;
  t: (key: string) => string;
}

const LanguageContext = createContext<LanguageContextValue | null>(null);

function getInitialLanguage(): HintLanguage {
  if (typeof window === "undefined") return "en";
  try {
    const stored = window.localStorage.getItem(LANGUAGE_STORAGE_KEY);
    return KNOWN_LANGUAGE_CODES.has(stored as HintLanguage) ? (stored as HintLanguage) : "en";
  } catch { return "en"; }
}

// Read storage once. The first render must use the same pack as the startup request.
export async function prepareLanguage() {
  const language = getInitialLanguage();
  try {
    await packs.load(language);
    return language;
  } catch (error) {
    if (language === "en") throw error;
    await packs.load("en");
    return "en" as const;
  }
}

// This action must work even when neither local language file could open.
export function LanguageRecovery() {
  const retry = {
    en: "Reload Hint", zh: "重新加载 Hint", es: "Volver a cargar Hint",
    ja: "Hintを再読み込み", ko: "Hint 다시 불러오기",
  }[getInitialLanguage()];
  return <main className="grid min-h-dvh place-items-center" style={{ color: "var(--hint-text)" }}>
    <button className="min-h-11 px-5" onClick={() => window.location.reload()}>{retry}</button>
  </main>;
}

export function LanguageProvider({ children, initialLanguage }: { children: ReactNode; initialLanguage?: HintLanguage }) {
  const [language, select] = useState<HintLanguage>(initialLanguage ?? getInitialLanguage);
  const requested = useRef(language);
  const setLanguage = useCallback((next: HintLanguage) => {
    requested.current = next;
    if (packs.ready(next)) {
      select(next);
      return;
    }
    // Keep the current page and its language until the whole selection is ready.
    void packs.load(next).then(() => {
      if (requested.current === next) select(next);
    }).catch(() => { /* Keep the last working language. The next selection can retry. */ });
  }, []);
  const previousLanguage = useRef(language);

  useEffect(() => {
    const option = LANGUAGE_OPTIONS.find((item) => item.code === language) ?? LANGUAGE_OPTIONS[0]!;
    document.documentElement.lang = option.htmlLang;
    // A temporary read failure must not replace the saved language with English.
    if (language === previousLanguage.current) return;
    previousLanguage.current = language;
    try {
      window.localStorage.setItem(LANGUAGE_STORAGE_KEY, language);
    } catch {
      // Local storage can be unavailable in private browsing.
    }
  }, [language]);

  const t = useCallback(
    (key: string) =>
      TRANSLATIONS[language][key] ??
      TRANSLATIONS.en?.[key] ??
      key,
    [language],
  );

  const value = useMemo(
    () => ({
      language,
      languages: LANGUAGE_OPTIONS,
      setLanguage,
      toggleLanguage: () => {
        const index = LANGUAGE_OPTIONS.findIndex((item) => item.code === requested.current);
        setLanguage(LANGUAGE_OPTIONS[(index + 1) % LANGUAGE_OPTIONS.length]!.code);
      },
      t,
    }),
    [language, setLanguage, t],
  );

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguage() {
  const value = useContext(LanguageContext);
  if (!value) throw new Error("useLanguage must be used inside LanguageProvider");
  return value;
}
