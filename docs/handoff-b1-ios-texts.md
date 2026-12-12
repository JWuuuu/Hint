# B1 | Hint iOS 1.0 (2)

Ready for Scan App Features to review on `job/b1-ios-texts-1212` in `hint-b1-ios-texts`. Local only. No merge, push, deployment, install or upload.

## Commits

| Commit | Scope |
| --- | --- |
| `322dd3656e8d9542f0a446554bd24bece9c724f5` | Starting tip of `candidate/hint-iphone-2026-12-11` |
| `1b17a815bfd9cf8743d6b67e2c7fdeba9c5b262f` | Permission copy, privacy manifest, build number and preflight tests |

This handoff follows in a documentation-only commit. Both Debug and Release use build 2, up from 1. Marketing version stays 1.0. No UI, artwork, native behavior or data flows changed.

## Permission prompts

The Info.plist fallback matches English. The App target includes English, Simplified Chinese, Spanish, Japanese and Korean InfoPlist.strings.

| Usage key | What triggers it |
| --- | --- |
| `NSCameraUsageDescription` | Take Photo in the Profile image picker. The profile picture stays on the device. |
| `NSMicrophoneUsageDescription` | Voice input through the native recorder or the recorded speech fallback. Audio can leave the device for transcription. |
| `NSSpeechRecognitionUsageDescription` | Apple speech recognition for spoken questions. Voice chat can send after a pause, so the prompt avoids promising a review step. |
| `NSPhotoLibraryAddUsageDescription` | Save image on a receipt. The plugin requests only `.addOnly`. Selecting an existing portrait uses the system picker. |

No full library or device location request was found. The preflight checks the current picker and microphone paths, Swift authorization calls and additional usage keys. Recheck the inventory when adding plugins or changing how the bundled interface requests access.

## Export and privacy decisions

Kept `ITSAppUsesNonExemptEncryption` false. The mobile client uses system HTTPS, Keychain, UUIDs and platform random bytes. Capacitor 8.5.3 uses CommonCrypto SHA-256 for its app UUID. No bundled cipher, custom encryption or separate TLS implementation surfaced in the app sources, linked package sources or mobile JavaScript.

The shared manifest retains `C617.1` for app-container file timestamps in Capacitor Filesystem and IONFilesystemLib 1.1.4. Receipt sharing uses Directory.Cache. `CA92.1` covers UserDefaults for the Debug-only StoreKit pending date. The voice meter uses CACurrentMediaTime for elapsed intervals. No direct mach_absolute_time, systemUptime, free disk space or active keyboard enumeration call surfaced.

All seven data types are linked to the reader or device for app functionality. Tracking is off. There are no tracking domains.

| Data | Evidence and purpose |
| --- | --- |
| Name, Other User Content | Profile, birth details, questions, readings, journals and Together inputs. Profile and reading content also personalize the experience. |
| Precise Location | BirthProfileForm accepts editable coordinates that useProfile can sync for personalized charts. This is a conservative classification of the entered birthplace. Hint never requests GPS access. |
| User ID, Device ID | Server owner and installation credentials protect saved data and recovery. |
| Audio Data | When native recognition is unavailable, recordedSpeech can post audio to the authenticated transcription route. Declared conservatively pending confirmation of provider retention. |
| Product Interaction | Daily receipts store the feature, openedAt and lastSeenAt to keep the same letter available. This branch adds no analytics collector. |

## Verification

Node 24.23.0 and pnpm 11.5.0. Dependencies came from an offline frozen install. No configuration values were committed.

| Check | Result |
| --- | --- |
| `pnpm run typecheck` | Passed for shared libraries, app and API |
| `pnpm --filter @workspace/hint run check:ios:source` | Passed. macOS plutil validated syntax and the target resource references. |
| `node --test scripts/{ios-permissions,ios-build-config,release-config}.test.mjs` in artifacts/hint | 16 passed. The static command passed on a valid copy and failed on a blank Korean prompt and a detached translation. Tests also remove each fallback key. |
| Focused Vitest run | 133 passed across 9 files covering recognition, finalization, fallback, recording, profile pictures, consent, consent copy, privacy text and receipt sharing |
| `pnpm run mobile:build` | Passed using the candidate's public mobile configuration, read only. Rollup warned about dependency annotations and large chunks. |
| Parsed plist and project values, then ran `git diff --check` | 20 localized strings, 4 fallbacks, 2 build configurations, false export flag, 7 data types and 2 reason pairs passed. Diff clean. |

Verification stayed headless. The system Git launcher emitted an xcodebuild cache warning with a temporary directory override. No native build, Xcode UI, Simulator, website, browser or computer control was used.

## Still unverified

1. On a fresh iPhone and iPad, check each app language, including first-use timing, legibility and truncation. Try Take Photo, existing photo selection, voice input, and Save image. Deny each prompt, restore it in Settings and retry. Verify the voice fallback and that saving a receipt asks for add-only access.
2. Inspect the signed Release archive for the embedded strings, export flag, version and combined SDK privacy report. Confirm build 2 is available in App Store Connect. No store validation was performed.
3. Confirm the transcription provider's retention settings and review the birthplace classification against the final App Privacy answers. Reconcile any later analytics or permissions changes before submission.
