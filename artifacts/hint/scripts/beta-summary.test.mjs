import { test } from "node:test";
import assert from "node:assert/strict";
import { compareCohorts, contribution, summarize } from "./beta-summary.mjs";

import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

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

test("reports a new reading separately from reopening the app, grouped by build", () => {
  const second = { ...report, sample: "b".repeat(32), build: "sample02", days: {
    ...report.days, "2026-12-08": { active: 1, daily_open: 1 },
  } };
  const summary = summarize([second, report, report]);
  assert.deepEqual(summary.day1, { eligible: 2, active: 2 });
  assert.deepEqual(summary.repeatReading.day1, { eligible: 2, active: 0 });
  assert.deepEqual(summary.repeatReading.day7, { eligible: 2, active: 1 });
  assert.deepEqual(summary.byBuild.map(row => row.repeatReading.day7.active), [0, 1]);
});

test("requires evidence of order for same-day receipt and invitation readings", () => {
  const events = { active: 1, daily_open: 1, download_open: 1, invite_open: 1 };
  const summary = () => summarize([{ ...report, days: { "2026-12-01": events } }]);
  assert.equal(summary().downloadAndReading, 0);
  assert.equal(summary().inviteAndReading, 0);
  events.receipt_read = 1;
  assert.equal(summary().downloadAndReading, 1);
  assert.equal(summary().inviteAndReading, 0);
  events.invite_read = 1;
  assert.equal(summary().inviteAndReading, 1);
  delete events.invite_open;
  assert.throws(summary, /sequence/);
});

test("price interest excludes conflicting votes and never becomes a test purchase", () => {
  const vote = (id, answers) => ({ ...report, sample: id.repeat(32), days: {
    "2026-12-01": { active: 1, price_view: 2, ...answers },
  } });
  const result = summarize([vote("a", { price_yes: 1 }), vote("a", { price_yes: 1 }),
    vote("b", {}), vote("c", { price_no: 1 }), vote("c", { price_yes: 1 }), vote("d", { price_unsure: 1 })]);
  assert.deepEqual(result.statedInterestUsd199, { viewed: 4, yes: 1, no: 0, unsure: 1, conflicting: 1, unanswered: 1 });
  assert.equal(result.simulatedPurchases, 0);
});

const first = { start: "2025-11-01", end: "2025-11-07", newReaders: 10, payers: 2, netReceiptsCents: 290,
  voiceCents: 30, readingCents: 40, hostingCents: 20, chartCents: 10, supportCents: 20, acquisitionCents: 100 };
const next = { ...first, start: "2025-11-08", end: "2025-11-14", acquisitionCents: 250 };
const ledger = { through: "2025-12-01", currency: "USD", observationDays: 14, cohorts: [next, first] };

test("compares fully observed periods after acquisition costs, including a loss", () => {
  const result = compareCohorts(ledger);
  assert.equal(result.positivePaidPeriods, 1);
  assert.deepEqual(result.periods.map(row => row.afterCostsCents), [70, -80]);
  assert.deepEqual(result.periods.map(row => row.acquisitionPerPayerCents), [50, 125]);
  assert.throws(() => compareCohorts({ ...ledger, cohorts: [first, first] }), /overlapping/);
  assert.throws(() => compareCohorts({ ...ledger, through: "2025-11-26" }), /Incomplete/);
  assert.throws(() => compareCohorts({ ...ledger, cohorts: [{ ...first, payers: 11 }] }), /payer/);
  assert.throws(() => compareCohorts({ ...ledger, cohorts: [{ ...first, payers: 0 }] }), /payer/);
});

test("the report command accepts a separate ledger, rejects missing costs and prints no sample IDs", () => {
  const folder = mkdtempSync(join(tmpdir(), "hint-cohorts-"));
  try {
    const file = join(folder, "reports.jsonl");
    const costs = join(folder, "costs.json");
    const run = (...args) => execFileSync(process.execPath,
      [fileURLToPath(new URL("./beta-summary.mjs", import.meta.url)), file, ...args], { encoding: "utf8", stdio: "pipe" });
    writeFileSync(file, JSON.stringify(report));
    assert.equal(JSON.parse(run()).actual, null);
    writeFileSync(costs, JSON.stringify(ledger));
    const output = run(costs);
    assert.equal(output.includes(report.sample), false);
    assert.equal(JSON.parse(output).actual.positivePaidPeriods, 1);
    writeFileSync(costs, JSON.stringify({ ...ledger, cohorts: [{ ...first, voiceCents: undefined }] }));
    assert.throws(() => run(costs), /voiceCents/);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
});
