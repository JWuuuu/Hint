# b6 failure report

Branch `job/b6-failure-report-1212` starts at `322dd3656e8d9542f0a446554bd24bece9c724f5` on `candidate/hint-iphone-2026-12-11`. Local only. The Scan App Features chat owns the merge.

## Implementation commits

| Commit | Change |
| --- | --- |
| `41054431c59c595aa21726c5b29f13223a760558` | iOS crash marker, typed error log, device-only clipboard and native tests |
| `ba636ebae9b7400b0c3c430de9097c7f4aa33094` | Screen and failure capture, Settings > Help, next-launch prompt, five languages and integration tests |

## What a tester can copy

Settings > Help > Copy report works independently of beta diagnostics. The next launch after a marked crash asks “Hint closed unexpectedly last time. Copy a report?” once. Dismissing it leaves the clipboard alone. Copying uses the iOS local-only pasteboard. Hint never uploads the report. The tester chooses where to paste it.

The plain-text JSON contains app version and build from the bundle, hardware model, iOS version, selected Hint language, UTC copy time, current screen and up to 20 error/screen pairs in chronological order. The interface supports English, Simplified Chinese, Spanish, Japanese and Korean. Diagnostic field names and identifiers stay the same across languages. The error list is device-wide and stored in the app cache, which iOS can clear.

Only fixed identifiers for startup, session, storage, room, request, script, promise and native failures enter the log. The shared API client passes only status or failure category to the iOS observer. No reading, question, recording, transcript, birth information, journal, name, invite or recovery code, token, link, account ID, stack or raw error message is copied. Unknown paths become `other`. A saved letter is simply `letter`.

The marker stores one screen byte on SIGABRT, SIGBUS, SIGFPE, SIGILL, SIGSEGV or SIGTRAP when the system default handler is available. Relaunch appends `NATIVE_CRASH` against that screen. Existing signal handlers are preserved. Ordinary exits and backgrounding leave no marker. OS kills, watchdog or memory terminations, a separate WebKit process exiting, a failure before handler installation, or an unavailable marker file may leave no prompt.

## Checks completed

| Check | Result |
| --- | --- |
| `artifacts/hint/scripts/check-failure-report.sh` | Passed. Swift checked exact fields, tampered cache, invalid metadata, language codes, retention across launches and one-time consumption. C exercised the installed handlers in child processes with signals blocked, checked reset and re-raise, clean exits and preservation of an existing handler. |
| Focused Vitest run in `artifacts/hint` with `--maxWorkers=1` | 200 passed in 17 files. Includes 11 new report tests plus first run, route loading, Settings and Help, device sessions, consent, API, recovery, Ask and existing beta diagnostics. One concurrent run timed out waiting for Connect while Today was still loading. The serial rerun passed with the original timeout. jsdom reported its usual missing canvas context. |
| `pnpm run typecheck` | Passed across the workspace. |
| `pnpm --filter @workspace/hint run mobile:build`, `pnpm exec cap copy ios`, `node scripts/check-native-assets.mjs`, `pnpm run check:ios:source` | Passed. All 761 bundled files matched. Vite warned about large chunks. |
| Native source checks | Project plist passed lint. Clang and Swift compiled and linked all app C and Swift sources directly with the pinned Capacitor and Cordova frameworks for arm64 iOS and arm64 iOS Simulator, SDK 27.2, minimum 16.4. |
| `git diff --check` | Passed. |

## Remaining verification

The unsigned Release target build via `xcodebuild` stopped during Swift package resolution with `sandbox-exec: sandbox_apply: Operation not permitted`. Direct compilation verified the app source and bridge. Full target packaging, signing and installation remain unverified. No Xcode window, Simulator, device UI or browser was opened.

On iPhone and iPad after integration, check the following.

1. Open Settings > Help offline. Verify the row, status feedback and prompt fit in both themes at large text sizes in all five languages. Check VoiceOver focus and dismissal.
2. Copy into a local note. Compare version, build, model, system, language, UTC time and screen against the device. Trigger errors in multiple rooms with fictional data and check the newest 20 pairs. Confirm another device cannot paste via Universal Clipboard.
3. In a disposable test build, verify a real native crash produces one prompt and a `NATIVE_CRASH` entry for the previous screen. Try both Copy report and Not now. Confirm a normal relaunch, background return and swipe-to-quit do not trigger the prompt.

During the merge, retain the plugin registration in `HintSpeechRecognitionPlugin.swift`, the C and Swift sources and bridging header in both project configurations, and the Help row in `Postscript.tsx` alongside the other Settings work.
