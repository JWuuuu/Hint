// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { LanguageProvider, prepareLanguage, useLanguage, type HintLanguage } from "./i18n";
import type { LanguagePack } from "./i18n/languageStore";
import { translateText } from "./LocalizedText";

const loads = vi.hoisted(() => ({
  en: vi.fn(), zh: vi.fn(), es: vi.fn(), ja: vi.fn(), ko: vi.fn(),
}));
vi.mock("./i18n/languageSources", () => ({ languageSources: loads }));

function pack(word: string): LanguagePack {
  return { messages: { today: word }, literals: { Begin: word }, aliases: new Map([["Today", "today"]]) };
}
function Picker() {
  const { language, t, setLanguage } = useLanguage();
  return <>
    <output>{t("today")}</output>
    {(["es", "ja", "ko"] as const).map(code =>
      <button key={code} onClick={() => setLanguage(code)}>{code}</button>)}
    <p>{translateText("Begin", language)}</p>
  </>;
}
async function open(language: HintLanguage) {
  localStorage.setItem("hint-language", language);
  const initialLanguage = await prepareLanguage();
  render(<LanguageProvider initialLanguage={initialLanguage}><Picker /></LanguageProvider>);
}
afterEach(() => { cleanup(); localStorage.clear(); vi.clearAllMocks(); });

it("opens in the stored language and never loads English to resolve an authored label", async () => {
  loads.zh.mockResolvedValue(pack("今天"));
  await open("zh");
  expect(loads.zh).toHaveBeenCalledOnce();
  expect(loads.en).not.toHaveBeenCalled();
  expect(loads.es).not.toHaveBeenCalled();
  expect(loads.ja).not.toHaveBeenCalled();
  expect(loads.ko).not.toHaveBeenCalled();
  expect(document.documentElement.lang).toBe("zh-CN");
  expect(translateText(" Today ", "zh")).toBe(" 今天 ");
  expect(screen.getAllByText("今天")).toHaveLength(2);
});

it("keeps the current page while loading, shares a pending import and ignores a late selection", async () => {
  let finish!: (value: LanguagePack) => void;
  loads.en.mockResolvedValue(pack("Today"));
  loads.es.mockReturnValue(new Promise<LanguagePack>(resolve => { finish = resolve; }));
  loads.ja.mockResolvedValue(pack("今日"));
  await open("en");
  fireEvent.click(screen.getByText("es"));
  fireEvent.click(screen.getByText("es"));
  expect(loads.es).toHaveBeenCalledOnce();
  expect(screen.getAllByText("Today")).toHaveLength(2);
  fireEvent.click(screen.getByText("ja"));
  await screen.findAllByText("今日");
  await act(async () => finish(pack("Hoy")));
  expect(document.documentElement.lang).toBe("ja");
  expect(localStorage.getItem("hint-language")).toBe("ja");
  fireEvent.click(screen.getByText("es"));
  expect(screen.getAllByText("Hoy")).toHaveLength(2);
});

it("does not overwrite a saved choice after a failed import and allows a retry", async () => {
  loads.en.mockResolvedValue(pack("Today"));
  loads.ko.mockRejectedValueOnce(Error("missing")).mockResolvedValueOnce(pack("오늘"));
  await open("ko");
  expect(document.documentElement.lang).toBe("en");
  expect(localStorage.getItem("hint-language")).toBe("ko");
  fireEvent.click(screen.getByText("ko"));
  await screen.findAllByText("오늘");
  expect(loads.ko).toHaveBeenCalledTimes(2);
});
