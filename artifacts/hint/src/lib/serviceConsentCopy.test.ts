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

it("names both services wherever the request is made", () => {
  for (const language of ["en", "zh", "es", "ja", "ko"] as const) {
    expect(SERVICE_CONSENT_COPY[language].body).toContain("OpenAI");
    expect(SERVICE_CONSENT_COPY[language].body).toContain("AstrologyAPI");
  }
});
