# b7 · Mobile script loading

**The entry script fell from 989,202 to 421,181 bytes (57.4%).** The English welcome uses 712,494 bytes of JavaScript including its next-screen preload. All 767 generated files matched the local iOS copy.

## Integration

| Revision | Purpose |
| --- | --- |
| `9a5361fd28fc780947bb0d5d0cb942a67879b81c` | Starting tip of `candidate/hint-iphone-2026-12-11` |
| `92d857b0b630199646c9ccef7787ba86ae96e074` | Mobile language packs, route and printer loading, checks and tests |
| Branch tip | This handoff |

The local branch is `job/b7-script-split-1212` in `hint-b7-script-split`. Scan App Features owns the merge. Nothing was merged, pushed, deployed or installed.

For parallel copy changes, the tables in `src/lib/i18n.tsx` moved intact to `src/lib/i18n/translationCatalog.ts`. The provider now lives in `src/lib/i18n/index.tsx`. Existing imports of `lib/i18n` still work. Merge new strings into the authored tables and rebuild. For receipt changes, the Daily trigger is now in `DailyReceiptButton.tsx` and the actual dialog stays in `ReceiptShareDialog.tsx`. Only trigger rules moved out of the printer stylesheet. The receipt art, Today, Daily and Astrology layouts, and Tarot interaction logic are unchanged.

## First load

These are uncompressed file lengths from two mobile builds using the same settings. Each row counts the union of the indicated scripts and their static imports once. The figures describe the bundle graph. Device I/O, time to first paint and frame rates remain unmeasured.

| English launch scope | Before bytes | After bytes | Reduction |
| --- | ---: | ---: | ---: |
| Entry script | 989,202 | 421,181 | 57.4% |
| Entry and selected language | 989,202 | 533,528 | 46.1% |
| Welcome, including guide, native bridges and tester code | 1,153,904 | 712,494 | 38.3% |
| Welcome including all automatically scheduled code while it stays visible | 2,197,458 | 712,494 | 67.6% |
| Welcome plus Today, excluding speculative room loads | 1,763,062 | 1,286,763 | 27.0% |
| Welcome plus Today and Daily | 1,821,449 | 1,372,085 | 24.7% |

The baseline 600 ms timer started both Tarot and Astrology even while onboarding covered Today. The smaller baseline of 1,153,904 excludes those two requests for a conservative comparison. The after figure includes the 14,264 bytes for the tester form and its shared copy, even if the person skips immediately. Both runs count the native App, Core and Haptics code, the renderer and its texture map. Gzip totals for the conservative welcome comparison are 399,214 and 244,345 bytes, compressing each script separately.

Adding the entry HTML, stylesheets, two preloaded fonts and all 32 guide PNGs to that conservative welcome estimate gives **5,392,844 → 4,949,299 bytes**. Unchanged guide PNGs account for 3,860,848 bytes. This estimate excludes optional resources, native binaries, and API responses.

| Selected language | New pack bytes | Welcome JS before | Welcome JS after |
| --- | ---: | ---: | ---: |
| English | 112,347 | 1,153,904 | 712,494 |
| Simplified Chinese | 110,954 | 1,153,904 | 789,881 |
| Spanish | 117,043 | 1,153,904 | 795,970 |
| Japanese | 131,213 | 1,153,904 | 810,140 |
| Korean | 122,920 | 1,153,904 | 801,847 |

The build emits one central dictionary per language. The four non-English choices share a 78,780-byte lookup from authored English labels to translation keys. Their totals include that lookup. English builds the lookup from its own dictionary. Screen-specific inline copy stays with its screen. The selected pack loads alongside local identity initialization. A change keeps the current screen readable until the requested language is ready. A late completion cannot undo a more recent selection.

## Individual JavaScript files

These rows describe emitted files. Shared imports make the first-load sums above more useful for judging startup.

| Module | Before bytes | After bytes |
| --- | ---: | ---: |
| Today | 88,443 | 88,549 |
| Daily | 50,131 | 50,087 |
| Tarot room | 216,577 | 216,581 |
| Astrology | 43,202 | 43,289 |
| Ask | 20,848 | 20,982 |
| History | 24,944 | 25,038 |
| Profile | 53,142 | 54,334 |
| Guide renderer | 84,141 | 84,141 |
| Mobile guide texture map | 71,213 | 71,213 |
| Receipt dialog and printer | 192,632 | 65,558 |
| Tester form | In entry | 10,325 |

The old receipt chunk also held shared Daily data. Today, Daily and Tarot can now open without the printer. Some code moved into shared dependencies, so the difference between the two receipt files is not a standalone saving. Across every route and language, JavaScript including the PNG worker grew from 2,685,135 to 2,774,934 bytes. The complete generated bundle grew by 76,293 bytes (0.06%), from 121,966,034 to 122,042,327 bytes. The tradeoff is a smaller working set at launch.

## Loading behavior

* The sky and character share the existing deferred renderer. The texture map starts with the sky. The launch timing constants are unchanged.
* After a paint, the welcome warms only the tester code form. Once the greeting leaves, the profile step can prepare Today or the requested room. Today prepares Daily, and Profile prepares Tarot. Pointer and focus intent warm primary destinations, including Astrology. Warming imports code without mounting a room or starting its data requests.
* Warm entries render synchronously. Cold entries keep the shared backdrop and delay the loading label by 350 ms. Slow loads retain feedback and failed routes retain the reload action. Closed rooms and the disabled sign-in preview are excluded from the default mobile output.
* The printer warms when an eligible share control or saved Tarot reading is available. An early tap keeps the reading in place and snapshots the letter. A failed import offers retry. Clearing history or switching profiles during the import invalidates the request. Optional picture decoding is skipped if unavailable.

## Verification

Ran from `artifacts/hint` using Node 24.23.0 and the existing local dependencies. The offline package store lacked an unrelated server package, so commands used the workspace binaries directly.

* `vitest run --maxWorkers=3` passed **2,215 tests in 205 files** with no unhandled errors on the final run. This covers first run, warm and cold routes, preload cancellation, language changes, import failure, receipt continuity and navigation focus. An earlier run exposed missing image decode support. The guard and regression test are included.
* `node scripts/check-launch-intro.mjs`, the API client TypeScript build, `tsc -p tsconfig.json --noEmit` and the strict Vite configuration type check passed.
* `node scripts/check-mobile-chunks.mjs` rebuilt mobile mode, checked deferred modules and printer isolation, imported each emitted language pack in Node and reported startup bytes. It writes no extra manifest to the app.
* Ran the mobile build commands `node scripts/check-mobile-env.mjs mobile` and `vite build --config vite.config.ts --mode mobile`, then `cap sync ios` and `node scripts/check-native-assets.mjs` on both revisions. The starting tip already contained the size job, giving 763 files before and **767 after**. The checker was unchanged. All five tests in `node --test scripts/check-native-assets.test.mjs` passed.
* Final iOS copy SHA-256 is `97311f1c80bfce3c9e7e7bd1a2120d8c0067220ce63f76c02418f5557af01295`. A repeat build matched. The checkout-specific Swift package paths produced by sync were restored. No native project change is included.
* Vite still reported the existing Zod annotation and dropdown source-map warnings. The oversized entry warning is gone. The test DOM reported unavailable canvas drawing, so pixel appearance remains unverified.

## Needs a screen

No browser, Xcode app, Simulator or device interaction was used. No native binary was built or installed.

1. On iPhone and iPad, cold-launch a fresh profile, immediately skip once, then replay through the greeting. Check the opening, sky, character, code screen and return launch for dropped frames, blank frames or a loading label. Repeat with Reduce Motion and in both themes.
2. Open Today, Daily, Tarot, Astrology, Ask, History and Profile immediately and after idle time. Check rapid switching, back navigation, room departure focus and a direct link. Confirm Tarot selection, spread and reveal continuity.
3. Switch among all five languages rapidly and relaunch offline. Check for a wrong-language frame, stale text or a reset of an in-progress reading.
4. Tap Share immediately on a newly opened Daily letter and a saved Tarot reading. Check the printer, Skip, close, replay, saved image and unchanged artwork. Measure launch and animation frame times on hardware before making a smoothness claim.
