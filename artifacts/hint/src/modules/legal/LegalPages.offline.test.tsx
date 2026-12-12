// @vitest-environment jsdom
import { cleanup, fireEvent, render, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import App from "../../App";
import { LANGUAGE_OPTIONS, TRANSLATIONS } from "../../lib/i18n";
import { CONTACT_EMAIL } from "../../components/LegalNotice";
import { HELP_DESTINATIONS } from "../me/helpReturn";

// Use the app router, including the first lazy import, without starting a device session.
vi.mock("../../AppShell", () => ({ AppShell: ({ children }: { children: React.ReactNode }) => children }));
vi.mock("../../components/mascot/HintGuide", async original => ({
  ...await original<typeof import("../../components/mascot/HintGuide")>(),
  HintGuideProvider: ({ children }: { children: React.ReactNode }) => children,
}));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  localStorage.clear();
  sessionStorage.clear();
});

it.each(LANGUAGE_OPTIONS)("reads all five bundled pages in $code without a connection", async ({ code }) => {
  const request = vi.fn().mockRejectedValue(new TypeError("Offline"));
  vi.stubGlobal("fetch", request);
  vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
  localStorage.setItem("hint-language", code);
  history.replaceState({}, "", "/about");
  render(<App />);
  const copy = TRANSLATIONS[code];
  const body = {
    about: copy["legal.about.item1"], contact: copy["legal.contactBody"], privacy: copy["legal.privacy.item7"],
    terms: copy["legal.terms.item2"], disclaimer: copy["legal.disclaimer.item4"],
  };
  for (const id of ["about", ...HELP_DESTINATIONS.filter(page => page !== "about")] as const) {
    if (id !== "about") {
      const link = document.querySelector<HTMLAnchorElement>(`[data-help-screen] a[href="/${id}"]`)!;
      expect(link.target).toBe("");
      fireEvent.click(link);
    }
    await waitFor(() => expect(document.querySelector(`[data-help-screen="${id}"]`)?.textContent).toContain(body[id]));
    expect(location.pathname).toBe("/" + id);
    expect(document.body.textContent).not.toMatch(/preview|collection|personalities|beta|website|预览|测试版|vista previa|プレビュー|ベータ|미리보기|베타|\blegal\./i);
    if (id === "contact") {
      expect(document.body.textContent).toContain(CONTACT_EMAIL);
      expect(document.querySelector("a[href^='mailto:']")?.getAttribute("href")).toBe("mailto:" + CONTACT_EMAIL);
    }
  }
  expect(request).not.toHaveBeenCalled();
});
