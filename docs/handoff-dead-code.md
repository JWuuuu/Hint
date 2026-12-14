# Dead code cleanup

**Maintainability 6.5/10 → 8/10.** The duplicate Today panels, Tarot composer and retired Hold flow are gone. This score covers the requested cleanup and regression checks.

**HOLD for Scan App Features.** The strict screenshot check has not passed. This supersedes the preliminary SE-only status. The branch is `job/dead-code-1214` from `49b36378`. Keep the restoration in `541c0d3b` together with the earlier cleanup. It reverses the change in `3f475a58`. The final Hold hook and chat types match the candidate byte for byte. The unresolved pairs are Tarot in both SE themes, Today in both Pro Max themes, and light mode Astrology and Tarot on Pro Max. No physical phone or release action is needed.

## Changes

| Area | Work | Commits |
| --- | --- | --- |
| Hold | Removed 13 files in the old setup, ritual, spread and chat flow. Refreshed a stale comment in Ask. | `ea6debe8` |
| Sky Deck and chart previews | Removed 28 files in the disconnected provider, mock data, copy and card chains. | `2b558e11`, `b279aab0` |
| Navigation, profile and Today | Removed 15 unused files including BottomNav, AccountAccessPanel and EmotionalWeatherCard. | `215bd781`, `416d6f8e`, `1bade5c0` |
| Route exports | Removed four unused index files. Active routes import their modules directly. | `9ade3699` |
| Test-only code | Removed DailyPullCard, CardChrome, readingDays, two dedicated test files and PersonalSignalSeal. Removed the obsolete seal mock from the compatibility test. | `3b04ada6`, `892026cb`, `2b558e11` |
| Unrendered controls | Removed Composer, DailyHintSection, RitualStreakPanel and private helpers. Removed unused state and the ritual subscription. FeedCards, its private feedCopy and SkyEvidence lost their only imports here. | `e621a9d2`, `1bade5c0`, `b4ae7f69` |
| Styling | Removed the retired screens’ exclusive selectors and animation. Shared controls retain their active styles. | `54309670` |

The final diff removes 69 files and 14,100 net lines. `HomeDashboard.tsx` dropped from 4,041 to 1,921 lines. Today, Daily and Astrology keep their existing centre layouts. The active Tarot arc, spread and selection code and receipt art are unchanged.

The source check followed static, dynamic and type imports from `src/main.tsx`, then checked references from tests, scripts, HTML and worker URLs. Of 537 remaining TypeScript and JavaScript files, 311 belong to the app import graph, 217 are tests and nine have separate roles. Those nine cover the six development motion files, QR type declaration, PNG worker and its encoder. The shared Hold components, live chart clients and birth chart code, translation catalogue and HTML entry points match the candidate.

## Verification

* The final app suite passed **2,492 tests in 217 files**. The two retired test files account for four fewer tests. Script tests passed **47/47**. TypeScript, launch intro validation, static iOS release checks and `git diff --check` passed. The test environment warns about missing canvas drawing support.
* Both local mobile builds produced 776 files. Total JavaScript fell from 2,830,675 to 2,830,300 bytes and CSS from 548,452 to 505,366 bytes. These are raw sizes. The main benefit is simpler source.
* Run from `artifacts/hint` with workspace dependencies and the API client built.

```sh
node node_modules/vitest/vitest.mjs run --maxWorkers=2
node --test --test-concurrency=2 scripts/*.test.mjs
node ../../node_modules/typescript/bin/tsc -p tsconfig.json --noEmit
node scripts/check-launch-intro.mjs
node scripts/check-ios-release.mjs --static
VITE_API_BASE_URL=https://api.invalid VITE_HINT_PUBLIC_URL=https://hint.invalid \
  VITE_HINT_DOWNLOAD_URL=https://hint.invalid/download \
  node node_modules/vite/bin/vite.js build --mode mobile
```

## Simulator comparison

A temporary, isolated XCUITest target loaded the two mobile builds in the same iOS app shell. Each launch used a fixed date, reader, random seed, local session and offline responses. Reduce Motion was on. Each capture records the full app window after the route and fonts loaded. The temporary project is outside the shipping target. The two entries were `index-D26FTxVq.js` (candidate) and `index-BI_o6-xm.js` (cleanup). The UI test checks that each route was captured. The separate image comparison determines visual acceptance.

**18/24 device, theme and screen combinations produced a byte-identical aligned pair.** No complete 12-pair pass matched on either Simulator. All 144 pairs across six repeat passes on both devices had identical element positions and dimensions. Of these, 57 pairs also matched pixel for pixel. I reviewed the linked screenshots and saw no change to the settled layout.

The first iPhone 18 Pro Max [candidate capture](dead-code/dock/before-light-today.png) showed the Today mascot and Ask label 28 points lower than the [same candidate on repeat](dead-code/dock/before-light-p1-today.png) and the [cleanup capture](dead-code/dock/after-light-today.png). The mascot’s top edge moved from 854.125 to 826.125 points on the unchanged candidate. This is an existing timing issue to check in the dock. No dock or centre layout code was changed.

The Pro Max dark Today R7 pair shows a bright star near the bottom in different positions [before](dead-code/backdrop/before-dark-p7-today.png) and [after](dead-code/backdrop/after-dark-p7-today.png), despite matching element bounds. The backdrop drawing code is unchanged. The fixture fixes the calendar clock, but the backdrop also uses elapsed animation time. A follow-up should synchronize that timing before capture and rerun the exact comparison.

### How to read the results

Each comparison uses the same device, app theme, route, capture method and pass number for the two builds. SE1 and SE2 identify the first two SE runs. MAX1 is the first Pro Max run. R1 through R6 are repeat visits. R7 and higher are focused repeats of screens with no exact match. All window captures are unmodified PNGs, 750 × 1,334 on SE and 1,320 × 2,868 on Pro Max. The comparison used all RGBA values with zero tolerance.

* The [complete measurements](dead-code/attempts.csv) cover 300 window pairs and 24 independent WebKit snapshot pairs. 71 window pairs and 10 WebKit pairs matched exactly. The [same-build SE comparisons](dead-code/se-comparison.csv) show that a repeated capture of the same build varied by up to 3/255.
* I repeated the unresolved screens separately. Of the additional 72 SE pairs, 0 matched exactly. Of the 48 additional Pro Max pairs, 0 matched exactly. Layout bounds matched in 120/120 focused pairs. Pixel differences on those repeats reached 48/255 on SE and 182/255 on Pro Max.
* The [linked frame hashes and pixel counts](dead-code/comparison.csv) report one aligned pair per combination. They use the first byte-identical aligned pass with recorded layout bounds, or the first repeat R1 when none matched. This selection still contains 665 differing pixels, with a maximum channel difference of 2/255. The aggregate results below show how often the complete passes matched. Each before and after pair comes from the same numbered pass.

| Device | Run | Exact pairs of 12 | Layout matches of 12 | Differing pixels | Largest channel difference of 255 |
| --- | --- | --- | --- | --- | --- |
| SE | SE1 | 4 | Unrecorded | 37,974 | 3 |
| SE | SE2 | 4 | 12 | 87 | 2 |
| SE | R1 | 9 | 12 | 37 | 2 |
| SE | R2 | 4 | 12 | 84 | 2 |
| SE | R3 | 6 | 12 | 49,271 | 4 |
| SE | R4 | 5 | 12 | 6,460 | 44 |
| SE | R5 | 5 | 12 | 7,494 | 48 |
| SE | R6 | 4 | 12 | 182 | 2 |
| Pro Max | MAX1 | 6 | 11 | 32,602 | 204 |
| Pro Max | R1 | 4 | 12 | 728 | 2 |
| Pro Max | R2 | 3 | 12 | 3,434 | 2 |
| Pro Max | R3 | 4 | 12 | 909 | 2 |
| Pro Max | R4 | 5 | 12 | 4,580 | 3 |
| Pro Max | R5 | 3 | 12 | 19,027 | 56 |
| Pro Max | R6 | 5 | 12 | 21,433 | 53 |

### iPhone SE (2nd generation)

| Screen | Light | Dark |
| --- | --- | --- |
| Today | [Before](dead-code/se/before-light-today.png) · [After](dead-code/se/after-light-today.png) (SE2) | [Before](dead-code/se/before-dark-today.png) · [After](dead-code/se/after-dark-today.png) (R5) |
| Daily | [Before](dead-code/se/before-light-daily.png) · [After](dead-code/se/after-light-daily.png) (SE2) | [Before](dead-code/se/before-dark-daily.png) · [After](dead-code/se/after-dark-daily.png) (SE2) |
| Profile | [Before](dead-code/se/before-light-profile.png) · [After](dead-code/se/after-light-profile.png) (R1) | [Before](dead-code/se/before-dark-profile.png) · [After](dead-code/se/after-dark-profile.png) (R1) |
| Astrology | [Before](dead-code/se/before-light-astrology.png) · [After](dead-code/se/after-light-astrology.png) (R1) | [Before](dead-code/se/before-dark-astrology.png) · [After](dead-code/se/after-dark-astrology.png) (R1) |
| Ask | [Before](dead-code/se/before-light-ask.png) · [After](dead-code/se/after-light-ask.png) (R1) | [Before](dead-code/se/before-dark-ask.png) · [After](dead-code/se/after-dark-ask.png) (SE2) |
| Tarot question | [Before](dead-code/se/before-light-tarot.png) · [After](dead-code/se/after-light-tarot.png) (R1 · 6 px differ) | [Before](dead-code/se/before-dark-tarot.png) · [After](dead-code/se/after-dark-tarot.png) (R1 · 12 px differ) |

### iPhone 18 Pro Max

| Screen | Light | Dark |
| --- | --- | --- |
| Today | [Before](dead-code/max/before-light-today.png) · [After](dead-code/max/after-light-today.png) (R1 · 557 px differ) | [Before](dead-code/max/before-dark-today.png) · [After](dead-code/max/after-dark-today.png) (R1 · 9 px differ) |
| Daily | [Before](dead-code/max/before-light-daily.png) · [After](dead-code/max/after-light-daily.png) (MAX1) | [Before](dead-code/max/before-dark-daily.png) · [After](dead-code/max/after-dark-daily.png) (MAX1) |
| Profile | [Before](dead-code/max/before-light-profile.png) · [After](dead-code/max/after-light-profile.png) (R3) | [Before](dead-code/max/before-dark-profile.png) · [After](dead-code/max/after-dark-profile.png) (MAX1) |
| Astrology | [Before](dead-code/max/before-light-astrology.png) · [After](dead-code/max/after-light-astrology.png) (R1 · 51 px differ) | [Before](dead-code/max/before-dark-astrology.png) · [After](dead-code/max/after-dark-astrology.png) (MAX1) |
| Ask | [Before](dead-code/max/before-light-ask.png) · [After](dead-code/max/after-light-ask.png) (R2) | [Before](dead-code/max/before-dark-ask.png) · [After](dead-code/max/after-dark-ask.png) (MAX1) |
| Tarot question | [Before](dead-code/max/before-light-tarot.png) · [After](dead-code/max/after-light-tarot.png) (R1 · 30 px differ) | [Before](dead-code/max/before-dark-tarot.png) · [After](dead-code/max/after-dark-tarot.png) (MAX1) |
