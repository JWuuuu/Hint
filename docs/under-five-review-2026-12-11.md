# Hint readiness review | December 11, 2026

This pass revisits the 16 rows below 5 in the [original 40-area audit](hint-readiness-2026-12-11.md). The current estimates reflect the local iPhone candidate and the public checks described below. They are judgment calls, not percentages or a new overall grade. An 8 requires evidence that the experience works in its intended setting.

## Release and reliability

| Area | Earlier | Now | Evidence and what remains for 8 |
| --- | ---: | ---: | --- |
| Code integration | 4 | 6.5 | A separate source copy reproduced all 761 mobile web files using the installed dependencies and mobile settings. The shared checkout includes uncommitted changes from multiple workstreams. Review the combined diff, then verify a clean revision with a fresh dependency install. |
| Signed iPhone | 2 | 2 | Both Swift configurations compiled to object files. SwiftPM setup blocked the Xcode build. Install and upgrade the signed revision on an iPhone, then check stored readings and credentials. |
| Browser and native journey | 3 | 4 | The app entry tests cover signup, Explore, recovery, profile sync and the first card with simulated service responses. The new download browser check was discovered on both phone sizes. Local browser launch and preview listening failed. Run both WebKit projects and the native journey. |
| Hosting and provider continuity | 3 | 5 | Render showed a startup page before health and readiness returned JSON after roughly 40 seconds. Cancelling before enrollment now preserves the invite. Verify sustained cold and warm latencies, real enrollment, voice, charts and personal readings. |
| Database and recovery | 3.5 | 4 | Added an isolated PostgreSQL dump, restore and rollback check to candidate verification. PostgreSQL was unavailable locally. Run the database suite and restore rehearsal, then verify the hosted backup policy. |
| Identity and replacement | 3 | 6 | Local tests cover lost replies, switching profiles, stale disconnects and using the restored credential after relaunch. Test contention on PostgreSQL and a transfer between two phones. A previously activated code is required. Local-only data stays behind. |
| Crash and failure monitoring | 2 | 4 | Testers can review local counts of app errors, rejected promises, slow starts and store failures per build. Native crash reporting, delivery and incident response remain unverified. |
| Store and distribution | 3 | 3.5 | Added release checks for the test-only product and receipt association. No signed archive, reviewer account journey or distribution evidence. |

## Commercial readiness

| Area | Earlier | Now | Evidence and what remains for 8 |
| --- | ---: | ---: | --- |
| Offer and pricing | 2 | 7 | Night Garden previews Wisteria and Lotus Pond for a simulated one-time US$1.99. Six backgrounds and reading features remain free. Test whether people understand and want the offer. |
| Purchase and unlock | 0 | 4 | Simulated approval, cancellation, pending approval and repeated callbacks passed. Verify the native sheet and actual entitlement in StoreKit before considering a sales build. |
| Restore and lifecycle | 0 | 4 | Confirmed UI behavior for restore, empty results, lookup failure and revocation. Verified ownership can bypass the price lookup. Exercise offline relaunch, refunds and a replacement phone in StoreKit. |
| Acquisition and referral | 3 | 4 | Native receipt navigation now supports cold and warm links. The live download and Apple association addresses both showed the general site navigation. Publish the correct site files, test on a real phone and verify the recipient journey. |
| Conversion analytics | 2 | 4 | Consenting testers can copy build-specific activity counts. The summary deduplicates overlapping reports and separates restores from simulated orders. Verify coverage against actual pilot activity. |
| Retention and willingness to pay | 1 | 2 | Day 1 and day 7 reporting is ready for opt-in samples. No real cohort or paid demand data was available. |
| Cost and contribution | 2 | 3 | The summary accepts a separate actual cost ledger. Reconcile net receipts with real provider, retry, support, hosting and acquisition costs. |
| Repeatable profitable growth | 0 | 0 | No paid cohorts or verified positive contribution. Require repeat results across acquisition periods before claiming this. |

## Verification

The full frontend run passed 2,024 tests across 194 files. The 42 checks repeated in pilot mode overlap that suite. All 26 script tests passed. Type checking, ordinary mobile and pilot builds, source preflight, local receipt files and the iOS asset comparison passed. The simulated product identifier was present in the debug Swift object and absent from the release object.

The previous server run passed 178 direct tests and 101 checks using in-memory HTTP. The 60 PostgreSQL tests and the new backup rehearsal remain unrun. The backup script passed syntax and refusal checks. No public data was changed, no invitation was redeemed against the live service, and no charge was made.

## Pilot measurements

Build the beta client with `VITE_HINT_BETA_REPORT=1`. In Profile → Settings → Storage, a tester can enable Beta diagnostics, inspect a report and copy it. Collection is off by default. Turning it off erases the local report. Only enable recovery after the [migration and server checks](recovery-and-night-garden.md).

From the app directory, run `node scripts/beta-summary.mjs reports.jsonl` with one voluntarily supplied report per line. A sample represents a local opt-in on a build. The summary counts samples with each event. Day 1 and day 7 are UTC days after the first observed card opening or Tarot reveal within the 35-day window. Incomplete observation periods are excluded. A link open and a reading on the same sample do not prove attribution. Manual reporting favors testers who return, so these figures cannot establish population retention.

To include actual costs, append a second JSON file containing integer fields for the same period. Use `payers` for the unique payer count and `netReceiptsCents` for receipts after refunds and store deductions. Supply `readingCents`, `voiceCents`, `chartCents`, `hostingCents`, `supportCents` and `acquisitionCents`, including failed requests and retries where billed. A missing ledger gives no financial estimate. No simulated transaction enters revenue.

After a website release, run `node scripts/check-receipt-links.mjs --live` from the app directory. The local check validates the built landing page and association JSON. The live check also rejects redirects, unexpected response types and the generic website fallback.
