# Hint quality goal

Work through every section in order. Aim for at least 9/10 and keep 8/10 as the minimum per section. Report any exception individually. Scores here are prior estimates, not fresh approvals. The [original review](hint-readiness-2026-12-11.md) and [follow-up](under-five-review-2026-12-11.md) contain the reasons behind them.

## Resume here

The second pass addressed the targeted checks in rows 1, 5, 9 and 26. The 8/10 floor remains unverified. Resume with tester access in row 2. Check an invite retry with a profile switch during startup, then review host recovery and database readiness. In row 5 check a restart during partial history cleanup. The device-only retry belongs to the open Settings screen. Keep the existing review edits intact.

## How to continue

Read the latest checkpoint and current changes before editing. Keep the work local to this checkout, preserve other edits and run one section at a time. Reproduce a concrete issue, fix it, test success and failure through the real entry point, and record the result below. Update the next item before ending a run. Recheck affected sections if a later change breaks them. Never raise a score just because tests pass.

An 8 needs the principal journey and failure recovery verified in the intended setting. A 9 also needs repeatable evidence for edge cases and no material unresolved issue in that section. Use measured demand, retention and actual cost data for business outcomes. Simulated sales do not count. If an item depends on external evidence, record the blocker and move on to the next actionable section. Pause recurring work when all areas reach 9 or only outside evidence or decisions remain. If the checkout is unavailable, report it instead of editing a different copy.

## Review order

| Order | Area | Prior estimate /10 | Latest evidence or next step |
| ---: | --- | ---: | --- |
| 1 | Identity and device replacement | 7 | Local capacity, failed storage and interrupted transfer tests passed. Verify PostgreSQL and transfer between two phones. |
| 2 | Tester access | 6.5 | Local join, full invite, startup and retry checks pass. Verify on a phone and shared network after deployment. |
| 3 | Hosting and provider continuity | 5 | Timeout and cancellation cases fixed. Verify on a cold deployed host. |
| 4 | Database and recovery | 4 | Missing migration metadata now stops readiness. Expanded isolated restore check awaits PostgreSQL. |
| 5 | Consent, data and support | 5.5 | Withdrawals and device-only cleanup retries tested locally. Verify real support and deletion fulfillment. |
| 6 | Launch and onboarding | 7.5 | Keyboard submit, duplicate taps and storage failure covered. Verify animation and keyboard on iPhone. |
| 7 | Profile and photo | 6.0 | Local write and photo removal errors handled. Verify photo picker and relaunch on iPhone. |
| 8 | Today and return visits | 7.0 | Reveal confirmation now survives stale responses. Verify rollover on phone. |
| 9 | Daily cards, notes and periods | 5.0 | Daily and Collection respect history exclusion. Week, month and year rollover tested in Chicago and Taipei. Confirm on two devices. |
| 10 | Tarot setup, shuffle, cut and reveal | 8.0 | Seven-card interruption and resume covered locally. Check drag, cut and reveal on phone. |
| 11 | Tarot interpretation and recovery | 7.5 | Archive verification and storage fallback tested. Verify live interpretation and recovery on phone. |
| 12 | Classic fronts as artwork | 9.0 | Verified 78 approved local remakes against the manifest and proofs. Visual approval on phone pending. |
| 13 | Deck delivery and selection | 5.0 | Separate Classic preview built. Standard deck and saved reading behavior retained. Compare on phone. |
| 14 | Ask text and Tarot handoff | 8.0 | Tested storage failure, URL failure and replies racing a clear. Check live handoff. |
| 15 | Voice input and playback | 6.5 | Speech timeout, cancellation and long playback tested. Check microphone, output and interruption on phone. |
| 16 | Journal | 8.0 | Draft write, clear and retry identity covered. Check reconnect and server persistence. |
| 17 | History and reading detail | 7.0 | Local limits now apply per profile. Clear handles damaged rows and reports ignored writes. Verify cross-device deletion. |
| 18 | Receipts and sharing | 7.5 | Exports omit internal record IDs. Stalled receipt reads fail safely. Check native Photos and sharing. |
| 19 | Astrology and transits | 6.5 | Failed chart refresh retains the cached view without reporting new results. Invalid transit rows rejected. Verify live data and rollover. |
| 20 | Compatibility and invitations | 6.5 | Expired or malformed invite links blocked. Stale copy, share and malformed comparison cases covered. Verify with two devices. |
| 21 | Animal Tarot | 6.0 | Offline receipt and collection writes confirmed before reporting a durable save. Check offline relaunch on phone. |
| 22 | Rooms and discovery | 6.0 | Dreams preview gate tested. Search handles spaces and Spanish accents. Verify navigation with text enlargement. |
| 23 | Visual identity and mascot | 8.0 | Reduced motion, hidden-page taps and interrupted holds tested. Check stars, mascot overlap and heat on device. |
| 24 | Accessibility and languages | 6.0 | Language provider recovers from blocked storage and preserves saved preferences. VoiceOver and large text unverified. |
| 25 | Crash and failure monitoring | 4 | Opt-in counts avoid duplicate handlers. Withdrawal and stale previews tested. No native crash or incident delivery evidence. |
| 26 | Performance and package size | 5.0 | Standard mobile build omits 3.6 MiB of unused assets. Main bundle reduced to 988 kB. Measure startup, memory and animation on phone. |
| 27 | Code integration | 6.5 | Fresh source reconstruction reproduced 759/759 mobile files. Uncommitted changes still block reviewed iPhone builds. |
| 28 | Automated tests | 8.0 | 2,161 app tests and 30 script tests passed. Prior API run passed 286 checks. Run 62 skipped database checks and standard socket tests. |
| 29 | Browser and native journey | 4 | 1,222 browser cases discovered across 42 files. Local socket binding and browser startup blocked execution. |
| 30 | Signed iPhone evidence | 2 | Static iOS and mobile config checks passed. No installation, device, signed archive or upgrade evidence. |
| 31 | Reason to return | 5.0 | Daily activity and return calculations tested with fixtures. Real repeat usage and reader feedback still needed. |
| 32 | Paid offer and pricing | 7 | Night Garden is test-only. Six backgrounds stay free. Measure comprehension and interest with testers. |
| 33 | Purchase and unlock | 4 | Contradictory simulated responses rejected. Verify the test purchase sheet and entitlements in Xcode. |
| 34 | Purchase restoration and lifecycle | 4 | Empty restore no longer enables repeat purchase during approval. Verify offline relaunch, revocations and replacement on phone. |
| 35 | Acquisition and referral | 4 | Stale subview cleared on a receipt link. Invitation format aligned with the router. Verify live download and recipient flow. |
| 36 | Conversion analytics | 4 | Report inputs validated. Earlier readings excluded from receipt counts. Check against pilot activity. |
| 37 | Retention and willingness to pay | 2 | Unobserved days excluded from day 1 and day 7 return counts. Obtain real opt-in cohorts and demand evidence. |
| 38 | Cost and contribution per payer | 3 | Verified cost inputs and symmetric rounding for gains and losses. Actual receipts and costs needed. |
| 39 | Repeatable profitable growth | 0 | No verified paid cohorts. Compare net contribution across acquisition periods with real data. |
| 40 | Store and distribution | 3.5 | Bundled download and Apple association checks passed. Validate hosting, signed build and review journey before distribution. |

## Checkpoints

December 11, 2026. Account permissions, tester invites and connection hints now follow each local profile. Enrollment reads back the credential before confirming. Recovery activation and transfer retries have separate handling. The last run passed 2,041 frontend tests and 282 backend checks, including 104 with an in-memory HTTP adapter. The 60 database tests were skipped. Recovery is hidden by default in the mobile build. See [recovery testing](recovery-and-night-garden.md).


December 11, 2026, 9:13 PM Chicago. Recovery now locks the same invitation as enrollment and excludes the original phone when counting active devices. When another phone has filled an expired slot, the API returns 409 and keeps the code unchanged. The app explains how to retry in five languages. Verified 29 focused app tests and 14 backend checks with simulated database responses and in-memory HTTP. Both TypeScript checks, the server build and the recovery-enabled mobile web build passed. Six PostgreSQL tests were skipped, including the new race and retry cases. Account score remains 7 pending those checks and two-phone evidence. No release or live account changes.

December 11, 2026, 9:15 PM Chicago. The first manual run resumed tester access. Two regression tests reproduced early retries and missing timing instructions. The API now exposes Retry-After to the mobile client. Hint keeps the code, shows a localized retry time, allows exploring and waits for an intentional retry. The wait applies during the current app session when the server supplies a valid duration. With no duration Hint retains the generic message. Across rows 1 and 2, 96 app tests and 23 backend tests passed, including an in-memory HTTP check using the mobile origin. Both type checks, both builds and git diff --check passed. Live shared-network testing remains outstanding. Score unchanged.

December 11, 2026. Rows 3 through 9. The network tests cover an unresponsive transport, stalled JSON, cancelled startup and a shared wake-up for returning readers. Six failing cases now pass without retrying a mutation. A build with no migrations no longer reports ready. The isolated restore script checks a profile, reading, opened card, history exclusion, invite, journal, unique recovery code and rollback. Shell syntax and refusal outside a fixture passed. PostgreSQL is unavailable. Consent no longer uses a temporary grant over a subsequent withdrawal. Onboarding checks the saved completion flag and pending profile revision, supports keyboard submission and prevents double submission. Profile photo removal has a retry message in five languages. The app passed 2,060 tests through row 7. Today, Daily and Collection now reject invalid receipts and prevent cleared history from returning. Focused daily suites passed 117 checks plus a separate card retry test. The mobile web build passed. Headless WebKit and Chrome stopped at launch before visual verification. Scores remain provisional.

December 11, 2026, 9:48 PM Chicago. Rows 10 through 18. Tested interrupted Tarot reveals, exact card and orientation matching, and recovery when a saved reading cannot be verified. The 78 approved Classic remakes differ from the current Classic faces. A separate local preview uses the approved files. To rebuild it from the repository root run `cd artifacts/hint && node scripts/build-classic-preview.mjs ~/Projects/Hint/artifacts/hint/tmp/classic-remake`. Do not replace the standard artwork before the phone comparison.

Ask keeps received answers if URL updates fail. Ask and Journal check for a clear before acting on a stale screen. Audio stalls release the player without replay, and active long readings continue. History rotation for Daily, Tarot and questions preserves other profiles. Draft and history changes check storage confirmation. Receipts use generic filenames and cancel stalled image reads before native sharing or saving. Passed 2,104 app tests and 286 backend checks. Backend route tests used an in-process HTTP adapter. 62 database tests were skipped. TypeScript, mobile web build and whitespace checks passed. This verifies local behavior only.

December 11, 2026, 10:02 PM Chicago. Rows 19 through 40 and final local regression pass. Astrology rejects invalid transit and comparison rows and distinguishes a retained chart from a new calculation. Compatibility checks invitation validity on creation, resume, copy and share. Animal Tarot and Collection handle unreadable or ignored writes. Rooms handles Spanish accents and repeated spaces. Mascot interactions respect motion and visibility. Language startup no longer requires readable storage. Diagnostics are opt-in, count each error once and block copying stale reports.

The standard mobile output omits the unused Personalities sprite and the closed room's icons. The room-enabled build retains its icons. All 453 original Tarot image files were byte-identical in both configurations. The Classic preview alone includes the extra 78 approved remakes. The main JavaScript chunk remains over 1 MB before compression. Reconstructed 6,161 source files using the base commit, working changes and 308 new files, then reproduced 759/759 mobile files byte for byte using the same installed dependencies and mobile configuration. The repository still has uncommitted work from multiple passes. No staging, commit, publication, phone installation or real transaction.

The simulated store rejects inconsistent responses and retains a pending order across an empty restore. Receipt links return to Today from a stale subview. Beta summaries exclude missing observation windows, deduplicate samples and restrict receipt-linked readings to the visit day or later. Same-day order is unknown. Ledger tests cover half-cent losses. No new commercial scores are supported by this synthetic evidence.

Final verification passed 2,136 app checks across 198 files, 30 script checks, both TypeScript checks, the API and mobile web builds, launch source check, static iOS preflight, bundled receipt links and whitespace checks. 286 backend checks passed using in-process HTTP for route fixtures. 62 database checks were skipped. The normal server provenance run could not bind a port. All 8 checks passed in a separate run with in-memory HTTP and child-process messaging. The browser test list contains 1,222 cases. No browser or phone pass is claimed. The 40 prior estimates include 34 below 8. Keep those estimates separate from demonstrated completion.

December 12, 2026, 6:58 AM Chicago. Second pass. Transfers check credential storage and profile coordination before sending codes. A profile-specific flag survives interruption without storing either code. Simulated lost replies, ignored writes, failed saves and a manual retry after restart passed. Recovery remains off in the standard mobile build.

After a confirmed server deletion, Settings can retry local cleanup while skipping completed stores and preserving newly saved letters. IndexedDB tests used a simulated cursor and transaction. Daily keeps browsed periods selected across rollover. All 40 focused Daily checks passed in both Chicago and Taipei time zones.

The main mobile JavaScript file fell from 1,123,382 to 988,349 bytes after deferring five public help pages and importing the pointer provider directly. The bundle warning remains. Both mobile web builds, app type check, static iOS preflight and 30 script tests passed on December 11.

The interrupted run reported five timeouts and one unexpected compatibility navigation. After reconnecting, all 2,161 app tests across 199 files passed together in 27.74 seconds with normal timeouts. The 23 compatibility recovery tests then passed three more times. The earlier navigation failure was not reproduced. PostgreSQL, real WebKit rendering and signed phone behavior remain unverified. No native sync, installation, push or deployment.
