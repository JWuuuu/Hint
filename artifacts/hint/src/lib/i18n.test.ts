import { expect, it } from "vitest";
import { TRANSLATIONS, LANGUAGE_OPTIONS } from "./i18n";
import { LITERAL_COPY } from "./literalCopy";
import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import ts from "typescript";
import { DEVICE_CONNECTION_COPY } from "../components/app/deviceConnectionCopy";
import { onboardingDetails } from "../components/app/onboardingDetails";
import { ROOM_EXIT_COPY } from "../components/app/roomExitCopy";
import { ME_COPY } from "../modules/me/meCopy";
import { HISTORY_COPY } from "../modules/readings/historyCopy";
import { HISTORY_RECOVERY_COPY } from "../modules/readings/recoveryCopy";
import { SERVICE_CONSENT_COPY } from "./serviceConsentCopy";
import { RELEASE_COPY } from "./releaseCopy";

it("checks keys in both directions, before the English fallback can hide a missing translation", () => {
  const languages = LANGUAGE_OPTIONS.map(({ code }) => code);
  expect(languages).toEqual(["en", "zh", "es", "ja", "ko"]);
  const resources: Record<string, Record<typeof languages[number], Record<string, string>>> = {
    app: TRANSLATIONS, release: RELEASE_COPY, settings: ME_COPY, history: HISTORY_COPY,
    recovery: HISTORY_RECOVERY_COPY, consent: SERVICE_CONSENT_COPY, connection: DEVICE_CONNECTION_COPY,
    onboarding: onboardingDetails, exit: ROOM_EXIT_COPY,
  };
  for (const [name, resource] of Object.entries(resources)) {
    const keys = new Set(languages.flatMap(language => Object.keys(resource[language])));
    for (const language of languages) {
      const missing = [...keys].filter(key => !resource[language][key]?.trim() || resource[language][key] === key);
      expect(missing, `Missing ${language} keys in ${name}`).toEqual([]);
    }
  }
});

it("has every dynamically selected Tarot summary and next step even if a whole row is deleted", () => {
  for (const { code } of LANGUAGE_OPTIONS) {
    for (const signal of ["opening", "soft_yes", "clear_signal", "blocked", "soft_no", "mixed_signal"]) {
      for (const part of ["summary", "guidance"]) {
        const key = `tarot.flow.chat.local.${part}.${signal}`;
        expect(TRANSLATIONS[code][key]?.trim(), `${code}:${key}`).toBeTruthy();
      }
    }
  }
});

it("literal translation keys used by app code exist", () => {
  const missing = new Set<string>();
  function scan(directory: string) {
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      const file = resolve(directory, entry.name);
      if (entry.isDirectory()) scan(file);
      else if (/\.tsx?$/.test(file) && !file.includes(".test.")) {
        for (const match of readFileSync(file, "utf8").matchAll(/\bt\(\s*["']([\w.-]+\.[\w.-]+)["']\s*\)/g)) if (!TRANSLATIONS.en[match[1]]) missing.add(match[1]);
      }
    }
  }
  scan(resolve(process.cwd(), "src"));
  expect([...missing].sort()).toEqual([]);
});
it("page copy provides every declared locale", () => {
  for (const [key, values] of Object.entries(LITERAL_COPY)) {
    for (const { code } of LANGUAGE_OPTIONS) expect(values[code]?.trim(), `${code}:${key}`).toBeTruthy();
  }
});
it("localized templates retain interpolation placeholders", () => {
  const placeholders = (text: string) => [...text.matchAll(/\{[a-zA-Z]+\}/g)].map(m => m[0]).sort();
  for (const [key, english] of Object.entries(TRANSLATIONS.en)) {
    for (const { code } of LANGUAGE_OPTIONS) if (TRANSLATIONS[code][key]) {
      expect(placeholders(TRANSLATIONS[code][key]), `${code}:${key}`).toEqual(placeholders(english));
    }
  }
});

it("authored JSX translations and conditional labels have registered resources", () => {
  const known = new Set([...Object.values(TRANSLATIONS.en), ...Object.keys(LITERAL_COPY)]);
  const unchangedCredits = new Set(["Hint", "HINT", "hint", "· NASA APOD"]);
  const missing = new Set<string>();
  const missingKeys = new Set<string>();
  function literals(node: ts.Node | undefined): string[] {
    if (!node) return [];
    if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) return [node.text];
    if (ts.isConditionalExpression(node)) return [...literals(node.whenTrue), ...literals(node.whenFalse)];
    return [];
  }
  function scan(directory: string) {
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      const file = resolve(directory, entry.name);
      if (entry.isDirectory()) { scan(file); continue; }
      if (!file.endsWith(".tsx") || file.includes(".test.")) continue;
      const source = ts.createSourceFile(file, readFileSync(file, "utf8"), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
      function visit(node: ts.Node) {
        let labels: string[] = [];
        if (ts.isJsxSelfClosingElement(node) && node.tagName.getText(source) === "LocalizedText") {
          const attribute = node.attributes.properties.find((item): item is ts.JsxAttribute => ts.isJsxAttribute(item) && item.name.getText(source) === "text");
          const value = attribute?.initializer;
          labels = literals(value && ts.isJsxExpression(value) ? value.expression : value);
        }
        if (ts.isCallExpression(node) && node.expression.getText(source) === "translateText") labels = literals(node.arguments[0]);
        if (ts.isCallExpression(node) && node.expression.getText(source) === "t") {
          for (const key of literals(node.arguments[0])) {
            if (!TRANSLATIONS.en[key]) missingKeys.add(key);
          }
        }
        for (const label of labels) {
          const normalized = label.replace(/\s+/g, " ").trim();
          if (/[A-Za-z]{3}/.test(normalized) && !known.has(normalized) && !unchangedCredits.has(normalized)) missing.add(normalized);
        }
        ts.forEachChild(node, visit);
      }
      visit(source);
    }
  }
  scan(resolve(process.cwd(), "src"));
  expect([...missing].sort()).toEqual([]);
  expect([...missingKeys].sort()).toEqual([]);
});

it("Today space titles are translated in every non-English locale", () => {
  for (const { code } of LANGUAGE_OPTIONS) {
    if (code === "en") continue;
    const untranslated = Object.keys(TRANSLATIONS.en).filter(key => key.startsWith("module.") && /[A-Za-z]{3}/.test(TRANSLATIONS.en[key]) && TRANSLATIONS[code][key] === TRANSLATIONS.en[key]);
    expect(untranslated, `${code} module titles left in English`).toEqual([]);
  }
});

it("room copy moved out of Compatibility, Animal Tarot and Personalities is translated in every locale", () => {
  const keys = Object.keys(TRANSLATIONS.en).filter(key => /^(compatibility|animalTarot|personalities)\./.test(key));
  expect(keys.length).toBeGreaterThan(0);
  for (const { code } of LANGUAGE_OPTIONS) {
    if (code === "en") continue;
    for (const key of keys) expect(TRANSLATIONS[code][key], `${code}:${key}`).not.toBe(TRANSLATIONS.en[key]);
  }
});
