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
const TOGETHER = { en: "Together", zh: "合盘", es: "Juntos", ja: "ふたり", ko: "함께" } as const;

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
    expect(permission).toContain(TOGETHER[language]);
    expect(permission).toMatch(/7|seven|siete/);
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
  expect(screen.getByText(RELEASE_COPY.en["legal.about.item3"]!)).toBeTruthy();
  expect(RELEASE_COPY.en["legal.about.item3"]).toMatch(/no sign-in/);
});
