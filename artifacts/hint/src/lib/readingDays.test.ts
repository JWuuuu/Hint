import { expect, it } from "vitest";
import { countReadingDays } from "./readingDays";
it("counts actual distinct reading days in the selected period, including server-only dates", () => {
  expect(countReadingDays([], "2026-09-01", "2026-09-30")).toBe(0);
  expect(countReadingDays(["2026-09-08", "2026-09-08", "2026-09-09", "2026-08-31", "invalid"], "2026-09-01", "2026-09-30")).toBe(2);
});

it("ignores impossible calendar days and non-date values in an otherwise valid month", () => {
  expect(countReadingDays(["2028-02-29", "2028-02-30", "2028-02-31", "2028-02", "2028-02-07"], "2028-01-01", "2028-12-31")).toBe(2);
});
