# Release configuration · 14 December 2026

**Release configuration 6/10 before, 8/10 after.** Ready for Scan App Features to review and merge. The previous armv7 requirement and static build 2 are fixed. Two local Release archives proved the build number advances. Distribution signing and production checks are outstanding. Do not distribute these archives.

Branch `job/release-config-1214` starts at `49b36378`. Code and tests are in `e65d9904`.

## Local archives

- Verified byte-for-byte copy of build 4 at `hint-release-config/tmp/releases/Hint-1.0-4.xcarchive` (129 MiB). Keep this copy outside Git.
- Xcode Organizer holds both originals under `~/Library/Developer/Xcode/Archives/2026-12-14/`. The 9:11 AM HintRelease archive is 1.0 (3), the 9:12 AM archive is 1.0 (4), and the Debug Simulator build stayed at 2. The archive and app plists agree in each case.
- The command sandbox blocked Swift package manifest evaluation. Xcode built a local project copy in `tmp/ReleaseCheck` with the same app sources and archive phase, a distinct project and scheme name, cached local package paths, an isolated build counter, the public Associated Domain setting and signing disabled. Both archives used the generic iOS destination. No physical device was selected.
- Both archives contain `com.mydailyhint.app`, arm64 only, minimum OS 16.4, iPhone and iPad families, launch storyboard, iPad rotations, all 20 localized purpose strings in five languages and `ITSAppUsesNonExemptEncryption=false`. No test purchase file, debug purchase plugin or environment file shipped. Neither archive has an embedded provisioning profile. Strict signature verification reports both apps unsigned as expected.
- The app, Capacitor and Cordova binaries each match their dSYM UUID. The app UUID is `36FA6653-FD90-3BF0-A860-941A227EFE2E`. App SHA-256 is `5312c51703ed944d14f41be45414990e7cb0c696cf1fc43604b92fe0543caa75`. App dSYM binary SHA-256 is `78d08d990c71b7f4338ece62f86c65203b3c6e25e3866ea3bebb41baa8a9af99`.
- Reviewed the [Xcode Organizer privacy report for build 4](release/privacy-build-4.pdf). All seven draft types match. All declare linking and App Functionality, none declare tracking. Only Name, Precise Location and Other User Content also declare Product Personalization. Capacitor and Cordova declare no additional collection or tracking. The app declares file timestamps `C617.1` and UserDefaults `CA92.1`. The PDF SHA-256 is `9511831111b1715c6d4eed832b9e7863d9d9abb99470df219eefb44e902e4cd4`.
- Build logs flagged a redundant pragma in the crash marker header, an unused response type in Filesystem, an optional string conversion in the App plugin and skipped metadata extraction with no AppIntents dependency. Recheck warnings on the integrated signed archive.

## Archive numbering

[The iOS target](../artifacts/hint/ios/App/App.xcodeproj/project.pbxproj) now requires arm64. [The build phase](../artifacts/hint/ios/App/archive-info.py) reserves a build while generating a derived plist, before signing. Release device archives advance beyond the source floor of 2 and the previous local reservation. Debug, Simulator and ordinary Release builds leave the sequence alone. The tracked Info.plist remains unchanged during archiving. There is no UI or layout change.

The normal counter is `~/Library/Developer/Xcode/HintArchiveBuilds/com.mydailyhint.app`. A lock serializes concurrent local reservations. A failed archive may leave a gap. Check App Store Connect and CI first. For the next real archive pass a centrally reserved integer above 4 and all current reservations as `HINT_ARCHIVE_BUILD_NUMBER`, per the [TestFlight checklist](release/testflight-checklist.md). A duplicate or stale reservation stops the build. Never assume this rehearsal reserved a number with Apple.

## Offline checklist

| Step | Evidence |
| --- | --- |
| Source and dependencies | Clean commit check passed. Node 24.23.0, pnpm 11.5.0, Xcode 27.2 (27B52), iOS SDK 27.2. Frozen offline install reused 564 packages. Shared libraries and app type checks passed. |
| Configuration | Used the candidate's five public mobile settings. The API is `https://api.mydailyhint.com`, public base `https://www.mydailyhint.com`, download path `/download`, domain `www.mydailyhint.com` and configured prefix `6KG75NA257`. No build flags enabled optional rooms, tester accounts, recovery, price study or beta report. Server, signing and routing remain separate checks. |
| Build | Mobile bundle, Capacitor sync, iOS preflight and native asset comparison passed. No tracked drift from sync. The 776 bundled files have aggregate SHA-256 `d67d0f0abb524ff1a73796a7af75c83c17e575e0150022c78ab6b94be2e84c56`. The 1024 × 1024 app icon has no alpha channel. |
| Regression checks | 34 release tests passed, including [archive tests](../artifacts/hint/scripts/ios-archive.test.mjs) for repeat builds, concurrency, corrupt state and duplicates. All 202 focused app tests in 17 suites passed, including version display, privacy, local profile photo handling, report redaction, voice, receipt sharing, invitations, consent and reminders. DOM tests do not establish native rendering. |
| Metadata | Reviewed the [review notes](release/app-review-notes.md), [reviewer instructions](release/reviewer-tester-code.md), [tester notes](release/testflight-what-to-test.md) and [welcome](release/tester-welcome.md). Source includes privacy, about and contact routes. The beta description and support email remain drafts. For this build ask testers to confirm the build number in Settings and that saved letters remain after updating in place. |
| Privacy | Checked the [server inventory](../artifacts/api-server/docs/testflight-access.md#data-inventory-and-deletion-boundaries) against the [draft answers](release/testflight-checklist.md#draft-app-privacy-answers). Profile images stay in local storage. Receipt saving asks for add-only Photos access. Notifications are scheduled locally. Copying a redacted report requires user action. Apple speech can use a transcription fallback when permissions allow it. Recheck retention, recipients, diagnostics and hosting logs before submitting privacy answers. |

## Still required for TestFlight

- Verify the deployed API identity and migration 10/10, the public privacy and support destinations, and live link handling after the separate website release. Do not distribute this candidate against an older Daily write contract.
- Confirm the team, app record, permissions, agreements, available build, reviewer contact and active invitation in the intended environment. Confirm the support inbox is monitored and reconcile export compliance and the privacy answers against the signed build and actual vendor retention.
- Rebuild the reviewed integration with distribution signing and Associated Domains. Match the signed application identifier, team, prefix and provisioning profile. Check any new SDK privacy manifests and warnings. Do not change the reserved build during distribution.
- Review [native evidence](integration-log-1212.md) for both device families. Physical clean installs, in-place updates, VoiceOver, large text, keyboard, permission recovery, iPad rotation, reminder delivery, offline handling and yesterday's note isolation still need acceptance on the final signed build.

No signing account changes, hosted service checks, physical device operations, upload, distribution, tester invitations, deployment, push or merge.
