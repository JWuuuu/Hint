# Hint integration log · December 12, 2026

Integration checkout is `hint-recovery` on `candidate/hint-iphone-2026-12-11`. Times are Chicago time. Only the integrator updates this branch. No changes to main, deployment or website checks.

## Starting checkpoint at 08:40

The starting commit is `a0994223d50f0ef08858cb056c4747ca726d8c2b`. The checkout had no origin. The original Hint checkout and its shared history through `bf576c6` identified `https://github.com/JWuuuu/Hint.git` as origin. A plain push of the candidate failed at DNS resolution. The environment rejected the network permission request. GitHub branch search did not show this candidate. No remote backup is confirmed.

The local file `Hint-candidate-a099422.bundle` beside this checkout passed `git bundle verify` with complete history. Its only ref is the candidate at the starting commit. SHA-256 is `d1b81ba7eeec828649cefca66ec9fe46631c9abfe865c878c5a9ac194c1c7f7f`. Later integration commits are outside this snapshot.

## Earlier working copies

| Checkout | Evidence in candidate history | Remaining local material |
| --- | --- | --- |
| hint-daily-access | All seven modified files and new deviceConnectionCopy.ts match the blobs at 3ba840c. Two still match exactly. Six evolved afterward. The invite recovery and sealed Daily regression cases remain present. | Eight uncommitted paths left intact. Applying the old versions again would undo later edits. |
| hint-product-experience-1212 | Independently applying its three exports to their original bases reproduced the exact trees of bd3d748, bbcd739 and 92ddf4d. All are ancestors through 18d6d5a. | Three patch exports and Product-Experience-Handoff.md remain in that checkout. The note itself is outside the candidate. |
| hint-commercial-1212 | Applying the export to b60d7ab reproduced the exact tree of 7669b46, included through 2af052e. | One patch export remains in that checkout. |

## Baseline checks at 08:45

| Check | Result |
| --- | --- |
| App | 2,202 passed in 200 files. All 39 script tests passed. App and API type checks passed. |
| Backend | 289 API tests passed using in-process HTTP. All 8 offline migration checks passed. 62 PostgreSQL cases skipped because the isolated database was unavailable. |
| Build identity | The normal command reported 1 pass and 7 failures including the parent suite. Local listener creation returned EPERM. A separate in-process HTTP and IPC run passed all 8 checks. This does not verify the socket path. |
| iOS | 92f5092 added the standard App scheme and the existing development team and associated domain for Debug. Release signing was left alone. Static checks passed. All 767 assets matched, digest `a35ddd56b51cb9998f3d5e6cbda55d26dd0ea68ca75a72f85d6d03172d58007a`. All Swift sources compiled to arm64 objects in Debug and Release for both SDKs. Xcode package resolution failed at sandbox_apply. Signing, installation and on-device execution remain unverified. |

## Handoffs

Review the exact committed job diff and its handoff. Check dependencies and cross-branch changes before testing a proposed merge. Never use a passing result from a different revision. Hold every `job/analytics-*` branch and `job/return-1212` until the owner explicitly approves it, including changes brought in through another branch. Other jobs are models, db, size, share and phone.

Record each review, any approval, the tested commits, blockers, merge commit, app and backend results, and iOS sync below. A skipped suite or alternate test transport must be identified separately from an all-tests pass.

At 08:45 all seven worktrees were present. No job handoff had arrived and no job had been merged.

### 08:59 · First handoff reviews

The following are separate proposed merges against `4a91b3a`. Each ran in an isolated directory using the combined Git tree. None changed the running candidate or the other checkouts.

| Branch tip | Reviewed tree | App | API | Offline DB | Decision |
| --- | --- | --- | --- | --- | --- |
| models `8b9f6af` | `730ca93e` | 2,202 passed | 303 passed | 8 passed | Held for incomplete checks |
| db `3a8b355` | `6f1bf791` | 2,202 passed | 302 passed | 15 passed | Held for PostgreSQL and restore verification |

Both passed type checks, 39 app script tests, the static iOS checks and a mobile build with 767 matching assets. The models build used the candidate's ignored mobile environment file after a clean scratch checkout lacked it. The API used in-memory HTTP. For each tree 62 PostgreSQL tests were skipped. The normal build identity suite reported 1 pass and 7 failures under the same listener EPERM as the baseline. All 8 passed using the separate in-process transport. These are incomplete test runs under the all-tests requirement.

* Models changed reading, speech and transcription defaults, including an FFmpeg MP3 conversion. All six offline request pairs matched after excluding the model and reasoning settings. Live model quality, cost, WebSocket connectivity and the host encoder remain unverified. No paid requests were sent.
* DB adds a disposable PostgreSQL runner and changes proxy trust. The scripts passed shell syntax checks. The one-hop setting requires confirmation on every ingress before use. Neither the PostgreSQL rehearsal nor the restore ran. No database was modified.
* Analytics offers mutually exclusive alternatives. Collector `f760d5b` sends opt-in snapshots to API logs. Confirm log access, retention and deletion before enabling. Ask `05b38b9` relies on manual follow-up and removes two tracked analytics files. Both diffs were reviewed only. Neither option has approval, and no files were removed.

### 09:07 · Size review and native build check

The proposed merge of `job/size-1212` at `cc78b8d` with `cec69cd` produced tree `e728b35e`. All 2,205 app tests, 39 script tests, 289 in-process API tests, 8 offline migration tests and both type checks passed. The 62 PostgreSQL tests did not run. The normal build identity suite still reported 1 pass and 7 failures under EPERM. All eight passed using in-process HTTP and IPC. Hold the merge.

The size change generates mobile-only assets and preserves saved card-back identifiers. The original source assets are intact. All 629 output image hashes matched the job inventory. The 763 bundled assets matched the mobile output, digest `79b28281bec7ad4fd26409884ae64c2dc005539b3a863db095206b186b45fadf`.

Independent unsigned Xcode builds used the App scheme in temporary copies, with cached Capacitor and Cordova frameworks and locally compiled plugins in place of SwiftPM resolution. The tracked project retains normal SwiftPM wiring. The arm64 builds include device families 1 and 2.

| App target | Bytes in uncompressed app | Interface files verified |
| --- | ---: | ---: |
| Current Debug build before package pinning | 271,003,628 | 767 |
| Current Release build before package pinning | 270,662,208 | 767 |
| Size proposal in Release | 125,385,765 | 763 |

These results measure unsigned build output. The size proposal is outside the candidate. Device storage and download size are unmeasured.

### 10:10 · Integration checkpoint

* `2f072c3` pins Capacitor 8.5.3 and IONFilesystemLib 1.1.4 from the previous install project. Both revisions matched the locally compiled packages. Mobile configuration, static iOS checks and all 767 assets passed again. Standard Xcode package resolution still stopped at sandbox_apply. The phone was not signed, installed or run.
* Four handoffs arrived. Models, db and size have no pairwise merge conflicts in Git tree checks. No job has met the all-tests requirement. No job was merged. Both analytics options and return require separate owner approval.
* Share, phone and return were still at `a099422` without handoff files. Recheck their job tips, review any new commits and test against the current candidate before merging.
* The remote candidate still did not appear in GitHub branch search. Do not assume that a local snapshot exists on origin. No changes to main or live systems.

## Private iPhone demo integration

Integrate committed job handoffs only. Review each diff against the current candidate, including any commits inherited from held jobs. Run the app and backend tests after each merge, sync iOS and record the outcome here. Keep the candidate local. No feature work, browser use, push or deployment.

* Hold both analytics alternatives and return for Jack's explicit approval.
* Hold models for Jack's live comparison.
* Hold db until the latest run in `hint-db/.cache/postgres-run.log` shows all 62 PostgreSQL tests passed, zero skipped and a successful restore.
* Watch share, phone and the b1 through b9 jobs for their own handoffs. An inherited handoff from an earlier merge does not qualify.

### 10:13 · Merged size

Jack explicitly requested immediate integration of `job/size-1212` at `cc78b8d`. Merge `322dd36` has parents `cad43f4` and `cc78b8d`. No conflicts. The diff contains no backend changes. The two earlier local backup bundles restored into an independent bare repository through `cad43f4` and passed the Git connectivity check. They predate this merge.

| Check on the merged candidate | Result |
| --- | --- |
| App | All 2,205 tests across 201 files and 39 script tests passed. Library build, app and API type checks, launch intro and iOS source preflight passed. |
| Standard API | 10 files failed to listen on 127.0.0.1 under EPERM. Vitest reported 179 passed, 1 timeout failure, 171 skipped and 10 errors. The build identity suite reported 1 pass and 7 failures including the parent suite under the same restriction. |
| Supplementary backend tests | 289 API tests passed with in-process HTTP. All 8 build identity checks passed over the in-process and IPC transport. All 8 offline DB checks passed. The 62 isolated PostgreSQL cases were skipped. The normal backend suite is still blocked. |
| iOS sync | Mobile build, Capacitor iOS sync with five plugins and all 763 asset comparisons passed. Digest `79b28281bec7ad4fd26409884ae64c2dc005539b3a863db095206b186b45fadf`. Sync expanded symlinks to machine-specific plugin paths. Verified all five locations were identical and kept the tracked relative paths. |
| Native build | Standard App scheme resolution stopped at sandbox_apply. Separate unsigned arm64 builds with the cached frameworks and compiled plugins passed for families 1 and 2. Debug measured 125,727,361 bytes and Release 125,385,949 bytes, down 53.7% from the earlier Release. Both matched all 763 assets. Signing and running on a device remain unverified. |
