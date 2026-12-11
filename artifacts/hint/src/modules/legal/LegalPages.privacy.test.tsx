// @vitest-environment jsdom
import type { ReactNode } from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { AboutView, PrivacyPolicyView } from "./LegalPages";
import { RELEASE_COPY } from "../../lib/releaseCopy";

const state = vi.hoisted(() => ({ language: "en" as "en" | "zh" | "es" | "ja" | "ko" }));
vi.mock("../../lib/i18n", async importOriginal => {
  const original = await importOriginal<typeof import("../../lib/i18n")>();
  return { ...original, useLanguage: () => ({ language: state.language, t: (key: string) => original.TRANSLATIONS[state.language][key] ?? key }) };
});
vi.mock("../../components/app/AppChrome", () => ({
  AppScreen: ({ children }: { children: ReactNode }) => <main>{children}</main>,
  GlassPanel: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  SectionLabel: ({ children }: { children: ReactNode }) => <p>{children}</p>,
  ScreenHeader: ({ title }: { title: string }) => <header><h1>{title}</h1></header>,
}));
afterEach(() => { cleanup(); state.language = "en"; });
const FACTS = {
  en: { together: "Together", history: "history", birth: "birth", device: "device", settings: "Settings" },
  zh: { together: "合盘", history: "历史", birth: "出生", device: "设备", settings: "设置" },
  es: { together: "Juntos", history: "historial", birth: "nacimiento", device: "dispositivo", settings: "Ajustes" },
  ja: { together: "ふたり", history: "履歴", birth: "出生", device: "端末", settings: "設定" },
  ko: { together: "함께", history: "기록", birth: "출생", device: "기기", settings: "설정" },
} as const;

for (const language of ["en", "zh", "es", "ja", "ko"] as const) {
  it(`${language}: the privacy page says permission is asked first, how to withdraw it and how long things are kept`, () => {
    state.language = language;
    render(<PrivacyPolicyView />);
    const permission = RELEASE_COPY[language]["legal.privacy.item7"]!;
    const kept = RELEASE_COPY[language]["legal.privacy.item8"]!;
    expect(screen.getByText(permission)).toBeTruthy();
    expect(screen.getByText(kept)).toBeTruthy();
    expect(permission).toContain("OpenAI");
    expect(permission).toContain("AstrologyAPI");
    expect(kept).toContain("mydailyhint@gmail.com");
    // Withdrawing stops this device; an invitation already sent can still be answered until it expires.
    const facts = FACTS[language];
    for (const fact of [facts.together, "7", facts.history, facts.birth, facts.device, facts.settings]) expect(permission, `${language}: ${fact}`).toContain(fact);
  });
}

it("the privacy page states permission right after what the two services receive", () => {
  render(<PrivacyPolicyView />);
  const lines = [...document.querySelectorAll("li")].map(item => item.textContent);
  const services = lines.findIndex(line => line?.startsWith("Chart calculations send"));
  expect(lines[services + 1]).toBe(RELEASE_COPY.en["legal.privacy.item7"]);
});

it("About no longer describes sign-in codes that the app does not have", () => {
  render(<AboutView />);
  expect(screen.queryByText(/Demo codes/)).toBeNull();
  for (const copy of Object.values(RELEASE_COPY)) {
    expect(copy["legal.about.item3"]).not.toMatch(/previews|预览|vista previa|プレビュー|미리보기/i);
  }
  expect(screen.getByText(RELEASE_COPY.en["legal.about.item3"]!)).toBeTruthy();
  expect(RELEASE_COPY.en["legal.about.item3"]).toMatch(/no sign-in/);
});
