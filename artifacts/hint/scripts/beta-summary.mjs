import { readFileSync } from "node:fs";

const supportedEvents = new Set([
  "active", "download_open", "daily_open", "tarot_reveal", "offer_view", "buy_tap",
  "test_purchase", "pending", "cancelled", "restored", "restore_empty", "access_removed",
  "store_error", "app_error", "promise_error", "slow_start", "service_error", "connected",
]);

const oneDay = 86400000;
function dateNumber(date) {
  const ms = Date.parse(date);
  if (!Number.isFinite(ms) || new Date(ms).toISOString().slice(0, 10) !== date) throw Error("Invalid report day");
  return ms / oneDay;
}

// One sample is one local opt-in on one build. Repeated copies overlap.
// Combining by presence per day avoids billing a restore or a duplicate export.
export function summarize(reports) {
  const samples = new Map();
  for (const report of reports) {
    if (report?.version !== 1 || typeof report.sample !== "string" || typeof report.build !== "string" || !/^[a-f0-9]{32}$/.test(report.sample) ||
        !/^[a-zA-Z0-9_-]{6,16}$/.test(report.build) || !report.days || typeof report.days !== "object" || Array.isArray(report.days) || !report.exported) throw Error("Invalid beta report");
    const end = dateNumber(report.exported);
    const sample = samples.get(report.sample) ?? { build: report.build, exports: new Set(), days: new Map() };
    if (sample.build !== report.build) throw Error("Report ID reused across builds");
    sample.exports.add(end);
    for (const [date, counts] of Object.entries(report.days)) {
      const day = dateNumber(date);
      if (day > end || day < end - 34 || counts?.active !== 1) throw Error("Invalid activity window");
      const events = sample.days.get(day) ?? new Set();
      for (const [name, value] of Object.entries(counts)) {
        if (!supportedEvents.has(name)) throw Error("Unknown beta event");
        if (!Number.isInteger(value) || value < 1 || value > 999) throw Error("Invalid event count");
        events.add(name);
      }
      sample.days.set(day, events);
    }
    samples.set(report.sample, sample);
  }
  const rows = Array.from(samples.values());
  const has = (row, event) => [...row.days.values()].some(day => day.has(event));
  const read = events => events.has("daily_open") || events.has("tarot_reveal");
  const readers = rows.filter(row => [...row.days.values()].some(read));
  function returns(offset) {
    let eligible = 0, active = 0;
    for (const row of readers) {
      const first = Math.min(...[...row.days].filter(([, events]) => read(events)).map(([day]) => day));
      // The export day is incomplete and older exports can leave gaps.
      const target = first + offset;
      if (![...row.exports].some(end => target >= end - 34 && target < end)) continue;
      eligible++;
      if (row.days.has(first + offset)) active++;
    }
    return { eligible, active };
  }
  function readAfterDownload(row) {
    // Only day buckets are collected. Same-day order is unknown.
    const first = Math.min(...[...row.days].filter(([, events]) => events.has("download_open")).map(([day]) => day));
    return [...row.days].some(([day, events]) => day >= first && read(events));
  }
  const count = event => rows.filter(row => has(row, event)).length;
  return {
    samples: rows.length, firstObservedReading: readers.length, day1: returns(1), day7: returns(7),
    downloadOpens: count("download_open"), downloadAndReading: readers.filter(readAfterDownload).length,
    offerViews: count("offer_view"), buyTaps: count("buy_tap"), simulatedPurchases: count("test_purchase"),
    restored: count("restored"), storeErrors: count("store_error"), accessRemoved: count("access_removed"),
    slowStarts: count("slow_start"), connectionFailures: count("service_error"),
    appErrors: rows.filter(row => has(row, "app_error") || has(row, "promise_error")).length,
    builds: [...new Set(rows.map(row => row.build))].sort(),
  };
}

// Actual receipts and expenses are separate inputs for the same period.
// Simulated purchases are never treated as payments.
export function contribution(ledger) {
  const fields = ["payers", "netReceiptsCents", "readingCents", "voiceCents", "chartCents", "hostingCents", "supportCents", "acquisitionCents"];
  for (const key of fields) {
    if (!Number.isSafeInteger(ledger?.[key]) || (ledger[key] < 0 && key !== "netReceiptsCents")) throw Error("Invalid or missing " + key);
  }
  const costsCents = fields.slice(2).reduce((total, field) => total + ledger[field], 0);
  const afterCostsCents = ledger.netReceiptsCents - costsCents;
  if (!Number.isSafeInteger(costsCents) || !Number.isSafeInteger(afterCostsCents)) throw Error("Invalid totals");
  const rounded = ledger.payers ? Math.round(Math.abs(afterCostsCents) / ledger.payers) : 0;
  const perPayerCents = ledger.payers ? (afterCostsCents < 0 && rounded ? -rounded : rounded) : null;
  return { costsCents, afterCostsCents, perPayerCents };
}

if (import.meta.main) {
  const [file, costs] = process.argv.slice(2);
  if (!file) throw Error("Pass a beta report JSONL file and optionally a separate cost ledger JSON file.");
  const reports = readFileSync(file, "utf8").split(/\r?\n/).filter(line => line.trim()).map(line => JSON.parse(line));
  console.log(JSON.stringify({ beta: summarize(reports), actual: costs ? contribution(JSON.parse(readFileSync(costs, "utf8"))) : null }, null, 2));
}
