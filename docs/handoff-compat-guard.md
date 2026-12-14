# Daily note protection and API compatibility

**Ready for Scan App Features to merge.** Branch `job/compat-guard-1214` starts at `49b36378`. Merge the app and API changes in `4fe831ff` together. **Data integrity score 4/10 before, 8/10 after** based on local evidence. The deployment and its exact revision remain unverified.

The older handler dropped `historyDate`. A PATCH from yesterday’s editor could therefore overwrite today’s note before the app noticed the wrong response date. The editor now stays locked until a verified read returns the selected date. A failed check explains why in English, Chinese, Spanish, Japanese or Korean and offers Retry. An existing draft remains readable, and a failed save leaves it on the phone. The transport repeats the check for every queued edit.

## Merge and release order

1. Keep the [client guard](../lib/api-client-react/src/compatibility.ts), [history route](../artifacts/api-server/src/routes/history.ts) and [Daily editor](../artifacts/hint/src/modules/features/DailyPullView.tsx) together. The app sends earlier dates only to `/api/daily-pull/history`. No fallback to the legacy route is safe. A rollback between health and PATCH consequently fails without writing either note.
2. Jack should confirm the actual deployed revision before release. Compare it with the baseline below and review any extra changes. The new API needs migration 10 **and** the history alias before distributing this app. A server built from the unmodified candidate can return 10/10 and still lack that alias. In that case history stays locked.
3. Verify the version and both counts on the new API, then use a disposable tester profile with different notes for today and yesterday. Edit and clear yesterday, reload both days and check that today is unchanged. Repeat across local midnight and after a connection loss. Verify invite enrollment and recovery against the same build. No account, production API, deployment or physical phone was used here.

Every gated call makes a fresh anonymous, no-store GET to the configured API prefix plus `/health`. Acceptance requires JSON, HTTP 200, `status=ready` and numeric `migrationCount=expectedMigrationCount=10`. The ledger check on the server also validates migration digests. A redirect, missing route, HTML page, invalid JSON, nulls, 9/9, 9/10, 11/11 or four-second timeout stops the operation. No credential, query, invite, note or request body goes to health. The client rechecks identity and sharing permission after waiting. A guarded request adds a round trip. A future schema bump requires a client compatibility review.

## Request inventory

The local `origin/main` snapshot `bf576c68` has the same API source as `134bda93` and reproduces the dropped field in the scan. It is a proxy for the deployment. I compared its handlers, service implementations, OpenAPI and app callers with `49b36378`. The table covers changed requests and provider operations whose failure behavior changed. Paths below follow `/api/`. All rows use the same gate except the anonymous health probe itself.

| Request | Change and safeguard |
| --- | --- |
| GET `health` | New readiness report includes the build version, applied count and expected count. `readyz` alone cannot confirm compatibility. |
| POST and PATCH `daily-pull` | `date` changed from server UTC to the phone’s local day within one day of UTC. `historyDate` selects an earlier saved reading or a note-only result for a sealed card. The client guards today too because the server may consider the phone’s day expired or in the future. Today still accepts a local draft while offline. |
| POST and PATCH `daily-pull/history` | Added in this job. Requires both dates and a strictly earlier history date. Historic writes can edit or clear a note without opening, assigning or recreating a card. |
| POST `daily-receipts/get-or-create`, PATCH `daily-receipts/open`, POST `daily-receipts/sync` | For `daily-card` and `daily-tarot`, `dailyKey` now uses the local day. The aliases share an assignment and favor an existing opening. Receipt-only lookup does not create the note projection. Other receipt features retain their old contract. |
| POST `device-sessions` | An installation identifier joins the invite data for per-installation rate limits. Incompatible hosts never receive an enrollment attempt. |
| GET and POST `device-session/recovery` | New protection status and recovery-code storage for the authenticated token. |
| POST `device-recovery` | New transfer with `recoveryCode`, `replacementCode` and `installationId`. Checks run before marking a transfer underway or spending a code. |
| DELETE `device-session` | Revocation now checks the current token as well as the session ID. Included in the route guard for callers that use this operation. |
| POST `hint/chat`, `tarot/chat`, `tarot/reading`, `tarot/structured-reading`, `tarot/spread-recommendation` | Questions including `originalQuestion` and follow-ups are bounded before trimming at 1,000 and 2,000 characters respectively. Blank questions are rejected. Provider failure can return a retryable error instead of a successful substitute answer. |
| POST `astro/geo-details`, `astro/timezone`, `astro/natal`, `astro/transits`, `astro/synastry`, `astrology/birth-chart`, `astrology/recalculate-chart`, `ai/astro-interpretation`, `compatibility/invite/:token/complete` | Same input fields. Provider outages now propagate through the shared availability policy, changing when a result can be treated as complete. The invite token never appears in a probe. |
| GET `visual/nasa/apod?date=…` | A dated lookup must match its requested date. A previous failure could return another day’s image. |
| POST `speech`, `speech/transcription`, `transcribe` | Same text and audio inputs. Synthesis and both transcription paths now use the updated model fallback and provider availability handling. |

Unchanged requests remain independent of this gate. These include GET `healthz`, `readyz`, `reading-days`, `device-session`, `readings`, `stats` and provider status checks, profile and journal operations, invitation creation, lookup and withdrawal, and DELETE `history`. The history deletion query already supported `throughDay` and `reading-days` already filtered opened pulls. The newer app validates its returned dates more carefully. Provider-backed calls and tester enrollment listed above will be unavailable on a legacy deployment until the API is updated.

## Evidence

An isolated Simulator host loaded the mobile bundles with a synthetic credential and an offline legacy responder. It returned 404 for health, ignored `historyDate` on the legacy route and recorded request paths and whether the note was editable. The host selected yesterday in the real date strip. On both models and themes the old build made the wrong-day request and showed an editable field. The updated build sent no Daily pull to that server and showed the full protective message and Retry. Xcode reported zero test failures for both runs. I reviewed all four pairs. The SE scroll offset differs because the host centers the old text area or the shorter warning. The center layout is unchanged.

| Simulator | Before | After |
| --- | --- | --- |
| iPhone SE light | [Before](compat-guard/iphone-se-before-light.png) | [After](compat-guard/iphone-se-after-light.png) |
| iPhone SE dark | [Before](compat-guard/iphone-se-before-dark.png) | [After](compat-guard/iphone-se-after-dark.png) |
| iPhone 18 Pro Max light | [Before](compat-guard/iphone-18-pro-max-before-light.png) | [After](compat-guard/iphone-18-pro-max-after-light.png) |
| iPhone 18 Pro Max dark | [Before](compat-guard/iphone-18-pro-max-before-dark.png) | [After](compat-guard/iphone-18-pro-max-after-dark.png) |

The [request tests](../artifacts/hint/src/lib/apiCompatibility.test.ts) exercise both transports, full URLs with a deployment prefix, bad counters, missing or stalled responses, cancellation, consent changes and rollback. The [Daily view test](../artifacts/hint/src/modules/features/DailyPullView.startup.test.tsx) confirms lock, Retry, draft retention and a successful later edit. The [server fixture](../artifacts/api-server/src/routes/sealedDailyNote.test.ts) exercises real routing and transaction logic over an isolated in-memory store.

TypeScript passed for the shared client, app and API. The mobile production bundle built successfully. All 2,545 app tests across 220 files passed, including the 117 focused tests. The 289 in-process API checks across 27 files passed. The wider API run could not bind a local TCP socket. The OS returned `listen EPERM` on 127.0.0.1, which blocked ten listener-dependent suites and six executable provenance checks plus their parent test. PostgreSQL was excluded. Run those remaining API checks on a machine that allows loopback before release.
