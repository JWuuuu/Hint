# Hint TestFlight checklist

**Preparation only.** All boxes start open. Archive, upload, beta review and invitations are separate decisions. Keep App Store publication out of this beta.

## Reserve a build

- [ ] Complete the [Render release checks](render-migration-10.md#4-require-1010-and-the-correct-api) including the public 10/10 result. Record the full reviewed commit, public API origin and exact API artifact hash. Hold the build if older Daily notes can reach a server that ignores `historyDate`.
- [ ] In App Store Connect, confirm the team and the **iOS** record for **Hint**, bundle ID `com.mydailyhint.app`. If absent, the owner must confirm the available name, primary language, registered bundle ID, unique SKU and user access before creating a record. Check roles and agreements.
- [ ] Check TestFlight › iOS builds, pending uploads, CI and reservations for version 1.0. The [project](../../artifacts/hint/ios/App/App.xcodeproj/project.pbxproj) uses 2 as the build floor. Check the local counter at `$HOME/Library/Developer/Xcode/HintArchiveBuilds/com.mydailyhint.app` if present. Reserve an integer above all of those values. Check with the owner if this version train has closed.
- [ ] Record version, reserved build, owner and commit together. Pass the reservation as `HINT_ARCHIVE_BUILD_NUMBER` below. Disable automatic build-number changes during distribution. Recheck the actual processed version and build before assigning any group.

[The archive phase](../../artifacts/hint/ios/App/archive-info.py) assigns the next build automatically for Product › Archive. It serializes reservations across local checkouts and writes the new number to a derived Info.plist before signing. A failed archive can consume a number. Normal builds and Simulator runs leave the counter unchanged. For another Mac or CI, use a centrally reserved number. The local counter cannot see other machines or App Store Connect.

- [ ] Use a Mac with Node 24, pnpm 11.5.0 and full Xcode meeting [Apple's upload minimum](https://developer.apple.com/support/upcoming-requirements/requirement-20260428a) (Xcode 26 or newer and iOS 26 SDK or newer). The app retains an iOS/iPadOS 16.4 deployment target and supports iPhone and iPad. Confirm signing access, provisioning and Associated Domains for this app ID.

## Build the bundled iOS app

Use a clean reviewed checkout. Supply the ignored [mobile configuration](../../artifacts/hint/.env.mobile.example) at `artifacts/hint/.env.mobile`. The example values intentionally fail. Keep API keys, invitation codes and database credentials out of mobile settings.

| Setting | Value to verify |
| --- | --- |
| `VITE_API_BASE_URL` | Exact approved HTTPS API origin, without `/api` or a trailing slash |
| `VITE_HINT_PUBLIC_URL` | Approved public base before `/app` |
| `VITE_HINT_DOWNLOAD_URL` | Same origin as the public base, ending in `/download` |
| `HINT_ASSOCIATED_DOMAIN` | Public hostname only. Pass it to Xcode for [Hint.entitlements](../../artifacts/hint/ios/App/App/Hint.entitlements). |
| `HINT_APPLE_TEAM_ID` | Ten-character **App ID prefix**. Check it against the signed identifier. The signing team ID can differ. |
| `BASE_PATH` | `/` for this bundled build |
| Optional flags | Keep `VITE_HINT_RECOVERY`, `VITE_HINT_PRICE_STUDY`, `VITE_HINT_SHOW_PROFILE_ACCESS`, `VITE_HINT_SHOW_CLOSED_ROOMS` and `VITE_HINT_SHOW_TESTER_ACCOUNT` unset or `0` for the standard beta. Confirm the intended local report setting. No live purchases or automatic analytics collector. |

Use a fresh Bash session at the checkout root. Set and export `REVIEWED_SHA`, `API_ORIGIN`, `SIGNING_TEAM`, `BUILD_NUMBER` and `ARCHIVE_ROOT` from the release record. Use an existing protected archive directory outside Git. Stop on an error. The build checks the actual environment, including any overrides.

```bash
set -euo pipefail
: "${REVIEWED_SHA:?}" "${API_ORIGIN:?}" "${SIGNING_TEAM:?}" "${BUILD_NUMBER:?}" "${ARCHIVE_ROOT:?}"
[[ "$BUILD_NUMBER" =~ ^[1-9][0-9]*$ ]] && test "$BUILD_NUMBER" -gt 2 || exit 1
node -v | grep '^v24\.'
test "$(pnpm -v)" = 11.5.0
xcodebuild -version
xcrun --sdk iphoneos --show-sdk-version
node artifacts/hint/scripts/check-iphone-candidate.mjs "$REVIEWED_SHA"
pnpm install --frozen-lockfile
pnpm run typecheck:libs
pnpm run typecheck:web
cd artifacts/hint
node scripts/check-ios-release.mjs --static
node scripts/check-mobile-env.mjs mobile
domain=$(node --input-type=module <<'JS'
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parseEnv } from "node:util";
import { loadEnv } from "vite";
import { resolveIosAssociatedDomain } from "./scripts/ios-build-config.mjs";
const file = parseEnv(readFileSync(".env.mobile", "utf8"));
const env = { ...loadEnv("mobile", process.cwd(), ""), ...process.env };
for (const key of ["VITE_API_BASE_URL", "VITE_HINT_PUBLIC_URL", "VITE_HINT_DOWNLOAD_URL",
  "HINT_ASSOCIATED_DOMAIN", "HINT_APPLE_TEAM_ID"]) assert.equal(env[key], file[key], key);
assert.equal(env.VITE_API_BASE_URL, process.env.API_ORIGIN);
assert.equal(new URL(env.VITE_API_BASE_URL).origin, env.VITE_API_BASE_URL);
assert.equal(env.BASE_PATH ?? "/", "/");
for (const flag of ["RECOVERY", "PRICE_STUDY", "SHOW_PROFILE_ACCESS", "SHOW_CLOSED_ROOMS",
  "SHOW_TESTER_ACCOUNT"]) assert.notEqual(env["VITE_HINT_" + flag], "1", flag);
console.log(resolveIosAssociatedDomain(process.cwd()));
JS
)
node scripts/check-mobile-service.mjs --live
pnpm run mobile:ios:check
node scripts/check-iphone-candidate.mjs "$REVIEWED_SHA"
```

- [ ] Require successful source and service checks. `mobile:ios:check` builds the bundled interface, syncs iOS, compares assets, builds unsigned Debug for Simulator and compares its packaged files. Save the output hash. Resolve any tracked change caused by sync through review before archiving. Preserve these assets through archive.
- [ ] Verify the approved native test record on both device families, including large text, VoiceOver, Reduce Motion, iPad rotation, keyboard, backgrounding and offline retry. The unsigned Simulator build alone does not demonstrate these interactions.

## Archive and inspect

Run in the same session from `artifacts/hint`. Confirm the selected team has provisioning access. Use the [App scheme](../../artifacts/hint/ios/App/App.xcodeproj/xcshareddata/xcschemes/App.xcscheme), Release and a generic iOS **device** destination. Leave the local StoreKit test scheme out.

```bash
archive="$ARCHIVE_ROOT/Hint-1.0-$BUILD_NUMBER.xcarchive"
test ! -e "$archive"
xcodebuild -project ios/App/App.xcodeproj -scheme App -configuration Release \
  -destination 'generic/platform=iOS' -archivePath "$archive" \
  DEVELOPMENT_TEAM="$SIGNING_TEAM" HINT_ASSOCIATED_DOMAIN="$domain" \
  HINT_ARCHIVE_BUILD_NUMBER="$BUILD_NUMBER" archive
app="$archive/Products/Applications/App.app"
codesign --verify --strict "$app"
codesign -d --entitlements - "$app"
plutil -lint "$app/PrivacyInfo.xcprivacy"
test "$(plutil -extract CFBundleIdentifier raw -o - "$app/Info.plist")" = com.mydailyhint.app
test "$(plutil -extract CFBundleShortVersionString raw -o - "$app/Info.plist")" = 1.0
test "$(plutil -extract CFBundleVersion raw -o - "$app/Info.plist")" = "$BUILD_NUMBER"
test "$(plutil -extract ApplicationProperties.CFBundleVersion raw -o - "$archive/Info.plist")" = "$BUILD_NUMBER"
test "$(plutil -extract UIRequiredDeviceCapabilities.0 raw -o - "$app/Info.plist")" = arm64
test "$(xcrun lipo -archs "$app/App")" = arm64
node scripts/check-native-assets.mjs dist/public "$app/public"
```

- [ ] Require the same asset hash. In the signed entitlements, match `application-identifier` to the verified prefix plus `.com.mydailyhint.app`, team identifier to the signing team and associated domains to `applinks:` plus the approved hostname. Check the Release bundle has the intended API, built-in interface, localized purpose descriptions and no test purchase configuration.
- [ ] Open that archive in Xcode Organizer. Generate the privacy report and reconcile every bundled SDK. Retain the archive, dSYMs, hashes and signing summary privately. Verify distribution signing, profile and entitlements again at validation and upload. Stop on mismatches, unexplained warnings or a required signing change.

## App Store Connect fields

| Destination | Draft or action |
| --- | --- |
| TestFlight › Additional › Test Information | Select each supported beta language. Check the invitation preview and the screenshots and category it may inherit. |
| Beta App Description | Hint is a private daily reflection journal. Open a letter, add a note and explore a Tarot question. Readings are for reflection and entertainment. Use the Hint tester code sent separately. Update in place to keep saved letters. |
| Feedback Email | `mydailyhint@gmail.com` after confirming that the inbox is monitored. |
| Privacy Policy URL, Marketing URL, Support URL | Obtain approved, accessible HTTPS destinations. The [source routes](../../artifacts/hint/src/App.tsx) suggest the public base plus `/privacy`, `/about` and `/contact` respectively. Verify them independently before use. Supply optional marketing details only if approved. |
| Beta App Review Information | Enter the actual contact's first name, last name, phone and email. Under Sign-In Information, disclose that connected readings require an invitation. There is no username or password. Do not invent credentials. Give the reviewer complete access via the private review notes. |
| Review Notes | Follow [reviewer code issuance and verification](reviewer-tester-code.md). Use a dedicated active invitation with spare devices. Copy one language from [App Review notes](app-review-notes.md) and replace `{{REVIEWER_CODE}}` in the private field only. Verify the exact submitted build's labels and paths first. |
| Build › What to Test | Use the [English or Simplified Chinese tester notes](testflight-what-to-test.md). Include the specific change to test for this build. Keep private access codes out of public fields. |
| Export compliance | [Info.plist](../../artifacts/hint/ios/App/App/Info.plist) declares `ITSAppUsesNonExemptEncryption=false`. Confirm system HTTPS, Keychain and embedded libraries against [Apple's questions](https://developer.apple.com/help/app-store-connect/manage-app-information/determine-and-upload-app-encryption-documentation/). Resolve Missing Compliance before testing. |
| Later App Store listing | Check category, age rating, content rights, description, keywords, iPhone and iPad screenshots, support details, review information and release controls separately. Do not submit a store version during beta setup. |

## Draft App Privacy answers

The [current native manifest](../../artifacts/hint/ios/App/App/PrivacyInfo.xcprivacy) answers **Yes** to data collection, **Yes** to linking each type to the user and **No** to tracking for all seven. Its tracking domains list is empty. These are draft answers for this candidate. Publishing changes to App Privacy is a separate action.

| Apple data type | Purpose | Hint use |
| --- | --- | --- |
| Name | App Functionality, Product Personalization | Profile display name |
| User ID | App Functionality | Server owner identifier |
| Device ID | App Functionality | Installation and access identifiers |
| Other User Content | App Functionality, Product Personalization | Birth details, shared chart inputs, questions, readings and journal entries |
| Precise Location | App Functionality, Product Personalization | User-entered birth coordinates, without GPS access |
| Audio Data | App Functionality | Optional fallback transcription |
| Product Interaction | App Functionality | Letter opening and return timestamps |

- [ ] Compare this table with the signed privacy report, [server inventory](../../artifacts/api-server/docs/testflight-access.md#data-inventory-and-deletion-boundaries), consent, policy and actual vendor retention. Review AI text and speech, chart processing, IP and quota logs, support mail, any tester reporting and crash or diagnostic recipients. Reconcile any additional types, linking or purposes before approval.
- [ ] Check file timestamp reason `C617.1` and UserDefaults reason `CA92.1` against the archive. Confirm profile photos stay local, saving receipts is add-only, reminders are local and any copied report requires user action. Confirm Apple speech and fallback audio behavior. Review all SDKs and verify the released build's actual data flows before relying on an on-device or real-time exception.
- [ ] In App Privacy, check the privacy policy link and any optional privacy choices link. Review the product page preview against [Apple's privacy definitions](https://developer.apple.com/app-store/app-privacy-details/). Keep drafts separate from [publishing](https://developer.apple.com/help/app-store-connect/manage-app-information/manage-app-privacy/).

## Upload and test only after approval

- [ ] Check automatic distribution and notifications on existing groups **before** upload. In Organizer validate the correct archive. Choose Distribute App › App Store Connect for a build intended for possible external testing. Avoid TestFlight Internal Only for that path. Confirm upload options preserve the reserved build. Upload only with release approval.
- [ ] Wait for processing. Match account, app, platform, 1.0, build number and export status. Resolve warnings. Add only the intended internal group. Use the processed build for the signed tests below.
- [ ] On iPhone and iPad, use a clean test install and an in-place update over a seeded installation. Try an invalid code once, correct it, test consent refusal and acceptance, and confirm a returning installation keeps previous letters after update and relaunch.
- [ ] On both devices, open Today twice, edit yesterday in Daily, check today's note is unchanged, relaunch, finish Tarot with a follow-up, reopen History, try voice denial and recovery, cancel Share and deny saving to Photos. Confirm support and privacy access, network retry without duplicates and no unexpected purchase prompt.
- [ ] Record build, hardware, OS, language, UTC time, results and redacted failures. Stop for data loss, duplicate or misplaced notes, access failures, crashes or a public API identity mismatch.
- [ ] After internal acceptance, create a private external group only if separately approved. Add the exact build, check What to Test and submit for TestFlight App Review when required. Wait for approval before inviting testers. Send [the welcome instructions](tester-welcome.md) and provide each Hint code separately. Confirm reviewer and tester capacity. No public invitation link by default.

## Stop or replace a build

Pause invitations and group distribution. If necessary and authorized, select TestFlight › Builds › iOS › affected build › **Expire Build** to prevent new installations. Existing clients can still matter for API compatibility. Preserve installed data and issue a tested higher-numbered replacement as an in-place update. Never tell testers to delete Hint to recover. For server failures use the [Render rollback procedure](render-migration-10.md#rollback).

[Apple uploads](https://developer.apple.com/help/app-store-connect/manage-builds/upload-builds/) · [Test information](https://developer.apple.com/help/app-store-connect/test-a-beta-version/provide-test-information/) · [External testing](https://developer.apple.com/help/app-store-connect/test-a-beta-version/invite-external-testers/) · [Expire a build](https://developer.apple.com/help/app-store-connect/test-a-beta-version/stop-testing-a-build/)
