import { expect, it } from "vitest";
import { TRANSLATIONS, type HintLanguage } from "../../lib/i18n";
import { ME_COPY } from "./meCopy";

const languages: HintLanguage[] = ["en", "zh", "es", "ja", "ko"];

it("calls the page Profile on the dock, in its title and on the way back to it", () => {
  expect(TRANSLATIONS.en["nav.me"]).toBe("Profile");
  expect(ME_COPY.en.title).toBe("Profile");
  expect(ME_COPY.en.back).toBe("Back to profile");
});

it("no language still calls the page a space", () => {
  const space = { en: /space/i, zh: /空间/, es: /espacio/i, ja: /空間/, ko: /공간/ };
  for (const language of languages) {
    expect(ME_COPY[language].title, language).not.toMatch(space[language]);
    expect(ME_COPY[language].back, language).not.toMatch(space[language]);
  }
});

it("keeps every dock label short enough for five tabs on a small phone", () => {
  for (const language of languages) expect([...TRANSLATIONS[language]["nav.me"]!].length, language).toBeLessThanOrEqual(7);
});
