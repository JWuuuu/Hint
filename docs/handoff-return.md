# Daily letters and reminders

December 12, 2026 · `job/return-1212` · Awaiting approval to merge

The Chicago screenshot now shows the next letter at **12:00 AM on December 13**. The same opened card previously showed **6:00 PM on December 12**. Today keeps the same layout.

| iPhone Air | Before | After |
| --- | --- | --- |
| Today | [Sealed letter](return-simulator/before-today.jpg) | [Sealed letter](return-simulator/after-today.jpg) |
| Opened letter | [6 PM reset](return-simulator/before-opened.jpg) | [Local midnight](return-simulator/after-opened.jpg) |
| Profile → Settings | [Original controls](return-simulator/before-settings.jpg) | [Enabled at 9 AM](return-simulator/after-settings.jpg) · [Off](return-simulator/after-disabled.jpg) |

| First opening on iPhone | After refusing on iPad mini |
| --- | --- |
| ![Small reminder sheet after the first opened letter](return-simulator/after-offer.jpg) | ![Notification refusal with a shortcut to Settings](return-simulator/ipad-refused.jpg) |

[System permission prompt](return-simulator/after-permission.jpg) · [Daily date strip](return-simulator/after-daily.jpg) · [iPad Settings after refusal](return-simulator/ipad-settings.jpg)

## What changed

The phone sends a local calendar date for the letter, check-in, Daily strip and receipt. Active dates must be within one calendar day of server UTC in either direction. Omitted dates still default to UTC for older builds. The two Daily receipt names share the authenticated tester’s assignment under one transaction lock. A retry or a return to an opened date keeps the same card and opening time. Older flipped pulls with no receipt keep their card and use their stored creation time, the only timestamp available.

Earlier saved notes and readings use a separate `historyDate`. History cannot issue or reveal a card. **Release the matching API before distributing this app build.** An older server could ignore that field and apply a historical edit to the active date. No database migration is required by this branch.

The first fresh reveal offers a reminder when the reader closes the letter. The offer is saved once per local tester profile. Launch and restored readings never prompt. Only **Remind me** can request permission. The time defaults to 9 AM and can be changed in Profile → Settings. English, Chinese, Spanish, Japanese and Korean cover the sheet, Settings and lock screen.

iOS gets up to seven individual local notifications. Opening a letter cancels that date. The app replenishes the queue on launch, return to the foreground, local day changes and receipt updates. The queue stops after the scheduled dates if the app stays closed. Lock-screen text is fixed by language. The native bridge accepts dates and language only.

## Verification

| Check | Result |
| --- | --- |
| Focused app tests in Chicago | 232 passed across 17 files |
| Calendar and reminder subset | 96 passed in each of America/Chicago, Asia/Taipei and Pacific/Kiritimati (UTC+14). These overlap the app total. |
| API calendar, generated schemas and real Daily routers with a database fixture | 35 passed across 3 files |
| Type checks | `pnpm run typecheck:libs`, `pnpm run typecheck:api` and `pnpm run typecheck:web` passed. The last command checks bundled app TypeScript. |
| iOS build | Mobile bundle, Capacitor copy, static iOS source preflight and Xcode Simulator builds passed. |

The date tests cover 11:58 PM and 12:02 AM on both sides of March 14, 2027, a return to the opened 14th, check-in credit, the strip, the printed date and scores. A chosen 2:30 AM becomes 3:30 AM on Chicago’s spring-forward day only. Tests also cover duplicate open requests, late sealed responses, invalid dates, historical note edits, denial, rescheduling, cancellation and all five languages.

Xcode ran the bundled app with a separate Simulator identity and offline tester responses. The initial cold launches timed out at connection. The completed runs passed after waiting for the tester screen. The screenshots are full-resolution JPEG copies of Simulator captures. The fixture, test target and queue probe are confined to the local verification copy.

* **iPhone Air** verified the sheet, system prompt after consent, reopening without a second offer, enabled time, switch off and Daily. A separate run read back the iOS pending queue. It held seven nonrepeating 9 AM requests for the next seven dates, all with “Your daily Hint is ready.” and empty user information. Turning the switch off left zero.
* **iPad mini (A20 Pro)** verified refusal, the one-line explanation and Settings button, reopening without another offer, the off switch and Daily.

## Still unverified

* The PostgreSQL concurrency tests were updated but could not run here. No local PostgreSQL installation or Docker was available. The router tests use a fixture and cannot prove database locking under load.
* No physical device or live service was used. Actual locked-screen delivery, Focus behavior, travel with the app suspended, the system Settings round trip and cancellation before a real scheduled alert remain device checks. Today’s cancellation and time changes were exercised in automated app tests. Simulator screenshots are in English.

## Local commits

The checkout is `hint-return`. Base and pre-UI backup `backup/return-before-ui-1212` point to `a0994223d50f0ef08858cb056c4747ca726d8c2b`. The original bundled iOS copy was also preserved before UI work.

| Commit | Change |
| --- | --- |
| `38f9aae` | Local dates, server eligibility, history contract and app tests |
| `dcf9302` | Restore legacy opened pulls and test both routes and the date strip |
| `62922a8` | Native scheduling, first-open offer, Settings, translations and tests |
| `793ff6f` | Assert printed receipt dates at both March midnights |
| `297de6b` | Before and after iPhone screenshots and iPad refusal screenshots |

This handoff is the final documentation commit. No merge, push or deployment was performed.
