// @vitest-environment jsdom
import { expect, it } from "vitest";
import { getDailyReport } from "./dailyReport";

const reader = { anonId: "score-check", birthDetails: { birthDate: "2000-04-17" } };

function scores(date: Date, streak?: number) {
  // Include the old view input to check that streaks cannot change historical scores.
  const input = { ...reader, date, ritualStreak: streak };
  const report = getDailyReport(input);
  return [report.overallScore, ...report.scores.map(item => item.score)];
}

it("uses the same scores at midnight and noon on every date of the year", () => {
  const mismatches = [];
  for (let day = 1; day <= 365; day++) {
    const midnight = scores(new Date(2026, 0, day), 7);
    const noon = scores(new Date(2026, 0, day, 12), 7);
    if (midnight.some((value, index) => value !== noon[index])) mismatches.push(day);
  }
  expect(mismatches).toHaveLength(0);
});

it("keeps day scores equal to the period inputs across check-ins", () => {
  const day = new Date(2026, 11, 11);
  expect(scores(day, 14)).toEqual(scores(day));
  expect(scores(day, 1)).toEqual(scores(day, 0));
});
