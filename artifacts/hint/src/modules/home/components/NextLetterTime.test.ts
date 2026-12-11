import { expect, it } from "vitest";
import { nextLetterTime } from "./NextLetterTime";

it.each([
  ["2026-03-07", "Mar 7, 6:00 PM"],
  ["2026-03-08", "Mar 8, 7:00 PM"],
  ["2026-10-31", "Oct 31, 7:00 PM"],
  ["2026-11-01", "Nov 1, 6:00 PM"],
])("uses Chicago's offset at the reset after %s", (day, local) => {
  expect(nextLetterTime(day, "en", "America/Chicago").label.replace(/\s/g, " ")).toContain(local);
});

it("keeps one UTC midnight across a year boundary and displays the local calendar date", () => {
  const chicago = nextLetterTime("2026-12-31", "en", "America/Chicago");
  const taipei = nextLetterTime("2026-12-31", "en", "Asia/Taipei");
  expect(chicago.dateTime).toBe("2027-01-01T00:00:00.000Z");
  expect(taipei.dateTime).toBe(chicago.dateTime);
  expect(chicago.label).toMatch(/Dec 31, 6:00\sPM/);
  expect(taipei.label).toMatch(/Jan 1, 8:00\sAM/);
  expect(nextLetterTime("2026-12-31", "en", "UTC").label).toMatch(/Jan 1, 12:00\sAM/);
});

it.each([
  ["en", "Next letter"],
  ["zh", "下一封信"],
  ["es", "Próxima carta"],
  ["ja", "次の手紙"],
  ["ko", "다음 편지"],
] as const)("labels the next letter in %s", (language, label) => {
  expect(nextLetterTime("2026-12-11", language, "Asia/Taipei").label).toContain(label);
});
