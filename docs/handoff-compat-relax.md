# Compatibility checks for earlier Daily notes

December 15, 2026 · `job/compat-relax-1215` from `a73b5485` · implementation `dabd2369`

## Why the tester screen appeared

The active profile, onboarding preferences, saved question, Tarot reading and a local fallback receipt were present before the upgrade. The receipt was not a synced Daily Tarot card. The WebKit backup held no saved invite, connected flag, refusal marker, revocation flag or WebKit session. IndexedDB contained no records. All 36 backup files matched the original checksums. Inspection used temporary database copies. No user content, identifiers, codes or credentials are attached.

On iOS the [credential plugin](../artifacts/hint/ios/App/App/HintDeviceCredentialPlugin.swift) reads the session from Keychain. A container backup cannot establish whether that credential existed or was valid. The [tester screen](../artifacts/hint/src/components/app/TesterInviteGate.tsx) can appear immediately when the connected flag is missing. It closes after a successful local restore. A persistent prompt means restore did not provide a usable session. Missing, expired and inaccessible credentials cannot be distinguished from the reported screen alone.

Restore never enrolls or checks migrations. An anonymous readiness request may warm the host. In the previous build, the separate migration check could block Connect after an invite was supplied. The change restores that submission path. It does not create a credential or bypass private beta access. A reader without a usable session still needs a valid tester code to connect.

## Request behavior

Compared the local older server snapshot `bf576c68` with `a73b5485`. The live deployment was not contacted. All paths below use the configured API prefix. Only earlier Daily notes need the migration check.

| Requests | What changes across versions |
| --- | --- |
| POST `device-sessions`, DELETE `device-session` | Both support invite enrollment and return the same session fields. The older server ignores the extra installation ID and applies its own rate limits. The newer revocation handler also verifies the current token. |
| GET and POST `device-session/recovery`, POST `device-recovery` | These three handlers are absent from the older snapshot. Authenticated status and save can return 404. An anonymous transfer falls through to 401 with `DEVICE_SESSION_REQUIRED`. Both indicate unavailability. The app keeps the original profile. A lost reply or an unrecognized 401 still leaves the transfer marked uncertain. No code is replayed. |
| POST `hint/chat`, `tarot/chat`, `tarot/reading`, `tarot/structured-reading`, `tarot/spread-recommendation` | Valid app requests use the same fields. New validation rejects blank questions and enforces limits before trimming. Older outage paths can return local substitutes while newer ones return retryable errors. |
| POST `speech`, `speech/transcription`, `transcribe` | Same text or audio inputs. Model selection, fallback and provider error handling changed on the server. |
| POST `astro/geo-details`, `astro/timezone`, `astro/natal`, `astro/transits`, `astro/synastry`, `astrology/birth-chart`, `astrology/recalculate-chart`, `ai/astro-interpretation`, `compatibility/invite/:token/complete` | Valid inputs remain compatible. The newer server handles provider outages centrally. |
| GET `visual/nasa/apod` | The newer server checks the date of the returned image. The older one can return another day's image. |
| POST and PATCH `daily-pull` without history, POST `daily-receipts/get-or-create`, PATCH `daily-receipts/open`, POST `daily-receipts/sync` | The app continues to send the requested date. The older server uses UTC for availability and treats the two Tarot receipt types separately. Near midnight it can refuse a phone-local date. The app never substitutes another date. |
| POST and PATCH `daily-pull/history`, including requests with `historyDate` | The old default route silently ignores the historical selector. The client requires an earlier valid calendar day, checks health each time and sends only to the history endpoint. There is no fallback to the default route. |

Enrollment and transfer retain the anonymous `readyz` wake-up. Authentication, identity checks, sharing permission, rate limits and local credential persistence still apply. Only the [history probe](../lib/api-client-react/src/compatibility.ts) gets a 75-second deadline for headers and JSON, within the existing request lifetime. It sends no token, body, cookies or query. Only a fresh HTTP 200 JSON reply with ready status and both migration counts at 10 permits the history operation. A timeout, startup page, invalid ledger or missing history handler leaves the editor locked with Retry and preserves the draft. A prior read never authorizes a later write.

## Verification

The [transport fixtures](../artifacts/hint/src/lib/apiCompatibility.test.ts) cover old and current servers for all 28 previously gated method and path combinations. Separate session and recovery tests exercise real Connect, local restore and transfer entry points. The [Daily editor tests](../artifacts/hint/src/modules/features/DailyPullView.startup.test.tsx) cover loss of health and loss of the history endpoint between editing and saving. The suite covers stalled headers and body, cancellation, a 60-second simulated wake-up, and unrelated traffic during that wait.

All 2,587 app tests in 218 files passed, including 170 focused tests. Shared TypeScript, app and API type checks, 55 app script tests, the mobile build, iOS sync and asset verification passed. The verified bundle has 776 files with SHA-256 `663c00316f044d9810847bbd69339a884f2db2da7249121c0223f5c71a8690f4`. There are no layout, Tarot interaction, receipt art, server or database changes.

The local API build, 407 in-process API tests, six verifier checks, eight artifact checks and 15 offline database checks passed. The relaxed API run skipped 65 PostgreSQL cases. Live sockets, the database drill, real provider responses and the physical phone were outside this run.

Xcode passed the isolated iPhone 18 Pro and iPad A16 Simulator tests on iOS and iPadOS 27.2. A disposable credential store and offline responders used the bundled interface. Both devices showed the tester form, sent one enrollment after Connect and loaded today's note before any migration probe. Selecting yesterday on the legacy fixture produced one 401 health refusal, a locked editor and no historical request. On the current fixture a 5.1-second health delay was followed by one history read and an editable previous note. The temporary test host is excluded from the candidate.
