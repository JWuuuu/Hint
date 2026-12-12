import { expect, it } from "vitest";
import { nextLetterTime } from "./NextLetterTime";

it.each([
  ["2027-03-13", "2027-03-14"], ["2027-03-14", "2027-03-15"],
  ["2027-11-07", "2027-11-08"], ["2026-12-31", "2027-01-01"],
])("uses the next local midnight after %s", (day, next) => {
  const result = nextLetterTime(day, "en");
  expect(result.dateTime).toBe(new Date(next + "T00:00:00").toISOString());
  expect(result.label).toMatch(/12:00\sAM/);
});

it.each([
  ["en", "Next letter"],
  ["zh", "下一封信"],
  ["es", "Próxima carta"],
  ["ja", "次の手紙"],
  ["ko", "다음 편지"],
] as const)("labels the next letter in %s", (language, label) => {
  expect(nextLetterTime("2026-12-11", language).label).toContain(label);
});
