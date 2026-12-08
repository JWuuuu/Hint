import { expect, it } from "vitest";
import { SERVICE_CONSENT_COPY } from "./serviceConsentCopy";

it("has every permission line in all five languages, with its placeholders", () => {
  const keys = Object.keys(SERVICE_CONSENT_COPY.en);
  for (const language of ["zh", "es", "ja", "ko"] as const) {
    for (const key of keys) {
      const line = SERVICE_CONSENT_COPY[language][key as keyof typeof SERVICE_CONSENT_COPY.en];
      expect(line, `${language} ${key}`).toBeTruthy();
      expect(line.includes("{date}"), `${language} ${key}`).toBe(SERVICE_CONSENT_COPY.en[key as keyof typeof SERVICE_CONSENT_COPY.en].includes("{date}"));
    }
  }
});

const FACTS = {
  en: { together: "Together", history: "history", birth: "birth", device: "device", settings: "Settings" },
  zh: { together: "合盘", history: "历史", birth: "出生", device: "设备", settings: "设置" },
  es: { together: "Juntos", history: "historial", birth: "nacimiento", device: "dispositivo", settings: "Ajustes" },
  ja: { together: "ふたり", history: "履歴", birth: "出生", device: "端末", settings: "設定" },
  ko: { together: "함께", history: "기록", birth: "출생", device: "기기", settings: "설정" },
} as const;

it("says before withdrawing what happens to Together invitations already sent", () => {
  for (const language of ["en", "zh", "es", "ja", "ko"] as const) {
    const line = SERVICE_CONSENT_COPY[language].withdrawConfirm, facts = FACTS[language];
    // Still answerable, until 7 days after sending or until history is cleared, and the answer uses the creator's birth details.
    for (const fact of [facts.together, "7", facts.history, facts.birth]) expect(line, `${language}: ${fact}`).toContain(fact);
  }
});

it("promises only what this device does when it asks for permission", () => {
  for (const language of ["en", "zh", "es", "ja", "ko"] as const) {
    expect(SERVICE_CONSENT_COPY[language].note, language).toContain(FACTS[language].device);
    expect(SERVICE_CONSENT_COPY[language].note, language).toContain(FACTS[language].settings);
  }
});

it("names both services wherever the request is made", () => {
  for (const language of ["en", "zh", "es", "ja", "ko"] as const) {
    expect(SERVICE_CONSENT_COPY[language].body).toContain("OpenAI");
    expect(SERVICE_CONSENT_COPY[language].body).toContain("AstrologyAPI");
  }
});
