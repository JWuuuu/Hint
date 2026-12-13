# Daily letters and reminders

December 12, 2026 · `job/return-1212` · Based on candidate `293f31f` · Awaiting Jack’s approval

The Chicago screenshot now shows the next letter at **12:00 AM on December 13**. The same opened card previously showed **6:00 PM on December 12**. Today keeps the same layout.

| iPhone Air | Before | After |
| --- | --- | --- |
| Today | [Sealed letter](return-simulator/before-today.jpg) | [Sealed letter](return-simulator/after-today.jpg) |
| Opened letter | [6 PM reset](return-simulator/before-opened.jpg) | [Local midnight](return-simulator/after-opened.jpg) |
| Profile → Settings | [Original controls](return-simulator/before-settings.jpg) | [Enabled at 9 AM](return-simulator/after-settings.jpg) · [Off](return-simulator/after-disabled.jpg) |

| First opening on iPhone | After refusing on iPad mini |
| --- | --- |
| ![Small reminder sheet after the first opened letter](return-simulator/after-offer.jpg) | ![Notification refusal with a shortcut to Settings](return-simulator/ipad-refused.jpg) |

[System permission prompt](return-simulator/after-permission.jpg) · [Daily date strip](return-simulator/after-daily.jpg) · [iPad Settings after refusal](return-simulator/ipad-settings.jpg) · [iPad Daily](return-simulator/ipad-daily.jpg) · [Later reminder time](return-simulator/after-later-time.jpg) · [After relaunch](return-simulator/after-restored.jpg)

## What changed

The phone sends a local calendar date for the letter, check-in, Daily strip and receipt. Active dates must be within one calendar day of server UTC in either direction. Omitted dates still default to UTC for older builds. The two Daily receipt names share the authenticated tester’s assignment under one transaction lock. A retry or a return to an opened date keeps the same card and opening time. Older flipped pulls with no receipt keep their card and use their stored creation time, the only timestamp available.

Earlier saved notes and readings use a separate `historyDate`. History cannot issue or reveal a card. **Release the matching API before distributing this app build.** An older server could ignore that field and apply a historical edit to the active date. No database migration is required by this branch.

The first fresh reveal offers a reminder when the reader closes the letter. The offer is saved once per local tester profile. Launch and restored readings never prompt. Only **Remind me** can request permission. The time defaults to 9 AM and can be changed in Profile → Settings. English, Chinese, Spanish, Japanese and Korean cover the sheet, Settings and lock screen.

iOS gets up to seven individual local notifications. Opening a letter cancels that date. The app replenishes the queue on launch, return to the foreground, local day changes and receipt updates. The queue stops after the scheduled dates if the app stays closed. Lock-screen text is fixed by language. The native bridge accepts dates and language only.

## Verification

| Check | Result |
| --- | --- |
| Focused app tests in Chicago | 335 passed across 29 files. The 252 Daily and reminder checks and 83 related app, language, receipt and sharing checks used separate files. |
| Calendar and reminder subset | 106 passed in each of America/Chicago, Asia/Taipei and Pacific/Kiritimati (UTC+14). These overlap the app total. |
| API calendar, generated schemas and real Daily routers with a database fixture | 35 passed across 3 files |
| Type checks | `pnpm run typecheck:libs`, `pnpm run typecheck:api` and `pnpm run typecheck:web` passed. The last command checks bundled app TypeScript. |
| iOS build | The configured mobile build and Capacitor copy matched on all 767 files. The iOS source check and all 46 script tests passed. Xcode built and ran isolated Simulator copies. |

The date tests cover 11:58 PM and 12:02 AM on both sides of March 14, 2027, a return to the opened 14th, check-in credit, the strip, the printed date and scores. A chosen 2:30 AM becomes 3:30 AM on Chicago’s spring-forward day only. Tests also cover duplicate open requests, late sealed responses, invalid dates, historical note edits, denial, rescheduling, cancellation and all five languages.

## Xcode Debug recheck

At 11:44:54 AM Chicago time, Xcode stopped before running `ReturnChecks` on iPhone Air. The five “Missing package product” errors were for `CapacitorApp`, `CapacitorFilesystem`, `CapacitorHaptics`, `CapacitorKeyboard` and `CapacitorShare`. The temporary `HintReturn` test project pointed at the same local Swift packages as another open verification project. Giving each project its own copy resolved all five errors. All 27 package inputs checked against the installed plugins matched byte for byte.

I rebuilt `fc1fe22` in Xcode 27.2 on December 12. The tracked `App` scheme used its normal package paths and lockfile. Both Debug builds compiled `HintDailyReminderPlugin.swift` and contained all 767 matching mobile assets. No app source or dependency changes were needed.

| Simulator on 27.2 | App Debug | HintReturn / ReturnChecks after Clean Build Folder |
| --- | --- | --- |
| iPhone Air | 12:11 PM, 0 errors | 12:14 PM, passed. Allowed notifications, verified seven pending requests, then disabled them and verified zero. |
| iPad mini (A20 Pro) | 12:13 PM, 0 errors | 12:17 PM, passed. Declined notifications, reached the Notifications pane in Settings and returned to Hint with reminders off. |

Each App build had four warnings. Two came from Capacitor (an optional string conversion and an unused value), one from `#pragma once` in `HintCrashMarker.h` and one from skipping App Intents metadata extraction. The two `ReturnChecks` reports also logged “Debug session ended with code 9: killed”. Both reached teardown and recorded `testLetter` as passed with zero test issues. All 416 focused tests and the three type checks above passed again.

## Simulator results

The comparison uses the same offline tester responses and the same iPhone Air on iOS 27.2. The before build came from candidate `293f31f`. The after build includes the rebased Daily work. The two copies use separate app identifiers. Only the verification copies contain the offline fixture, test target and notification queue checks. The recheck used a fresh app identifier on both Simulators to exercise the first permission prompt again.

* **iPhone Air** showed no prompt on launch or before consent. Closing the first opened letter showed the sheet. Tapping **Remind me** opened the system prompt. After consent, iOS held seven nonrepeating 9 AM requests for the next seven dates, each with “Your daily Hint is ready.” and empty user information. Reopening the letter did not repeat the offer. Switching off left zero requests.
* **Same-day cancellation** used an already authorized Simulator with a test profile set to 11:45 PM. Before opening, the seven pending dates included today. After opening, the queue covered tomorrow and the following six dates. Turning reminders off emptied the queue. A cold launch restored The Star, the midnight label and an empty queue without another offer.
* **iPad mini (A20 Pro)** showed the refusal message and **Open Settings**. Returning to Hint left reminders off. Reopening the letter did not prompt again. A later launch restored the same opened letter, check-in and midnight label.
* **Restoring permission** in iPad Settings left the in-app switch off until the tester chose **Remind me** again. [Hint then showed 9 AM](return-simulator/ipad-enabled.jpg). I turned both switches back off and verified that the refusal message returned. The first automated tap missed the system switch. The retry checked its value after every change.

## Remaining checks

* **Settings destination** was inconsistent on iPadOS 27.2 Simulator. The notification shortcut and a separate trial of the app settings shortcut both landed on General. I reached the control through **Settings → Apps → Hint Return → Notifications**. A later run showed the notification pane immediately, but Settings had last been left there. The app keeps Apple's notification-specific shortcut. Confirm where it lands from a fresh start on a physical device.
* **PostgreSQL** concurrency tests remain unrun. No local PostgreSQL or Docker was available. The 35 API tests exercise the routes and service with a fixture and cannot establish database locking under concurrent requests.
* **Device delivery** still needs an actual lock-screen alert, Focus and travel while suspended. The queue checks read pending requests. No physical device or live service was used. The Simulator screenshots are in English.

## Branch record

The checkout is `hint-return` on `job/return-1212`. The pre-UI backup `backup/return-before-ui-1212` preserves the original base, `a099422`. The refresh backup `backup/return-before-refresh-1212` preserves the previous job tip, `f8e6cc2`. The six local commits were replayed on `293f31fdcbe172d441f6082248ef976d49781bdc`. The app retains the candidate’s language loader, screenshot plugin and failure reporting. No merge, push or deployment was performed.

| Commit | Change |
| --- | --- |
| `888691d` | Local dates, server eligibility, history contract and app tests |
| `c87ee9a` | Restore legacy opened pulls and test both routes and the date strip |
| `52e0c67` | Native scheduling, first-open offer, Settings, translations and tests |
| `600dc81` | Check printed receipt dates at both March midnights |
| `671193f`, `b75f7b3` | Earlier Simulator captures and handoff |
| `d3d1431` | Review the reminder permission request and test that broader or repeated requests still fail preflight |
| `54b40cc` | Fresh baseline, reminder, Daily, cancellation and relaunch screenshots |
| `fc1fe22` | Handoff for the rebased branch and iPad permission recovery. This is the app revision used for the Debug recheck. |
