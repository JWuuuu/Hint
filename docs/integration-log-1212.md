# Hint integration log · December 12–14, 2026

## Private demo · December 14

**Run `a2aa1091` in Simulator** on `candidate/hint-iphone-2026-12-11`. The original [hint-recovery project](../artifacts/hint/ios/App/App.xcodeproj) is running scheme **App** on the iPhone 18 Pro Simulator. Use Jack’s physical phone only if he asks.

**Included** · 42 jobs. All seven Pass 4 branches are merged. [Pass 4](#december-14--pass-4) protects historical Daily edits, updates archive configuration, checks receipt links offline and improves accessibility and iPad window controls. It includes native profiling tools and removes retired screens. Launch remains **7/10**. [Pass 3](#december-13--pass-3) and [Pass 2](#december-13--pass-2) remain included.

**Before sharing** · A compatible API must report 10 applied and 10 expected migrations and handle the separate history route. A legacy server can now block enrollment, readings or history editing. The app never retries an older note against today’s route. Confirm the server revision and use a disposable tester before wider distribution. No deployment was made.

**Held** · The live model comparison still needs server credentials and approval. Current models remain the defaults. The original model switch and analytics collector stay out.

**Verified** · 2,542 app tests, 55 script checks, both type checks, 407 in-process API tests, mobile and production API builds, Xcode Simulator build and 776 matching assets. Real sockets and PostgreSQL were outside this pass. The last independent backend verification at `9fd5036b` predates the history alias.

**Safe to retire if idle** · Old copies `hint-ask-onboarding`, `hint-tarot-history`, `hint-visual` and the linked worktrees for b1 through b7 and b11. [Exact folders and exclusions](#checkout-review). Keep `hint-candidate` and `hint-continuation` because 53 dependency links still traverse both. Keep `hint-recovery` and `~/Projects/Hint`. No checkouts were removed.

---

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

### 10:59 · b1 through b7 reviewed and tested outside the candidate

All seven handoffs were committed. The combined proposal starts at `9a5361f`. The following table shows the exact order used to resolve overlapping changes in an isolated index. These are proposed trees, not branch merges. No held work was imported.

| Job | Tip | Cumulative tree | Integration decision |
| --- | --- | --- | --- |
| b1 iOS texts | `f23608f` | `1d0b57e5` | Checked build 1.0 (2), 20 permission strings and seven privacy categories in the built app. |
| b4 history | `ba24487` | `4ce3f22f` | Preserved letter order, per-profile Daily opening time and history wording. |
| b2 touch and contrast | `7512404` | `057fbbe7` | In readings.css kept the featured grid and date and used the active border to avoid dimming text. |
| b6 failure report | `39e240b` | `de041c3f` | Verified the native marker and plugin symbols. C and Swift tests passed for redaction, 20 entries and one-time crash prompts. |
| b5 settings copy | `dea4783` | `12a19838` | Combined the installed version and report row in Postscript. Kept b4 history labels and counters, b5 support text and both jobs’ deletion details across i18n, qualityCopy and meCopy. Checked the clear operation on the client and API. |
| b3 accessibility | `b89c171` | `4107399f` | Kept both ReceiptShareDialog test groups, the deck note class and action marker in CardWashRitual, and localized card names and spoken positions in TarotHintReadingChat. |
| b7 script split | `e6abce2` | `6e5d1e7d` | Reused the single startup root for identity recovery and the crash report prompt in main. Combined the delayed loading status and failure tracking in RouteLoader. Preserved the merged translations in the moved catalog. |

**Ten files required conflict resolution.** The local checkpoint `.cache/integration-1212/b1-b7-6e5d1e7d.patch` has SHA-256 `78da367e0c55fa07daa99fbc670d764f599910f923f9af36264aa3adbe90f3c0`. Reapplying it to a separate Git index at `9a5361f` reproduced tree `6e5d1e7dbf846634c8a52d66a08ca5abd96ba911`. Use it as a reference for resolving the original branches, keeping their history. Do not apply it over newer changes.

* Individually, b1 passed 2,205 app tests, b4 passed 2,219 and b6 passed 2,216. The first four-job run had one welcome timing failure among 2,244 tests. The unchanged file passed all eight tests in isolation. Subsequent five-, six- and seven-job runs passed all 2,272, 2,324 and 2,334 app tests respectively. The six-job conflict checks also passed 259 tests.
* The seven-job proposal passed all 45 script checks, both type checks, mobile build and the five-language module loading check. Entry script measured 497,868 bytes. English welcome scripts measured 779,677 bytes. All 761 assets matched the unsigned native Debug build for device families 1 and 2. SHA-256 `afec4e20cbe2bb0b86fff8723766fb6ce2a324d44b2f91443252a6bcef51b874`. This used temporary cached package wiring. No physical device or signed build was verified.
* There are no changes to artifacts/api-server or lib/db. The standard backend rerun still hit ten listener errors, 179 passes, one timeout failure and 171 skipped tests. Normal build identity had 1 pass and 7 failures. Supplemental runs passed 289 in-process API tests, 8 in-process identity checks and 8 offline database checks. The 62 PostgreSQL cases did not run. The all-tests condition is still unmet. No b-job is in the Xcode checkout.

## Local demo merge rule from Jack

For jobs that do not touch artifacts/api-server or lib/db, require the app and script tests, both type checks, mobile build, iOS asset verification and in-process API suites. Record the socket-listener checks and 62 PostgreSQL cases as pending. This rule supersedes the earlier hold for those two environmental limits. For every merge below, the same checks remain pending unless an entry reports new results. Wait for Jack's Terminal results for db and models, and his explicit approval for analytics, return and softdawn. Keep b10's room tokens when integrating the separately approved Soft Dawn background. Use local tools only.

### 11:23 · Merged b1 through b7

Merge `4eab814` joins `05dcee1` and all seven tips in the order recorded at 10:59. The Git tree `2a2518b7` differs from the reviewed tree only by this log. The ten conflict resolutions described above are now in the candidate.

After merging, 2,334 app tests in 212 files, 45 script tests, the shared build, both type checks, launch and iOS preflights passed. All 289 in-process API tests, eight in-process identity checks and eight offline DB checks passed. Mobile build and the five-language import check passed. Capacitor synced the actual iOS target. All five package paths resolved and 761 files matched the preview digest `afec4e20cbe2bb0b86fff8723766fb6ce2a324d44b2f91443252a6bcef51b874`. The normal socket suites and 62 PostgreSQL tests remain pending.

### 11:25 · Merged phone

Merge `6d07fdf` joins `8c4bd77` and `job/phone-1212` at `f1b2875`. It matches the tested `5fbe391e` except for the log. Eight files conflicted. Kept b7's room loader in ProductRouter and roomPreload and deferred Ask in RoomTransitions during setup. Registered the keyboard and Dynamic Type observers together in runtime. Preserved text selection, spoken labels and contrast in ChatMessage, TarotHintReadingChat and TarotRoomFlow. ReadingReveal keeps the phone's stable card positions and reserved caption space, localized names and hidden card labels.

Post-merge checks passed. 2,343 app tests, 45 scripts, 289 in-process API tests, eight in-process build identity checks, eight offline DB checks, both type checks and the iOS source checks. The mobile build and Capacitor iOS sync matched 761 assets, digest `89d5e02be1516b133e6e0573433a9f1b227ea6470425f9aec39ec88fe2b26b31`. The unsigned test copy included build 2, keyboard resize set to none and outer scrolling off. Simulator evidence in the handoff applies only to the job's separate build. The local simulator service refused a connection here. Socket suites and 62 PostgreSQL checks are pending.

### 11:27 · Merged share

Merge `5152a49` joins `3169b55` and `job/share-1212` at `c4224bb`, matching proposal `c5bf8be6` apart from the log. Resolved ReceiptShareDialog, TarotHintReadingChat and shareReceipt conflicts by keeping b7's deferred printer, the screenshot source and b4's letter terminology. Moved the Daily screenshot registration and test import with DailyReceiptButton. The initial chunk check caught an eager import in ScreenshotPage. Routing that print action through ReceiptLauncher restored the separate printer module. All 77 focused checks passed without changing the assertions.

Post-merge checks passed. 2,363 app tests in 216 files, 45 scripts, both type checks, the shared build, launch and native preflights, 289 in-process API tests, eight in-process build identity checks and eight offline database checks. Mobile build, deferred module checks and iOS sync matched 768 assets, digest `8f1fd40c08e3701595e3140ac1673c201d3a4527f8b1cdb806be616645083a3f`. Socket suites and 62 PostgreSQL tests remain pending. Hardware screenshots and signed link routing remain unverified.

### 11:29 · Merged b9 review notes

Merge `b5b5bc5` joins `70ff2cc` and `a5bec8d`. No conflict. Verified all four bilingual documents, eight relative links, reviewer placeholders and example commands against the local invite script. No invitations were issued and no external actions were taken.

Post-merge checks passed, including 2,363 app tests, 45 scripts, both type checks, the shared build, 289 in-process API tests, eight in-process build identity checks and eight offline DB checks. Mobile build, chunk checks, iOS sync and both preflights passed. All 768 assets matched the same digest as the share merge. Socket checks and 62 PostgreSQL cases are pending.

### 11:36 · Merged b10 and share follow-up

Merge `1291576` joins `3dd5b96`, `513b93d` (b10) and `7a1fcd5` (share verification notes). The checked app matched proposal `c05498b3`. Resolved conflicts in DeckComparison, DetailedTarotReading, TarotHintReadingChat, TarotRoomFlow, tarot-reading-layout.css and ReadingReveal. Reviewed the automatic merge in tarot-room-theme.css. Kept b10's room tokens, b2's 44-point controls and contrast, localized spoken labels, the phone keyboard and text selection fixes, and the reveal progress scale. All 198 sampled ink and surface pairs across 11 rooms and two modes passed 4.5 to 1. The lowest was 5.93 to 1. Soft Dawn is held for owner approval. Preserve its restored background alongside the room tokens when approved.

An early preview had a timing failure in the Tarot room flow. The unchanged focused rerun and both full runs passed. After merging, 2,365 app tests, 45 script tests, 289 in-process API tests, eight in-process build identity checks and eight offline DB checks passed. Both type checks, shared build, launch checks, mobile build, deferred imports, static iOS checks and Capacitor iOS sync passed. All 768 iOS files matched SHA-256 `7c757c593cd5d4d1bf431cae140998585b506315f4d3ddcdc2e6899e5418288b`. Socket suites and 62 PostgreSQL tests remain pending. Neither backend directory changed.

Unsigned arm64 Debug and Release builds in isolated copies using cached dependencies matched all 768 files for iPhone and iPad. Release measured 125,623,938 bytes. Debug included both native report and screenshot plug-ins with local assets and keyboard resize disabled. Standard Swift package resolution and Simulator access were blocked in this environment. No signing, installation or device run.

### 11:36 · b8 held after review

Preview `80044953` combines `1291576` with b8 at `35e6fb7`. The HintGuide import conflict was resolved in the preview by keeping the deferred renderer and textures with useGuideTaps. All 2,374 app tests, 45 app script tests, both type checks, the mobile build, iOS assets and in-process API checks passed. The additional mascot suite passed 63 of 64. Its protected v3.1 check fails first on audit-drawn-paw.mjs with the same blob on the base and the job. The job changes no protected assets or manifest. This is outside the socket and PostgreSQL exceptions. No b8 changes were merged.

### 12:24 · Merged b11 iPad layouts

Merge `48c7ce3` joins `293f31f` and `090e350`. Its tree exactly matches preview `49b7096f`. Conflicts in runtime.ts and TarotHintReadingChat.tsx were resolved by keeping iPad size detection with Dynamic Type, keyboard tracking and viewport height, then placing the iPad board beside the selectable reading while retaining the phone card previews and b10 room shadows. The automatic Swift merge retained both screenshot and failure report registration. All 198 sampled colour pairs still pass. Checked the job's 131 local references and matched 339 before and after iPhone measurements across 15 screens. The captures are from the job's separate simulator setup.

The parallel preview missed the fallback notice during the Tarot retry transition. No code or test was changed. The focused iPad and Tarot rerun passed 108 tests. The complete serial preview and complete serial post-merge run each passed 2,380 tests in 217 files. The intermittent timing failure is worth tracking independently.

Post-merge checks passed, including 45 app scripts, both type checks, the shared build, launch checks, 289 in-process API tests, eight in-process build identity checks and eight offline DB checks. Socket suites and 62 PostgreSQL tests remain pending. The mobile build, deferred imports, iOS preflight and Capacitor sync passed. All five package paths resolved. All 768 assets matched SHA-256 `39ece4f6d6c37d1b73a5071f891c00318bb7d2adfe8e207b129352810999613a`. Isolated unsigned arm64 Debug and Release builds using cached dependencies matched the same assets. Release measured 125,642,014 bytes. Debug included the iPad bridge, failure report and screenshot plug-ins. Signing, physical-device checks, Split View and Stage Manager remain unverified.

### 12:24 · Outstanding reviews

* b8 at `35e6fb7` still fails its protected-file check. Five v3.1 scripts matched the original manifest at `81bfd5f` and changed before this work. The listed v3.1 ZIP is ignored by Git and absent. No protected content or checks were changed.
* Soft Dawn at `1828d88` is held. A merge preview kept the restored dawn background and b10 room tokens. It did not modify the checkout.
* Return at `eacd0a1` is held. The permission preflight failed at `b75f7b3`. After the branch's `d3d1431` correction, the preflight and all seven permission cases passed in isolation. Its API changes still require backend verification.
* Analytics and return need explicit approval, as does Soft Dawn. Database and model jobs need the owner's Terminal results. No changes to artifacts/api-server or lib/db have entered this candidate.

### 12:36 · Tarot integration check and overlap review

The retry test failed again in the isolated overlap preview. The retry menu was already available, but the reading transition had not yet mounted the fallback notice. Commit `ef749d5` changes one test line from an immediate lookup to the same asynchronous lookup used by the other fallback cases. It still checks the sea room before retry. An isolated negative control expecting dawn failed with actual sea. No app code changed.

The isolated preview and the checked-in correction each passed 2,380 app tests in 217 files, 45 script checks, both type checks, the shared build, mobile build and import checks, iOS preflights, 289 in-process API cases, eight in-process identity checks and eight offline DB tests. Capacitor sync still matched the same 768 files and digest recorded for b11. Socket suites and 62 PostgreSQL cases remain pending.

The handoff on `job/overlap-1212` at `6f558ee` explicitly requires Jack's approval. Its changes to the Tarot steps and guide header remain out of the candidate. The isolated preview `facd23ed` passed 2,383 tests and the other local checks. After a disconnect, the resumed runner counted the repeated API type check twice and exited on its row count. Independently checked the 14 distinct results and both type check runs. No test failed on that preview. A separate preview `fded2e42` with overlap and Soft Dawn preserved the dawn background and b10 tokens. It passed 189 focused tests and all 198 sampled contrast pairs. Neither preview was synced into the candidate.

The local incremental backup through `8ba18a2` was restored with the two earlier bundles into a separate Git object store. Its tree and connectivity were verified. Subsequent changes are the retry test adjustment and this log.

### 12:44 · Four approved merges

Jack approved this order, direct tester check-ins and the pre-existing mascot exception. All four branch tips had committed handoffs. The combined preview passed 248 focused tests. The first merge started at `b8219e1`.

| Merge | Job tip | Review |
| --- | --- | --- |
| `b2aac65` | overlap `6f558ee` | Kept the Tarot steps below the controls and the guide inside the reading header. The iPad board and phone keyboard handling remained in place. |
| `7f53fca` | softdawn `1828d88` | Restored free Soft Dawn for saved selections and both bright presets. Preserved b10 room tokens and explicit Sand Dunes selections. The 198 sampled colour pairs still pass, with a minimum ratio of 5.93 to 1. |
| `9477030` | b8 `35e6fb7` | Resolved the HintGuide.tsx import conflict by keeping the deferred renderer and textures alongside useGuideTaps. Preserved overlap clipping and the scroll mask. |
| `5e6a7a7` | analytics-ask `05b38b9` | Selected option B. Removed the unused tracking calls and their tests. Added the tester check-in note. The built iOS assets contain no PostHog or return collector markers. No tester was contacted. |

### 12:46 · Combined verification

The final tree `9ab526d5` matches the preview. Ran the full checks once after the four merges. All 2,389 app tests in 216 files, 45 app script tests, both type checks, shared build, launch checks, mobile build, deferred import checks, static iOS checks and five package paths passed. The 289 in-process API tests, eight in-process build identity cases and eight offline DB checks passed. Socket-listener suites and the 62 PostgreSQL tests remain pending. Neither artifacts/api-server nor lib/db changed.

The separate mascot suite passed 63 of 64. The protected v3.1 check still fails first on `audit-drawn-paw.mjs`, identical to the base. Jack explicitly accepted this failure for b8. The v3.1 files and baseline manifest are unchanged. No other failures were waived.

Capacitor synced the actual iOS project. All 768 assets matched SHA-256 `5ec95f83f481324c6de0c38fa73b2edc46777b448c0bec44741b1f310e2c6b3d`. Isolated unsigned arm64 Debug and Release builds using cached dependencies matched the same assets for iPhone and iPad. Release measured 125,649,220 bytes. Debug included the iPad bridge, local resources and both native screenshot and report plug-ins. Standard package resolution, signing and device execution were not verified here.

## Checkout review

Checked the project’s sibling Hint checkouts for merged history, uncommitted files, ignored files and local dependencies. The following copies had no outstanding edits or unique app work at review time. Confirm they remain idle and unchanged before any future removal. Retain the branch history. No checkout was removed.

| Group | Folders | Reason |
| --- | --- | --- |
| Safe to retire when idle | `hint-ask-onboarding`, `hint-tarot-history`, `hint-visual` | Each tip is in the candidate. Local refs and reflog objects are available in recovery. No stashes or outstanding edits. |
| Safe to retire as linked worktrees when idle | `hint-b1-ios-texts`, `hint-b2-touch-contrast`, `hint-b3-accessibility`, `hint-b4-history`, `hint-b5-settings-copy`, `hint-b6-failure-report`, `hint-b7-script-split`, `hint-b11-ipad-layout` | Fully merged and clean. Local extras are dependencies, builds, diagnostic logs, caches or identical mobile settings. |
| Keep for operation | `hint-recovery`, `~/Projects/Hint`, `hint-candidate`, `hint-continuation` | Candidate, shared Git object store and dependency paths. A December 13 recheck found 53 links in this checkout that still include `hint-candidate/../hint-continuation`. |
| Keep for this round | `hint-today-8`, `hint-daily-8`, `hint-voice-8`, `hint-opening-8`, `hint-receipt-8`, `hint-qa-sweep`, `hint-backend-8` | Keep native fixtures, comparison evidence and PostgreSQL verification files. |
| Keep for comparison | `hint-ipad-fit` | Merged. Preserve its local baseline backup and capture inputs. |
| Keep for held work | `hint-backend-2`, `hint-return`, `hint-analytics`, `hint-models`, `hint-db` | Unmerged work. The analytics checkout is on the collector branch. |
| Keep local changes or exports | `hint-daily-access`, `hint-product-experience-1212`, `hint-commercial-1212`, `hint-readability` | Uncommitted changes, patch exports, notes or local output remain. |
| Review local material first | `hint-b8-mascot-idle`, `hint-b9-review-notes`, `hint-b10-tarot-room-colors`, `hint-size`, `hint-phone`, `hint-share`, `hint-overlap`, `hint-softdawn`, `hint-release-check` | Local settings differ or extra evidence, comparison files and test projects exist outside Git. Soft Dawn’s handoff links to local captures. |

### 13:15 · Backup retry

At Jack’s request, retried a plain push of the candidate branch alone at `22dd694`. DNS resolution of github.com failed. The environment’s automatic approval policy rejected the network escalation request. No remote backup is confirmed. No push to main or forced update was attempted.

### 13:22 · Merged iPad fit

Jack’s new instruction approved `job/ipad-fit-1212` despite the older hold in its handoff. Merge `cfc6f5f` joins `22dd694` and `6e33dcc`. The iPad changes widen the room and use the actual draw area. The new shared width rule would also have widened Astrology. Kept its existing 42rem limit and padding. Verified the Today and Daily centre rules against the prior candidate. No changes to their components or to Astrology components.

The job supplied 136 before and after pairs and 14 interaction captures. All image dimensions paired, the saved geometry checks passed and all 642 iPhone rectangles matched. Reviewed the tablet question and draw screens in the supplied captures. They do not cover the separate Astrology width resolution or a physical installation.

The preview and post-merge runs each passed 2,391 app tests, 45 scripts, the shared build, both type checks, the launch and chunk checks, 289 in-process API tests, eight in-process identity checks and eight offline DB checks. Mobile build, static iOS checks and Capacitor sync matched all 768 files, digest `5cc0ce2c156785284050bae01631d77674a9006fb1a40b45475ce8333acdd678`. The socket suites and 62 PostgreSQL cases remain pending.

### 13:28 · Merged backend-8

Merge `5f57f53` joins `ccc37d3` and `e5bf6d9` under the relaxed rule. The API now reports migration health and bounds provider calls and safe read retries. No UI changes. The local Render configuration selects a paid Starter instance and adds migration verification. Applying it would affect billing. No host changes or deployments were made.

The runner, restore checks and history index test match the corresponding files on the separate db branch. The proxy changes and the db branch itself were not merged. The backend-8 handoff reported 62 PostgreSQL cases discovered and all skipped. It did not run the restore drill. The explicit condition for return and db remains unmet.

Before and after the merge, 2,391 app tests, 45 script tests, the shared build, both type checks, launch, mobile build and deferred import checks passed. The in-process run passed 305 API tests and eight build identity checks including the new health assertions. All 15 offline DB script tests and shell syntax checks passed. The socket suites and 62 PostgreSQL cases are pending. Capacitor iOS sync and asset verification matched the same 768 files and digest as iPad fit.

The synced candidate built as unsigned arm64 Debug and Release for iPhone and iPad in isolated copies using cached dependencies. Both matched all 768 assets. The Release app measured 125,658,691 bytes. Debug linked the iPad layout, speech, photo, screenshot and report bridges. No external start URL was configured. Signing, a normal Swift package resolution and on-device launch remain unverified.

### 13:39 · Six UI handoffs reviewed in isolation

The following branches were tested together against `0f5000e`. None has been merged. The shared SE run produced 58 baseline frames, of which 57 were usable. The Mac locked before the post-change run. The local Simulator service refused the connection. No Pro Max comparisons or accepted post-change screenshots were available.

| Job | Reviewed tip | Screenshot evidence |
| --- | --- | --- |
| Receipt | `2efa42e` | No pairs. Save, permissions and retry need both states. |
| Voice | `2a3dcca` | No pairs. The voice controls and interruption states need captures. |
| Daily | `097cd53` | 12 SE baselines only. Check the date strip and large text. |
| Today | `b32981d` | 31 usable SE images from two earlier revisions. Check the previous letter and Retry. |
| Opening | `1734a9e` | 14 SE baselines only. Check first launch, tester access and birthday errors. |
| QA sweep | `32225c9` | Selected earlier images only. Check the Tarot question area and repeat the affected screens. |

The source review found no relocation of the Today or Daily centre composition. Today uses an existing text slot. Daily changes how dates and captions fit. Astrology components and the iPad layout rules match the candidate. Screen positions still need a paired visual comparison on the SE and iPhone 18 Pro Max in both themes.

The first combined run failed one of 2,444 app tests. Opening moved birthday errors into a `message` property. In the isolated copy, added `message` beside `label` and `detail` in the property scanner in `onboardingCopy.test.ts`. Kept all five languages and all assertions. A deliberately untranslated message failed the test and removing it restored the pass. Carry this test adjustment into the Opening merge if the branch still needs it.

With that adjustment, 2,444 app tests, 45 scripts, both type checks, the shared and mobile builds, launch and deferred imports, 305 in-process API tests, eight in-process identity checks and 15 offline DB tests passed. Isolated unsigned arm64 Debug and Release builds matched all 769 preview assets. The actual Xcode project retains the 768 assets of `5f57f53`.

## Afternoon Simulator reviews

Jack is handling PostgreSQL. Return and DB remain held. No push or deployment this round. The API counts below exclude socket listeners and 62 skipped PostgreSQL cases. Screening uses the local iOS fixtures in the handoffs. It does not verify physical phone behavior.

### 14:36 · Merged daily-8

Merge `60f65f11` joins `ab56c06a` and [`06a4e117`](handoff-daily-8.md). All 48 comparison pairs matched in size across the SE and 18 Pro Max, both themes and both text sizes. The chosen date stays centred. The adjacent dates and advice labels fit, and empty periods no longer show placeholder scores. The existing decorative Lucky Number label is faint in dark mode. The value is legible. The final handoff changed only documentation and screenshots after the preview.

The preview and the merged app passed 2,400 tests, 45 script checks, both type checks, shared and mobile builds, launch and import checks, 305 in-process API tests, 8 identity checks and 15 offline DB script checks. Capacitor synced the Xcode project. The native configuration and package paths passed. All 769 bundled files matched SHA-256 `76252961b231af10d59f585a0625e3d08909f7c27b67a904d371c097aef9370c`.

### 14:48 · Merged opening-8

Merge `756fccc` joins `e5b38fa` and [`1abd323`](handoff-opening-8.md). Verified 72 paired views across both phones, both text sizes and both themes. The greeting clears the mascot and the birthday error is beside the affected field. The SE still needs scrolling at maximum text size. Extended the onboardingCopy.test.ts property check to include message alongside label and detail, retaining every five-language assertion. This covers the new birthday error object.

The preview and the merged app passed 2,409 tests, 45 script checks, both type checks, shared and mobile builds, launch and import checks, 305 in-process API tests, 8 identity checks and 15 offline DB script checks. Capacitor synced the Xcode project. The native configuration and package paths passed. All 769 bundled files matched SHA-256 `6f7d9b2aaaf91a18d2c366efb9beab8154db09fa6bf168835936896e8adf0d7d`.

### 14:50 · Merged today-8

Merge `c52cf098` joins `703f0a12` and [`24236cf3`](handoff-today-8.md). Opening was integrated first while the Today handoff held the SE date fix. The final handoff cleared the hold after fresh standard-size captures. Verified 76 pairs against 22dd694 plus eight Retry results. The SE date keeps a 15 pt gap and the card remains in place. The check-in dialog clears the mascot and large text flows below the opened card. The eight retries restored the sealed state without opening the card. Live reconnection and rollover still need a phone.

The preview and the merged app passed 2,425 tests, 45 script checks, both type checks, shared and mobile builds, launch and import checks, 305 in-process API tests, 8 identity checks and 15 offline DB script checks. Capacitor synced the Xcode project. The native configuration and package paths passed. All 769 bundled files matched SHA-256 `a96b62f2003254bdeb1c2121d12df66f707a415bff3f6a327de891d39293cbb9`.

### 14:52 · Merged voice-8

Merge `0a60cd01` joins `c88217a7` and [`8290123d`](handoff-voice-8.md). Verified 40 paired views across both phones, both text sizes and both themes. The first paused draft capture showed a mascot overlap. The final images show a clear title and visible draft. The transcript scrolls to the latest line. Real microphone permission, recognition, audio routing and interruptions still need a signed phone.

The preview and the merged app passed 2,445 tests, 45 script checks, both type checks, shared and mobile builds, launch and import checks, 305 in-process API tests, 8 identity checks and 15 offline DB script checks. Capacitor synced the Xcode project. The native configuration and package paths passed. All 769 bundled files matched SHA-256 `bae687f380578591f266622c0cd662aa5f03dc2eeefbaf5397a1ddced710f7fe`.

### 14:54 · Merged receipt-8

Merge `b6b882ae` joins `8d50131b` and [`e5d9dc19`](handoff-receipt-8.md). Verified 56 comparison pairs across the two phones, both themes and text sizes. In the final SE large-text view both Photos recovery buttons are visible. The receipt artwork is unchanged. The handoff notes a brief mascot crossing during the source reading entrance. Real Photos access and the system share sheet remain phone checks.

The preview and the merged app passed 2,451 tests, 45 script checks, both type checks, shared and mobile builds, launch and import checks, 305 in-process API tests, 8 identity checks and 15 offline DB script checks. Capacitor synced the Xcode project. The native configuration and package paths passed. All 769 bundled files matched SHA-256 `f9347f073220cc67ed6e78923c2f20b68830eec2deb025b8acf3ccaa94c428f6`.

### December 12 at 14:55 · Merged iPad polish

Merge `056669a2` joins `c102934d` and [`92a7ea4b`](handoff-ipad-polish.md). Checked 64 paired views across both iPads, both orientations and both themes. All 760 visible card rectangles and 760 number labels fit inside their wheel and screen. The smaller tray, complete visible fan and larger portrait labels leave the phone wheel unchanged.

The preview passed. After the merge, 2,461 app tests, 45 script tests, both type checks, the mobile build and 769 matching iOS assets passed. One in-process API case timed out during verification. The QA rehearsal also timed out on one case. Both are documented below.

## December 13 · Recovery and final checks

### Astrology deadline tests

Both failures came from `artifacts/api-server/src/modules/astrology/astrologyRecovery.test.ts`. The iPad run failed “bounds connected geo stalled body to 15 seconds including the actual socket”. The QA rehearsal failed “bounds connected geo stalled headers to 15 seconds including the actual socket”. Both logged a single call and a bounded fallback. Their elapsed times were 41,902 ms and 32,940 ms respectively.

The test slept for 15.5 seconds under a 20-second runner timeout. When the timers ran late the runner could fail even after the expected fallback. The logs do not establish the cause of the scheduling delay. Three isolated runs per case passed using the in-process transport. Body took 15,018, 15,008 and 15,010 ms. Headers took 15,015, 15,008 and 15,011 ms.

Commit `52e09cba` changes only the test file. It advances the provider timer to 14,999 ms, checks that the request is still open, then advances one millisecond and verifies closure and fallback before cleanup. The HTTP fixture still handles I/O asynchronously. All 15 tests passed on three consecutive runs. In a separate copy, deadlines one millisecond early and late both failed and the real deadline passed.

The corrected iPad candidate passed 2,461 app tests, 45 scripts, both type checks, the shared and mobile builds, launch checks, 305 in-process API tests, eight identity checks and 15 offline DB checks. All 769 iOS assets matched after sync. Real listeners and 62 PostgreSQL cases remain pending. The separate backend verification log ends in FAIL.

### 12:58 · Merged qa-sweep

Merge `ebbfff71` joins `d93eb3c8` and [`1684ace3`](handoff-qa-sweep.md). Confirmed 310 primary pairs and 38 comparisons for related branches. The question composer now sits below the suggestions. An earlier preview found competing names on the same suggestion grid in TarotRoomFlow.tsx. The final QA commit aligned its markup and large-text selector with the candidate’s tarot-suggestions class. The merge preserved both layouts, the Daily calendar styles, the Pick geometry and the Astrology width. Check the keyboard, dock while scrolling and live text resizing on a phone.

The preview and the merged app passed 2,462 tests, 45 script checks, both type checks, shared and mobile builds, launch and import checks, 305 in-process API tests, 8 identity checks and 15 offline DB script checks. Capacitor synced the Xcode project. The native configuration and package paths passed. All 769 bundled files matched SHA-256 `c1427b58493c0844499bd46389aec01126494b858c0bff61e2c730de446ecc66`.

### 13:25 · iPhone candidate and Simulator review

Commit `1d16fa70` addresses the [six findings](handoff-qa-sweep.md) after `ebbfff71`. The empty Ask placeholder takes less space at larger sizes. The time field matches the date width. The scroll area ends above the measured dock, safe area and mascot. Daily uses the existing themed ink for the decorative number. The guide is clipped to her reading slot during entry. The transcript shows whole lines at the live edge and restores older text on manual scroll.

Sprint had already committed the final SE standard light and dark Today captures in `24236cf3`. A new message to Sprint could not be delivered through the chat connector. Repeated both settings independently in Simulator with Dec 12 in the sample letter. The date stayed together, with unchanged card and button positions. The reference Daily number and Astrology controls stayed in place in both themes at both sizes.

Commit `c75920c3` contains [168 Simulator captures](ui-check-1213/README.md), 42 pairs per phone. A mid-run UIKit size override did not change the measured body type, so those enlarged captures were excluded. Separate launches verified the app type scale for 17 and 53 pt. The fixtures used sample data and scripted speech, with a separate debug identifier. No browser or live service was used.

The focused run passed 153 tests. The full run passed 2,464 app tests in 216 files, 45 scripts, both type checks, shared and mobile builds, chunk, launch and static iOS checks, 305 in-process API tests, eight identity tests and 15 offline DB tests. The CLI sandbox blocked Swift package manifest resolution. The isolated arm64 Debug and Release builds with cached dependencies succeeded for device families 1 and 2.

The original Xcode project initially reported five missing package products. Xcode said the packages were already open in another workspace. The dependency links led into a different checkout. Kept the old links, copied the same local dependencies into this checkout, compared all five plugin trees byte for byte and closed the idle temporary Hint-Current project window. Capacitor then generated the tracked Swift manifest without a path rewrite. No other worktree was edited.

Xcode built the actual `hint-recovery` App scheme for iPhone 18 Pro Simulator and then for the connected iPhone at 13:23. Nonblocking warnings concerned optional coercion in AppPlugin, an unused value in LegacyFilesystemImplementation and a pragma in HintCrashMarker. Both Debug products and the cached builds matched all 769 bundled assets, SHA-256 `f0b1bf1e0d91b81daddc4e24cd66908ef835674b19b9ef909dad4841b5a8437b`.

The device product is signed with the existing development team. Its profile lists the selected iPhone and signer and matches the bundle identifier. The separate shell trust check returned `CSSMERR_TP_NOT_TRUSTED` for both the product and the system codesign utility. The executable page hashes and detached signature matched independently. OpenSSL could check the chain to the system Apple root only without evaluating its Apple-specific critical extensions. This does not establish device trust. The app has not been installed or launched on the phone.

The available `backend-verify-1212.log` is an older failed run at `b245eb9f`. PostgreSQL 18 tools were missing, restore was pending and local socket binding returned EPERM. This is not evidence of a passing run on `85739112`. No backend-2 or return merge was made. The midnight patch remains in the backend-2 checkout.

### 14:50 · Merged backend-2

Merge `6417d72f` joins `b74b3096` and [`85739112`](handoff-backend-2.md). Jack approved the passing Linux run on a copy of hint-backend-2 on his Mac, using PostgreSQL 18.7, Node 24.23.0 and pnpm 11.5.0. He reported 64/64 PostgreSQL tests, a successful backup and restore drill, temporary cluster removal, 351 real-socket API tests, eight production artifact checks and a successful production build. Reported log SHA-256 `3726e95e394c2dcd8b1ad294a3ade780a2ccde7073f956b87b9a0c9e031608ac`. The older local log described above covers a different run. The passing log was not independently rehashed here.

The proxy changes in `b00e9f33` and DB commit `a4cd6540` have the same patch ID. Kept the server code once, omitted the configuration change and verified `render.yaml` against `b74b3096`. In the astrology test, kept the 14,999/15,000 ms boundary and socket cleanup while checking the new provider error. In the device tests, retained both anonymous wake coverage and the hourly recovery limit.

The merge tree passed 2,466 app tests, 45 scripts, both type checks, the mobile build, 351 in-process API tests, eight artifact checks, the production API build, six verifier tests and 15 offline DB checks. The local API run skipped 64 PostgreSQL tests. After Capacitor sync, 769 iOS assets matched.

### 14:53 · Merged return and rebuilt for iPhone

Merge `76356659` joins `6417d72f` and [`eacd0a19`](handoff-return.md). Applied [return-local-midnight.patch](return-local-midnight.patch) to the candidate’s demoReliabilityCopy.ts and verified it in reverse. Only the five midnight strings changed in that file. Combined the Daily restore and Home dashboard changes so retries keep the requested local date and still reject a response for a previous account. Daily Pull supplies the same date explicitly. Added a retry across midnight to the restore tests. The Today, Daily and Astrology centre layouts were left in place.

The staged merge and the committed version each passed 2,484 app tests in 219 files, 46 script checks, both type checks, shared build, mobile production build, chunk limits, launch, iOS configuration and package checks, 365 in-process API tests, eight artifact checks, production API build, six verifier tests and 15 offline DB checks. The seven focused suites passed 73 tests each in America/Chicago, Asia/Taipei and Pacific/Kiritimati. The merged API skipped 65 PostgreSQL cases. Return adds a case for a single letter shared across route names and both ends of the UTC window. Jack’s earlier 64-case run predates it. Real sockets and PostgreSQL were not rerun here.

Capacitor synced the project. At 14:54 Xcode built the original App scheme for iPhone 18 Pro Simulator and the selected iPhone. The device app has a development signature and embedded provisioning profile. Warnings concerned optional coercion, an unused value, a pragma and skipped App Intents metadata. Separate unsigned arm64 Debug and Release builds used cached dependencies. All four products include the reminder plugin, support iPhone and iPad, and match all 768 bundled files with SHA-256 `21d1c97a114ac4d0db4d004e8d0e09b86c3e82c71ca2bf5ab34290de86f70a41`. Daily receipt code is in the main bundle.

Jack reported `1d16fa70` installed. Used Build only and left the running iPhone session intact. The new build has not been launched on the phone. Until the matching API is live, avoid editing historical Daily notes and keep this build private.

### 15:00 · Simulator launch

Xcode launched `76356659` on iPhone 18 Pro Simulator running iOS 27.2. Today and Daily opened through Explore first. The simulator had no tester invite, so live readings were not verified. Jack’s phone was left untouched.

### 15:06 · Final backend verification passed

Jack reported that `scripts/backend-verify.sh` returned **PASS** on a copy of the merged `hint-recovery` candidate at `e8cce605` in the Linux workspace on his Mac. The run used PostgreSQL 18.7, Node 24.23.0 and pnpm 11.5.0.

All 65/65 PostgreSQL integration tests passed, including the new return case that checks both route names and both ends of the UTC window share one Daily letter. The backup and restore drill passed and the temporary cluster was removed. The full API suite passed 365 tests with real sockets. All eight production artifact checks and the production build passed.

This run clears the PostgreSQL, restore and real-socket waits for the merged candidate. No push, deployment or application of `render.yaml` took place.

## December 13 · Pass 2

All five branches started at `882234c2`. Each merge passed the relaxed checks and Capacitor sync on the exact tree committed. No merge conflicts.

| Chicago | Handoff | Job tip | Merge | App tests | In-process API | iOS files |
| --- | --- | --- | --- | ---: | ---: | ---: |
| 15:59 | [Release prep](handoff-release-prep.md) | `3ae3cf1c` | `0f21208c` | 2,484 | 365 | 768 |
| 16:01 | [Models ready](handoff-models-ready.md) | `9771ed09` | `89b43e8d` | 2,484 | 406 | 768 |
| 16:02 | [iPad screens](handoff-ipad-screens.md) | `a49b56c9` | `23d8629d` | 2,484 | 406 | 768 |
| 16:03 | [QA sweep 2](handoff-qa-sweep-2.md) | `fe940fc4` | `9fd5036b` | 2,484 | 406 | 768 |
| 16:22 | [Speed](handoff-speed.md) | `5773415e` | `700bc1df` | 2,485 | 406 | 776 |

The release procedures are documentation only. `OPENAI_MODEL_PROFILE` remains unset. Only an explicit `next` enables the new profile. The defaults remain `gpt-4o-mini`, `gpt-4o-mini-tts` and `gpt-4o-mini-transcribe`. No live model call or service configuration change.

Every row passed the shared build, both type checks, 46 script checks, the mobile production build and chunk limits, native asset comparison, iOS configuration, launch intro and package path checks, eight production artifact checks, six verifier tests, 15 offline database checks and the production API build. The API suites used the local in-process adapter. The 65 PostgreSQL cases were skipped here. Jack’s final run at `e8cce605` passed 65/65, backup and restore and 365 real-socket tests. Pass 2 did not change `lib/db` or repeat that run.

### Screenshot review and combined iPad Help

Reviewed 150 [iPad](ipad-screens/README.md), 140 [QA](qa-sweep-2/pairs.md) and 12 [launch](speed/README.md) before/after pairs. History filters and article links stay in view, the iPad Share preview fits, and the welcome layout is unchanged. The wider centre previews were excluded. Today, Daily and Astrology keep their centre layout. The [QA list](qa-sweep-2/README.md) records remaining small text and wrapping for the layout teammate.

With both layout jobs in `9fd5036b`, an isolated Simulator build opened About, Privacy, Terms, Disclaimer and Contact with offline data. The sheets show standard text (17 pt) above the largest setting (53 pt, measured scale 3.118). Each page was captured at the top and after scrolling to the end. Replaced captures taken mid-rotation.

| iPad Simulator | Portrait | Landscape |
| --- | --- | --- |
| A16 | [Top](integration-1213/a16-portrait.jpg) · [End](integration-1213/a16-portrait-end.jpg) | [Top](integration-1213/a16-landscape.jpg) · [End](integration-1213/a16-landscape-end.jpg) |
| Pro 13 | [Top](integration-1213/pro13-portrait.jpg) · [End](integration-1213/pro13-portrait-end.jpg) | [Top](integration-1213/pro13-landscape.jpg) · [End](integration-1213/pro13-landscape-end.jpg) |

All 80 captures showed separate article and sidebar columns with no horizontal page overflow. All 320 sidebar link centres passed hit testing. The element width check flagged the Settings and Home controls. Their labels remained fully visible in the captures. At the largest setting the support address wraps on the narrower A16 portrait screen.

### Launch comparison

**Merged speed.** The original handoff measured a 155.1 ms increase in median launch time. Neither independent series repeated that median regression. The entry script in the paired builds shrank from 527,783 to 424,805 bytes. There is no convincing launch speed gain. Each build won eight pairs and the slower individual launch was on the speed build.

Compared A (`9fd5036b`) with B (the same candidate plus `5773415e`). Both used the same iPhone 18 Pro Max Simulator on iOS 27.2, isolated app IDs, Release builds, no debugger and no live requests. Each launch used a new process with retained local data. The interval ran from OS process creation to native receipt of a usable Begin button, enabled and hit-testable for two frames at 95% opacity or higher. Excluded only the initial greeting warm-up for each build. The second series reversed the starting order. All 32 measured launches are included in the [timing table](integration-1213/launch.md).

| Median time to usable Begin | Candidate | With speed | Change |
| --- | ---: | ---: | ---: |
| First eight pairs | 5,303.7 ms | 5,200.1 ms | −103.6 ms |
| Second eight pairs | 5,410.1 ms | 5,393.9 ms | −16.1 ms |
| All 16 pairs | 5,325.5 ms | 5,307.4 ms | −18.1 ms |

### 16:23 · Final Simulator build

Xcode rebuilt and launched `700bc1df` from the original App scheme on iPhone 18 Pro Simulator, iOS 27.2. The installed executable and debug library match the Xcode product. All 776 bundled files match the mobile build in both locations, SHA-256 `c4a555bad44fd8b3c16442ae2050008ae062e5b1d2a806db487144a4516bbb11`. The app supports iPhone and iPad. The temporary timing and capture code stayed outside the project.

The private-beta invitation screen rendered. Device Hub rejected the simulated tap on Explore first, so this launch did not verify the transition or a live reading. No tester code was entered. No physical device, browser, push, deployment or Render change.

## December 13 · Pass 3

### Backend verification confirmed

Jack reported that Claude’s verification run on `9fd5036b` returned **PASS**. All 65 PostgreSQL integration cases passed, the restore drill succeeded, all 406 API tests passed with real sockets, all eight production artifact checks passed and the production build succeeded. Verified the API, shared libraries, database, lockfile and verification script are unchanged from that revision through Pass 3. The earlier 365-test socket figure applies to the older revision. There is no PostgreSQL, restore or socket wait.

### Integration checks

Both jobs forked at `a6f71dd2`. The Explore first changes are tests, a Simulator fixture and evidence. They can run against either startup version. The timing comparison used the same app sources as the two merges, with offline test endpoints.

| Job | Branch tip | Candidate | App tests | Scripts | In-process API |
| --- | --- | --- | ---: | ---: | ---: |
| [Explore first](handoff-explore-first.md) | `05968b2b` | `516578f1` | 2,487 | 46 | 406 |
| [Launch time](handoff-launch-time.md) | `3571022c` | `2f0b3782` | 2,496 | 47 | 406 |

No conflicts. Both committed trees passed the shared build, app and API type checks, mobile build, chunk checks, Capacitor sync, package paths, iOS preflight, launch intro and 776-file asset comparison. Both also passed six verifier tests, eight production artifact checks, 15 offline DB checks and the production API build. The local runs used the in-process API adapter and skipped the 65 database cases covered above.

The first combined test run exposed five failures after UTC midnight while Chicago was still on the preceding date. The first-card test server used the UTC date instead of the phone’s requested `dailyKey`. Four translated badge tests supplied the UTC date to a view that chooses today’s card by local date. The test server now returns the requested day and matches the two-day UTC eligibility window. The badge tests use the component’s normal local day. The app, server and existing assertions are unchanged by this correction.

An isolated copy of the original candidate reproduced all five failures in America/Chicago and passed all 30 focused tests in UTC. The corrected fixtures and new Explore checks passed 32/32 in each of America/Chicago, UTC and Asia/Taipei.

### Independent launch check

Reviewed the [10 before and after pairs](launch-time/README.md#simulator-screenshots) and recomputed the handoff medians from its [80 rows](launch-time/launches.csv). The updated greeting keeps the same controls. After Skip, the next opening shows Begin without replaying the flight.

The [24 new measurements](integration-1213/pass3-launches.csv) used two isolated Release builds with identical instrumentation, offline data and cached packages. XCTest alternated the builds within each pair on one booted iPhone 18 Pro Max Simulator running iOS 27.2. Each build had one warm-up per path, then six measured processes per path. Every measured process is included. The clock starts at process creation. Skip measures the first hit-testable Skip control. Begin includes native receipt of the ready signal. A first launch has empty app storage. A return has seen the greeting with onboarding unfinished. These timings do not measure an enrolled return to Today or a cold device.

| Median in ms | Before | After | Difference | Faster pairs |
| --- | ---: | ---: | ---: | ---: |
| First Skip | 4,301.6 | 4,098.3 | -203.3 | 5/6 |
| First Begin | 6,822.2 | 6,549.4 | -272.8 | 5/6 |
| Returning Begin | 4,309.6 | 4,147.9 | -161.7 | 5/6 |
| First navigation | 4,017.5 | 3,809.3 | -208.2 | 5/6 |
| Returning navigation | 4,026.6 | 3,879.7 | -146.9 | 5/6 |
| Flight until Begin | 2,643.5 | 2,550.5 | -93.0 | 5/6 |

All three launch medians improved, so the launch change met the merge condition. The slowest updated first launch still took 5.38 seconds to Skip and 7.80 seconds to Begin. The longest measured intro after mount was 2.57 seconds. The median first tap missed the 4-second goal by 98 ms, and returning Begin missed the 2.5-second goal by 1.65 seconds. Most time elapsed before local navigation.

### Explore first

Reviewed all four [screen sequences and XCTest reruns](handoff-explore-first.md) in light and dark on SE and Pro Max. The tester field stays empty. Explore first opens consent, which remains unset until Agree and continue. Today offers Connect and the dock opens Daily. The fixture intercepts service requests locally. This check covers offline exploration only.

Repeated the packaged test on the combined sources with an isolated Simulator target. [SE](integration-1213/pass3-se.jpg) and [Pro Max](integration-1213/pass3-max.jpg) both passed with zero skips, one test per device covering both themes. Reviewed all 20 new captures. XCTest delivered 16 trusted taps. No invitation, enrollment or live reading was used.

### Final Simulator build

Xcode built and launched `2f0b3782` from the original App scheme on iPhone 18 Pro Simulator, iOS 27.2. The invitation screen rendered. Device Hub returned `noWindowsAvailable` on a direct Explore first tap in this build. The independent XCTest runs above covered that interaction. The installed executable and debug library match the Xcode product. All 776 files match the mobile build in both locations, SHA-256 `d67d0f0abb524ff1a73796a7af75c83c17e575e0150022c78ab6b94be2e84c56`. The measurement and Explore observers were confined to test copies. No physical phone, browser, push, deploy or Render change.

## December 14 · Pass 4

Started at clean `49b36378`. All seven handoffs had that merge base. Each row below is the exact tested tree. Both type checks, the shared library build, mobile bundle and chunk checks, Capacitor sync, native asset and package checks, static release and intro checks, backend build and offline verification passed before each of the first six merges. The approved cleanup was checked again on the merged commit. Script results include the new local archive and link tests as they landed.

| Job | Reviewed tip | Merge | App | Scripts | API in process | iOS files |
|---|---|---|---:|---:|---:|---:|
| [compat-guard](handoff-compat-guard.md) | `475abca7` | `de4f49eb` | 2,545 | 47 | 407 | 776 |
| [release-config](handoff-release-config.md) | `ca31489f` | `62a8c82c` | 2,545 | 52 | 407 | 776 |
| [web-ready](handoff-web-ready.md) | `68d1947d` | `3acc990d` | 2,545 | 55 | 407 | 776 |
| [a11y-voiceover](handoff-a11y-voiceover.md) | `382a6e6d` | `595421b3` | 2,545 | 55 | 407 | 776 |
| [ipad-multitask](handoff-ipad-multitask.md) | `74a0105f` | `95bc4049` | 2,546 | 55 | 407 | 776 |
| [launch-native](handoff-launch-native.md) | `aa2fa472` | `1675f48e` | 2,546 | 55 | 407 | 776 |
| [dead-code](handoff-dead-code.md) | `9bbc8a56` | `a2aa1091` | 2,542 | 55 | 407 | 776 |

### Integration decisions

* **Daily notes.** Kept `4fe831ff` intact across the client, history route and editor. Reviewed SE and Pro Max light and dark captures. Earlier edits require a confirmed date and use only `/api/daily-pull/history`. A legacy response leaves the draft readable with Retry. The in-process fixture exercises the alias and rejected requests. Rollback between the health check and the write cannot fall back to today's handler.
* **Release configuration and links.** Reviewed the local unsigned archive evidence for versions 1.0 (3) and (4). Simulator builds retain build 2. The link job adds local checks and documentation only. No browser, website run, external routing change, signing or upload.
* **Accessibility.** Reviewed the 132 baseline audits, 52 matched follow-ups and paired captures. The duplicate button traits fell from six to zero. No measured interactive control fell below 44 pt. The remaining 74 static text hit warnings and 30 possible text accessibility warnings need manual review. Screen reader speech was never enabled during integration.
* **Windowed iPad.** Recounted all 64 navigation targets across A16 and Pro 13. The affected controls overlapped in 61 cases before and zero afterward. This covers the sampled window sizes and standard text. Simultaneous two-app use and physical keyboards remain unverified.
* **Shared Swift file.** Git combined separate edits in `HintSpeechRecognitionPlugin.swift` automatically. Verified byte for byte that everything above `HintPadLayout` matches launch-native and the entire layout class matches ipad-multitask. The combined app rebuilt in Xcode. No manual conflict resolution was needed.
* **Native launch stays 7/10.** Merged for cleanup and profiling. Recomputed the medians from 80 Release launches, 20 matched pairs per path. First Skip was 3,977.37 → 3,973.02 ms and returning Begin was 3,991.09 → 3,964.49 ms. No meaningful speedup or regression. Returning Begin still misses 2.5 seconds. This measures a return to unfinished setup. Three profiler fixture tests and the native crash marker and report checks passed.

### Dead-code accepted · 24 of 24

Compared `49b36378` with `9bbc8a56` independently of the six new merges. Rebuilt both mobile bundles from Git and verified each against the corresponding handoff build byte for byte. Xcode ran the isolated fixture on iPhone 18 Pro Max Simulator, iOS 27.2, with a 440 × 956 pt viewport at 3×. The capture test passed with zero skips. The original strict comparison held two pairs. Jack accepted both after reviewing the unused theme variables.

The same offline fixture used seed 4963637, a fixed clock, reduced motion and 90 steps per screen at 30 Hz. Both samples in each pair matched the original handoff metadata, including time, random draw count, text line boxes and geometry. No animation timeline was running at capture. Compared serialized HTML, every element including hidden elements, bounding and client rectangles, every enumerated computed property and generated before and after content.

| Screen | Frame | Elements | Body, root, bounds, text | Changed asset URLs in head | Computed styles |
|---|---:|---:|---|---:|---|
| Dark Today | 90 | 353 | Exact | 41 | Four properties missing on all 353 elements |
| Light Tarot | 270 | 244 | Exact | 55 | Four properties missing on all 244 elements |

Only asset URLs differed in the full HTML. The cleanup also removed inherited `--blur-sm: 8px`, `--leading-loose: 2`, `--radius-3xl: 1.5rem` and `--tracking-wide: .025em`. No other computed differences appeared. The initial hold used exact equality for every inherited property.

**Decision on December 14** · Accepted as unused theme variables. At `b2c4fda6` the only consumers were RibbonSpread, RedrawPrompt, TarotChatRoom, EmotionalWeatherCard and DailyPullCard. The cleanup removes all five. The merged sources have no remaining uses, and the four exact names are absent from both the generated mobile assets and the synced iOS bundle. All 597 elements in the frozen captures match on bounds and every other computed property. Jack accepted the remaining 1/255 pixel differences as rasterization noise. No app code was altered to match screenshots.

[Hashes and property differences](integration-1214/comparison.json) accompany the four compressed captures. In each gzip JSON file, parse the `render` string as JSON. Each `nodes` entry contains the tag, bounding rectangle, client rectangles, computed properties, and generated before and after styles in document order.

### Verification of the first six merges

Repeated the relaxed checks on committed `1675f48e`. All 2,546 app tests in 220 files, 55 script checks, both type checks, 407 in-process API tests in 37 suites, six verifier checks, eight artifact checks, 15 offline database checks and both builds passed. The test transport used in-memory HTTP and IPC. The 65 PostgreSQL tests in nine suites were skipped. Real listeners and the database drill were not rerun for this revision. No database migration changed.

Xcode rebuilt and launched the original App scheme on iPhone 18 Pro Simulator, iOS 27.2. The executable and debug library match the installed Simulator app. All 776 assets match both the Xcode build and Simulator installation, SHA-256 `2a7526ef997862c38d66d5a62c5260a5bd2c1f25c56815248854ebc452d61973`. The isolated comparison harness is outside the app. No physical phone, push, deployment, Render, Vercel or App Store change.

### Final verification after cleanup

Merged `job/dead-code-1214` at `9bbc8a56` onto `b2c4fda6` as `a2aa1091`. The merge includes `541c0d3b`. The shared Hold session module and chat types are unchanged from the candidate. Git merged TarotRoomFlow automatically and retained the accessible current-page label.

All 2,542 app tests across 218 files passed. The count fell by four because the cleanup removed two tests each for the retired DailyPullCard and readingDays modules. Both type checks, 55 script checks, 407 in-process API tests, six verifier checks, eight production artifact checks, 15 offline database checks, mobile and production API builds, and iOS sync passed. The relaxed run skipped 65 PostgreSQL tests and used in-process transport for socket suites. This merge did not change the API or database.

Xcode rebuilt and launched the original App scheme on iPhone 18 Pro Simulator, iOS 27.2. The installed executable and debug library match the build product. All 776 assets match the mobile build in both the Xcode product and installed Simulator app, SHA-256 `8bb94402dde8869a757c4209681e730bf9d969507a62783598236ade9b0556ac`. No physical device, push, deployment, Render, Vercel or App Store change.
