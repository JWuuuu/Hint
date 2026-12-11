# Hint iPhone recheck · December 11, 2026

Use the local branch `candidate/hint-iphone-2026-12-11` in `hint-recovery`. Application revision `1cc1643` includes the [six original fixes](iphone-six-fixes-2026-12-11.md). All 14 checkout tips reviewed earlier are in its history. The 37 original tracked edits match the candidate. Separate artwork and the unused sharing prototype remain outside the build.

## What changed

| Revision | Change | Evidence |
| --- | --- | --- |
| `5958809` | Added a lost-response retry at UTC midnight and coverage for another reader with a note on the same date. | Simulated retry passed. The two-reader integration case needs PostgreSQL. |
| `e5c46e8` | Prevented app-open events from carrying private links, reading IDs, query strings or fragments. | Tests exercised a normal launch and five private routes with a simulated collector and development logging. There is no evidence of a live data leak. |
| `1cc1643` | Matched room swatches, preview, ritual, chat and History backgrounds. Moved decorative stars toward the edges. Changed white reveal labels to use the theme panel. | All six palettes passed text color checks at the gradient stops. Archived readings without a design use Star Field. Device appearance still needs review. |

The app passed 1,889 tests across 186 files. The server passed 178 tests across 15 files that can run without listening on a port. The 21 release script checks, app and server type checks, mobile web build, static iOS checks and candidate source check passed. All 570 web assets matched the iOS copy. Large bundles still trigger a build warning. Automated tests lack full canvas rendering. The local environment could not launch WebKit, serve the HTTP tests or supply PostgreSQL.

## Remaining goals in priority order

| Goal | Completion evidence |
| --- | --- |
| 1. Protect saved work | Run the 14 Daily integration cases against an isolated PostgreSQL database, then the remaining integration, HTTP and provenance suites. Confirm a sealed note can be edited across midnight and cleared without revealing the card or affecting another reader. Confirm the intended server revision and schema before any mobile release. A successful health response alone does not verify the fix. |
| 2. Review Classic on mobile | The separate remake contains 78 distinct approved JPEGs matching their proofs and app filenames. Review the Seven of Cups wing at the right edge and documented costume changes. Keep the masters and existing decks intact. The full set adds about 42 MiB if it replaces the existing Classic files. Check downscaled copies, cropping, first flip and seven- and nine-card exports. Decide whether old readings should retain their original artwork before reusing the existing deck ID. |
| 3. Validate the signed app | Follow the [device checklist](iphone-candidate.md) for a fresh install and upgrade. Include invite recovery, offline restart, Today and Daily agreement, microphone interruption, keyboard and share-sheet behavior. Check Star Field, Soft Dawn and Deep Sea in both appearances and at larger text sizes. Record OS, device, build and results. |
| 4. Verify a working business model | Confirm opt-in measurement of reading completion and return visits on the active routes. Verify purchase, restore, cancellation, refund and retained access to prior notes before presenting paid access. No active purchase flow, live collector or retention data was established in this review. |

The [original 40-area review](hint-readiness-2026-12-11.md) predates the six repairs. Its 4.7/10 is historical. No new commercial score is supported by local test counts alone.
