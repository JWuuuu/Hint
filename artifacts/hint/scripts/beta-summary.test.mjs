import { test } from "node:test";
import assert from "node:assert/strict";
import { contribution, summarize } from "./beta-summary.mjs";

const report = { sample: "f".repeat(32), build: "sample01", version: 1, exported: "2026-12-10", days: {
  "2026-12-01": { active: 1, tarot_reveal: 1, offer_view: 2, test_purchase: 1 },
  "2026-12-02": { active: 1, restored: 1 },
} };
test("duplicate exports, restores and repeated views do not inflate simulated sales", () => {
  const summary = summarize([report, report]);
  assert.equal(summary.offerViews, 1);
  assert.equal(summary.simulatedPurchases, 1);
  assert.equal(summary.restored, 1);
  assert.deepEqual(summary.day1, { eligible: 1, active: 1 });
  assert.deepEqual(summary.day7, { eligible: 1, active: 0 });
  assert.deepEqual(summarize([{ ...report, exported: "2026-12-08" }]).day7, { eligible: 0, active: 0 });
  assert.throws(() => summarize([{ ...report, exported: "2026-11-30" }]));
});
test("requires actual costs and net receipts and never estimates a return from test orders", () => {
  assert.throws(() => contribution(report));
  const actual = { payers: 2, netReceiptsCents: 300, readingCents: 60, voiceCents: 20, chartCents: 20, hostingCents: 80, supportCents: 100, acquisitionCents: 40 };
  assert.deepEqual(contribution(actual), { costsCents: 320, afterCostsCents: -20, perPayerCents: -10 });
  assert.equal(contribution({ ...actual, payers: 0, netReceiptsCents: 0 }).perPayerCents, null);
});

test("missing export windows do not count as missed returns", () => {
  const early = { ...report, exported: "2026-12-01", days: { "2026-12-01": { active: 1, daily_open: 1 } } };
  const late = { ...report, exported: "2027-02-01", days: { "2027-02-01": { active: 1 } } };
  const summary = summarize([late, early]);
  assert.deepEqual(summary.day1, { eligible: 0, active: 0 });
  assert.deepEqual(summary.day7, { eligible: 0, active: 0 });
});

test("counts only readings on or after a receipt visit in the receipt cohort", () => {
  const days = { ...report.days, "2026-12-09": { active: 1, download_open: 1 } };
  assert.equal(summarize([{ ...report, days }]).downloadAndReading, 0);
  assert.equal(summarize([{ ...report, days: { ...days, "2026-12-10": { active: 1, daily_open: 1 } } }]).downloadAndReading, 1);
});

test("rejects duplicate identifiers disguised as arrays and unsupported event fields", () => {
  assert.throws(() => summarize([{ ...report, sample: [report.sample] }]));
  assert.throws(() => summarize([{ ...report, days: { "2026-12-01": { active: 1, unknown: 1 } } }]));
});

test("rounds losses and gains symmetrically at half a cent", () => {
  const costs = { payers: 2, netReceiptsCents: 1, readingCents: 0, voiceCents: 0, chartCents: 0, hostingCents: 0, supportCents: 0, acquisitionCents: 0 };
  assert.equal(contribution(costs).perPayerCents, 1);
  assert.equal(contribution({ ...costs, hostingCents: 2 }).perPayerCents, -1);
});
