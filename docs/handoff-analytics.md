# Hint analytics options

December 12, 2026

Both local branches start at `a0994223d50f0ef08858cb056c4747ca726d8c2b` on `candidate/hint-iphone-2026-12-11`. Pick one. Neither was merged, pushed or deployed. Each branch has one implementation commit followed by this handoff.

| Option | Branch | Implementation commit |
| --- | --- | --- |
| A. Opt-in return visits | `job/analytics-collector-1212` | `0b8b43dff0878746a617cd594ac98c0df60bcc56` |
| B. Ask directly | `job/analytics-ask-1212` | `3da7e4f4bf9b68d6aaf5036f1f14ccf018e400fa` |

Both remove the unused PostHog calls, including the development payload logs. The existing Beta diagnostics report remains local until the tester chooses to copy it. It never grants permission to upload anything.

## A. Opt-in return visits

I chose Hint’s API because it can reuse existing device authentication and rate limits, reject unknown fields and avoid a third-party SDK that could capture page addresses. No new database migration, third-party account or key is needed. The tradeoff is that the pilot relies on retaining the API’s structured logs.

1. For a future private pilot, enable `HINT_BETA_RETENTION=1` on the API with info logging enabled. Build the iOS app with `VITE_HINT_RETENTION=1` and the configured HTTPS API base. Both flags default off. The local diagnostics flag is independent.
2. On a connected test profile, open Profile → Settings → Profiles & storage → Share return visits. The checkbox starts unchecked. Enabling it alone sends nothing. The same explanation appears in Settings and the privacy policy in English, Chinese, Spanish, Japanese and Korean.
3. The first confirmed Daily opening or Tarot reveal continued to the reading after consent starts Day 0. A launch, foreground return or reading on UTC Day 1 or Day 7 sets that day’s flag. These flags measure activity, not repeat readings. No previous history is imported.
4. The authenticated `POST /api/beta/retention` accepts only a random per-opt-in UUID (`sample`), the UTC date (`firstDay`) and two booleans (`day1`, `day7`). It rejects query strings, extra fields, impossible dates and old reports. Requests omit referrers and cookies and refuse redirects. No reading text, card details, journal entries, birth data, names, routes, links or profile IDs enter the study payload. The existing authorization header stays separate.
5. A 204 acknowledges a structured log entry. The app retries failed snapshots on later activity or reconnection through Day 14. A reconnection alone never counts as a visit. Changing profiles cancels pending work for the previous profile. Turning sharing off removes the local choice and queue. Re-enabling creates a fresh study ID. Previously received entries remain subject to server log retention.

### Counting returns

Before the pilot, confirm restricted log access, retention covering the observation window and a deletion schedule. A 204 cannot guarantee downstream log retention. If logs expire sooner, export daily. Keep exports outside Git. In production JSON logs, select entries with message `Beta return visit` and save only each nested `retention` object as one JSON line.

From `artifacts/hint`, run `node scripts/retention-summary.mjs returns.jsonl YYYY-MM-DD YYYY-MM-DD` using the first and last complete UTC days covered by the export. The summary combines repeated snapshots by study ID, excludes incomplete return days and prints aggregate counts only. For each day, divide active by eligible when eligible is positive. Allow for late retries before finalizing results.

One opt-in is one sample. Re-enrollment can count a tester twice. Missing deliveries, withdrawal, lost logs and changes of device can look like nonreturns. These are pilot observations only.

### Proposed App Store privacy answers for A

For a build with this feature, answer **Yes** to collecting data. The session authenticates a known device and profile. Treat the data as linked even though the study log omits those identifiers. The table matches the updated iOS privacy manifest. Existing disclosures for unrelated features still need their own review.

| Data type | Purposes | Linked to user | Used for tracking |
| --- | --- | --- | --- |
| Usage Data → Product Interaction | Analytics | Yes | No |
| Identifiers → User ID | App Functionality, Analytics | Yes | No |
| Identifiers → Device ID | App Functionality, Analytics | Yes | No |
| Contact Info → Name | App Functionality only, unchanged | Yes | No |
| User Content → Other User Content | App Functionality only, unchanged | Yes | No |

No advertising, third-party tracking, cross-app matching or tracking domains are added. App Store Connect was not opened or changed. Confirm final answers against the shipping build and actual log practices before submission.

## B. Ask directly

Use `docs/tester-check-in.md` on the ask branch. Agree on the dates with each tester, ask after each target day ends and keep missing or uncertain replies separate from a definite no. No collector, API changes, automatic return reporting or additional analytics disclosure. No testers were contacted.

## Verification

| Check | A | B |
| --- | --- | --- |
| Focused app tests | 117 passed in 14 files | 43 passed in 8 files |
| API route tests | 12 passed in memory | No API changes |
| Summary tests | 11 existing and 2 new passed | 11 existing passed |
| TypeScript | Shared libraries, app and API passed | Shared libraries and app passed |
| Mobile bundle, iOS source checks, privacy plist and Capacitor asset comparison | Passed, 767 files matched | Passed, 767 files matched |

The shared app checks covered navigation, Daily, profile storage, local reports, legal copy, lifecycle and API transport. A also covered consent in all five languages, private payloads, retries, profile isolation, UTC boundaries, recovery and deep links. The API build passed. A temporary in-memory test sent a simulated first reading and both returns through app code, Express and the summary. It received three 204s and counted one eligible, active sample on each return day. Session lookup and rate-limit storage were simulated. The upload URL was absent in A’s ordinary mobile build and present in the pilot bundle.

Checks used Node 24 and locally copied dependencies after an offline install lacked a cached package. Mobile builds used fixture configuration. The existing large bundle warning remains.

## Still unverified

Xcode 27.2 stopped during Swift package resolution on both branches because the sandbox denied `sandbox_apply`. CoreSimulator could not connect. No installed iPhone or iPad interaction, signed build, live API delivery, real log retention, real tester returns or App Store submission was verified. No website or browser was used.
