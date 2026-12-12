# b5 • Settings, help and translations

Local branch `job/b5-settings-copy-1212` started from `candidate/hint-iphone-2026-12-11` at `322dd3656e8d9542f0a446554bd24bece9c724f5`. No merge, push, deployment or device installation.

## Code commits

| Commit | Changes |
| --- | --- |
| `e44d2dc` | Clean up About, Settings, support and legal copy. Show the installed version and build. Test offline navigation and version lookup. |
| `65fff98` | Localize the remaining active app copy and Tarot fallbacks. Strengthen missing translation checks. |

## What changed

About, Privacy, Terms, Support and Disclaimer use the app's bundled routes. Support shows the address offline. Only choosing to write an email hands off to a mail app. Delivery requires a connection. Settings reads the installed version and build through Capacitor. If the native lookup fails, the line stays hidden.

The copy review covered English, Simplified Chinese, Spanish, Japanese and Korean. It included tester access, Profile, History, Daily, room links, Astrology, Together, Dream, Ask, Tarot and recovery messages. Removed references to unavailable features and hid the upcoming rooms switch in the mobile build. Collection and Personalities stay closed. The protected layouts, Tarot selection logic and receipt artwork are unchanged.

For general Tarot readings in languages other than English, the fallback uses the existing localized card text and reflection prompts. It preserves the card identifiers used for validation. It does not translate earlier saved letters, user text, personalized server responses or lettering embedded in artwork.

## Checks run

Ran from `artifacts/hint` with Node 22.22.3.

| Check | Result |
| --- | --- |
| `node ../../node_modules/typescript/bin/tsc --build ../../tsconfig.json` and `npm run typecheck` | Passed, including the launch intro check. |
| `node node_modules/vitest/vitest.mjs run src --maxWorkers=4 --testTimeout=20000` | 2,233 tests passed in 203 files. The test environment reported missing canvas support. |
| `npm run mobile:build` | Passed. Nonblocking warnings covered annotations, a source map and chunk sizes. |
| `node node_modules/@capacitor/cli/bin/capacitor copy ios` and `node scripts/check-native-assets.mjs` | All 763 files in the iOS target matched the mobile build. |
| Copied bundle inspection | Found all five routes, the support address, installed version lookup and 37 help strings in each language. The copied configuration has no remote server URL. |
| `git diff --check` | Passed. |

The offline test opens the real help routes with fetch blocked and verifies zero requests in every language. The version tests mock native success and failure. The translation test compares the union of keys across languages in nine catalogs, checks blank values and literal copy, scans source references, and requires all six Tarot summary and guidance pairs. The sweep found 12 keys previously present only in Chinese. Each main catalog now has 1,320 keys.

## Screen checks still needed

No Xcode, Simulator, browser or device session was used. The mobile build and asset copy do not install an app or compile a native archive.

1. On iPhone and iPad, cold start in airplane mode. From Settings, open each help page, follow the cross-links and return to Settings. Check scrolling, focus, support address visibility and the explicit mail action.
2. Compare the Settings version and build with the installed bundle after the release build number changes. Switch all five languages and check wrapping at large text sizes, especially Spanish and the longer privacy paragraphs.
3. Check tester entry, room links, Ask errors, Together errors and offline Tarot in each language. Check card names, upright and reversed text, spoken labels and the absence of English fallback messages. Automated key checks cannot judge every rendered sentence or live response.

## Merge notes

Reconcile the shared translation tables and Profile and History strings with b4. Preserve accessibility changes from b3 in the Tarot components. The version lookup picks up b1's build number at runtime. Rerun the translation and offline navigation tests after merging.
