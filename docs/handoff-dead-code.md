# Dead code cleanup

**Maintainability 6.5/10 → 8.5/10.** The duplicate Today panels, Tarot composer and retired Hold flow are gone. This score covers the requested cleanup and regression checks. It does not rate the visual design.

**Scan App Features** can merge the complete branch `job/dead-code-1214` from `49b36378`. Keep the restoration in `541c0d3b` together with the earlier cleanup. It reverses the change in `3f475a58`. The final Hold hook and chat types match the candidate byte for byte. No release action or physical phone is required for this change.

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

A temporary, isolated XCUITest target loaded the two mobile builds in the same iOS app shell. Each launch used a fixed date, reader, random seed, local session and offline responses. Reduce Motion was on. Each capture records the full app window after the route and fonts loaded. The fixture is absent from the shipping app.

On iPhone SE, both executions passed. I reviewed all 12 screen and theme pairs and saw no visible change. The second pass recorded the position and dimensions of every nonzero element under the app root. **All 2,108 element bounds matched exactly.**

Four of 12 PNG pairs were byte-identical. In the full set, 87 of 12,006,000 pixels differed by at most two channel values out of 255. Repeat captures of the same builds differed by up to three. The links below point to unmodified window captures from the second pass. See [pixel counts and bounds hashes](dead-code/comparison.csv) and the [same-build repeat comparison](dead-code/se-comparison.csv). This check covers the six displayed routes in both themes in English, with local sample data.

### iPhone SE (2nd generation)

| Screen | Light | Dark |
| --- | --- | --- |
| Today | [Before](dead-code/se/before-light-today.png) · [After](dead-code/se/after-light-today.png) | [Before](dead-code/se/before-dark-today.png) · [After](dead-code/se/after-dark-today.png) |
| Daily | [Before](dead-code/se/before-light-daily.png) · [After](dead-code/se/after-light-daily.png) | [Before](dead-code/se/before-dark-daily.png) · [After](dead-code/se/after-dark-daily.png) |
| Profile | [Before](dead-code/se/before-light-profile.png) · [After](dead-code/se/after-light-profile.png) | [Before](dead-code/se/before-dark-profile.png) · [After](dead-code/se/after-dark-profile.png) |
| Astrology | [Before](dead-code/se/before-light-astrology.png) · [After](dead-code/se/after-light-astrology.png) | [Before](dead-code/se/before-dark-astrology.png) · [After](dead-code/se/after-dark-astrology.png) |
| Ask | [Before](dead-code/se/before-light-ask.png) · [After](dead-code/se/after-light-ask.png) | [Before](dead-code/se/before-dark-ask.png) · [After](dead-code/se/after-dark-ask.png) |
| Tarot question | [Before](dead-code/se/before-light-tarot.png) · [After](dead-code/se/after-light-tarot.png) | [Before](dead-code/se/before-dark-tarot.png) · [After](dead-code/se/after-dark-tarot.png) |
