# Hint commercial pilot

December 12, 2026 · Private beta · Local candidate

Keep the six original backgrounds and all readings free. Night Garden adds Wisteria and Lotus Pond. The proposed one-time price is US$1.99. Sales remain disabled outside the local Xcode scheme.

The nine commercial rows in the December 12 quality review average **3.7/10** with equal weights. That is a baseline. A new score of 8 requires evidence from the intended setting. No real receipts, voluntary tester exports or cost records were included in this pass.

## Run the price study

Build the mobile app from `artifacts/hint` with `VITE_HINT_BETA_REPORT=1 VITE_HINT_PRICE_STUDY=1 pnpm run mobile:build`. Use the ordinary app scheme for the survey. For the transaction test, omit the study flag and use the separate [local StoreKit scheme](recovery-and-night-garden.md). Keep both flags off in a public build.

1. In Profile → Settings → Storage, enable Beta diagnostics on a consenting test profile. No earlier activity is recorded. Leave diagnostics off on a second profile as a control.
2. Open Tarot room backgrounds. Before selecting an answer, ask what the pack includes, whether it recurs and what stays free. Record misunderstandings separately from interest.
3. Answer Yes, No or Unsure, or leave without answering. Check that the control profile sees no question. An answer should never open a transaction sheet or unlock artwork. The question is suppressed while the response remains in the local 35-day report.
4. Complete a reading. After the seventh full UTC day following the first observed reading, use Review report and Copy report. Keep voluntary exports in a private location outside Git. Withdrawal deletes the on-device report. Previously copied exports are separate.

Run `node scripts/beta-summary.mjs reports.jsonl` with one copied report per line. Repeated exports of the same sample count once. One sample represents one local opt-in on one build. Build changes and manual reporting limit what can be inferred about all readers.

| Metric | Interpretation |
| --- | --- |
| statedInterestUsd199 | Counts yes, no, unsure, conflicting responses and unanswered views separately. A view means the panel rendered, which does not guarantee someone saw it. |
| day1 and day7 | Any activity on a fully observed return day, including opening Settings. |
| repeatReading | A Daily opening or Tarot reveal continued to the reading on the return day. Use the eligible count as the denominator. |
| downloadAndReading and inviteAndReading | A reading followed a receipt or invitation link. Same-day sequences require an explicit ordering marker. A sample may qualify for both. No link or invite token is stored. |
| simulatedPurchases | Verified test outcomes in the local flow. Existing ownership, restore and survey answers are excluded. |

## Compare paid cohorts

Run `node scripts/beta-summary.mjs reports.jsonl costs.json`. Without a ledger the actual result is null. The [single-period fields](under-five-review-2026-12-11.md#pilot-measurements) remain supported. For multiple periods, supply a JSON object with the following fields.

| Field | Meaning |
| --- | --- |
| currency | USD |
| through | Last fully reconciled UTC date, YYYY-MM-DD |
| observationDays | Same positive number of days from acquisition per reader, including the first day |
| cohorts | Array of distinct acquisition periods, with each new reader allocated once |
| Each period | Inclusive start and end dates, newReaders, payers, netReceiptsCents, readingCents, voiceCents, chartCents, hostingCents, supportCents and acquisitionCents |

Use integer cents, deduct refunds and store fees from receipts, include billed retries and allocate shared costs once. The script rejects overlapping and immature periods. It cannot audit the source figures. Compare readers, payers and contribution after all listed costs across multiple periods. A positive period alone cannot establish repeatable profitable growth.

## Verification still needed for 8

| Area | Remaining evidence |
| --- | --- |
| Offer and demand | Independent readers understand the offer. Measure stated interest separately from completed paid orders. |
| Purchase and restore | Verify the native sheet, cancellation, pending approval, offline relaunch, revoked access and a replacement device. Confirm an existing archive stays readable. |
| Referral and conversion | Test the hosted association and download page on a phone. Follow both link types to a first reading and reconcile known actions against opt-in exports. |
| Return and contribution | Collect actual day 1 and day 7 repeat readings. Reconcile net receipts and costs for multiple fully observed acquisition groups. |

Local checks passed for 2,172 app tests, 35 script tests, type checking, both mobile web builds, static iOS preflight and the packaged receipt files. The Swift store plugin compiled for iPhone in Debug and Release. Only the Debug object contained the test identifier. The app suite used simulated browser and store behavior. The simulator service and live domain were unreachable. The main bundle size warning remains.
