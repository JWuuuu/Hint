HOLD: needs Jack's approval before merge

# Tarot room and reading header

| Revision | Local value |
| --- | --- |
| Base | `293f31fdcbe172d441f6082248ef976d49781bdc` on `candidate/hint-iphone-2026-12-11` |
| Fix, tests and screenshots | `1bb1f3bf823e658286fea7cd33896639f99f4113` on `job/overlap-1212` |
| Checkout | `hint-overlap` |

No merge, push, deployment or physical phone installation. The handoff is a separate documentation commit.

## Changed files

* `artifacts/hint/src/components/mascot/HintGuide.test.tsx`
* `artifacts/hint/src/components/mascot/HintGuide.tsx`
* `artifacts/hint/src/modules/tarot/components/TarotHintReadingChat.tsx`
* `artifacts/hint/src/modules/tarot/components/TarotRoomFlow.component.test.tsx`
* `artifacts/hint/src/modules/tarot/components/TarotRoomFlow.tsx`
* `artifacts/hint/src/modules/tarot/components/spread-recommendation.css`
* `artifacts/hint/src/modules/tarot/components/tarot-room-theme.css`
* `docs/overlap/{before,after}/{iphone-18-pro,iphone-se}/*.jpg` contains 80 full-dimension captures.
* `docs/handoff-overlap.md` records the results and links to each pair.

## What changed

The back arrow, Home and TAROT ROOM now set the height of their own row whenever StepShell is on screen. Scrolling begins 4 pt below that row. An 8 pt fade reveals the existing room surface. The guide uses the same edge and follows the title on the right. The spread recommendation now uses the shared offset once. Shuffle and cut keep their full frame.

The reading header keeps its height. Hint occupies a 56 × 56 pt slot with 8 pt above and below, measured from the safe area to the inside of the border. The slot and title share a centre line with 8 pt between them. Home and the menu kept their positions and sizes.

No changes to colours, backgrounds, type, mascot artwork or animation, card geometry, selection logic, Today, Daily, Astrology or the receipt.

## Checks

| Check | Result |
| --- | --- |
| App unit and component tests | 2,368 passed in 216 files, including three new regression cases |
| App script tests | 45 passed |
| Shared declarations, app and API | `typecheck:libs`, `typecheck:web` and `typecheck:api` passed |
| Mobile build, Capacitor sync and static iOS preflight | Passed. All 768 iOS assets matched, SHA-256 `4c2732f1e7bcfc560552f545e9afe9b190125ab6d6afdbd6ac86002d3460d2f3` |
| Xcode 27.2, iOS 27.2 Simulator | 40 matched before and after pairs in portrait. Both phones passed the geometry checks in bright and dark. |
| iPad (A16) | Additional portrait check in both themes. Controls ended at 88 pt and the viewport began at 92 pt. The content fit without scrolling at 820 × 1180 pt. |

| Phone | Controls end | Scroll starts | Fade ends | Reading slot | Header divider |
| --- | ---: | ---: | ---: | ---: | ---: |
| iPhone 18 Pro, 402 × 874 pt | 118 | 122 | 130 | 70 to 126 | 134 |
| iPhone SE (2nd generation), 375 × 667 pt | 76 | 80 | 88 | 28 to 84 | 92 |

All positions are in points from the top of the screen. The old scroll box started at zero. At 44 pt of scroll the old mascot covered the room pill. Both new clips stay below the controls. The old reading slot ended 3 pt outside the header on each device. The new slot stays inside in both idle and thinking states.

The screenshots came from an isolated Debug copy of the iOS app with a separate bundle ID, the app shell, the real Tarot components and a synthetic three-card draw. A local pending response held the thinking state. The offline fallback shows the idle state. The test driver opened room settings, supplied a question long enough to scroll and set matching scroll offsets. It saved native app-window captures without the system status icons. The test driver, local Swift package wiring and response stub are excluded from the shipping target. No live service or physical device was used.

The baseline archive was created and verified before editing. It is local at `tmp/overlap/backup/293f31f.tar.gz` with SHA-256 `c5c641afaeeb63769d860e5ef3df5e0c384928c71d841d97abc02458a3859403`. Original PNGs and geometry records are in `tmp/evidence/{PRO,SE}`. The build reported source-map and chunk-size warnings. The simulator logged store availability and WebP decoding warnings. The pictured cards and guide rendered.

## Separate observation for Jack

On the SE, a four-line question can cover part of the lower suggestion tiles at intermediate scroll positions. The composer is unchanged. See the [before](overlap/before/iphone-se/bright-question-scroll.jpg) and [after](overlap/after/iphone-se/bright-question-scroll.jpg) images.

## Screenshot pairs

The picker opens from TAROT ROOM. Setup shows the same controls during a reading. The edge captures use 44 pt of scroll. The question uses 55 pt. The grid captures show the live preview and background choices.

### iPhone 18 Pro

| Screen | Bright before | Bright after | Dark before | Dark after |
| --- | --- | --- | --- | --- |
| Room picker at top | [Before](overlap/before/iphone-18-pro/bright-picker-top.jpg) | [After](overlap/after/iphone-18-pro/bright-picker-top.jpg) | [Before](overlap/before/iphone-18-pro/dark-picker-top.jpg) | [After](overlap/after/iphone-18-pro/dark-picker-top.jpg) |
| Room picker at edge | [Before](overlap/before/iphone-18-pro/bright-picker-edge.jpg) | [After](overlap/after/iphone-18-pro/bright-picker-edge.jpg) | [Before](overlap/before/iphone-18-pro/dark-picker-edge.jpg) | [After](overlap/after/iphone-18-pro/dark-picker-edge.jpg) |
| Room picker at background grid | [Before](overlap/before/iphone-18-pro/bright-picker-grid.jpg) | [After](overlap/after/iphone-18-pro/bright-picker-grid.jpg) | [Before](overlap/before/iphone-18-pro/dark-picker-grid.jpg) | [After](overlap/after/iphone-18-pro/dark-picker-grid.jpg) |
| Question at top | [Before](overlap/before/iphone-18-pro/bright-question-top.jpg) | [After](overlap/after/iphone-18-pro/bright-question-top.jpg) | [Before](overlap/before/iphone-18-pro/dark-question-top.jpg) | [After](overlap/after/iphone-18-pro/dark-question-top.jpg) |
| Question scrolled | [Before](overlap/before/iphone-18-pro/bright-question-scroll.jpg) | [After](overlap/after/iphone-18-pro/bright-question-scroll.jpg) | [Before](overlap/before/iphone-18-pro/dark-question-scroll.jpg) | [After](overlap/after/iphone-18-pro/dark-question-scroll.jpg) |
| Reading idle | [Before](overlap/before/iphone-18-pro/bright-reading-idle.jpg) | [After](overlap/after/iphone-18-pro/bright-reading-idle.jpg) | [Before](overlap/before/iphone-18-pro/dark-reading-idle.jpg) | [After](overlap/after/iphone-18-pro/dark-reading-idle.jpg) |
| Reading thinking | [Before](overlap/before/iphone-18-pro/bright-reading-thinking.jpg) | [After](overlap/after/iphone-18-pro/bright-reading-thinking.jpg) | [Before](overlap/before/iphone-18-pro/dark-reading-thinking.jpg) | [After](overlap/after/iphone-18-pro/dark-reading-thinking.jpg) |
| Setup at top | [Before](overlap/before/iphone-18-pro/bright-setup-top.jpg) | [After](overlap/after/iphone-18-pro/bright-setup-top.jpg) | [Before](overlap/before/iphone-18-pro/dark-setup-top.jpg) | [After](overlap/after/iphone-18-pro/dark-setup-top.jpg) |
| Setup at edge | [Before](overlap/before/iphone-18-pro/bright-setup-edge.jpg) | [After](overlap/after/iphone-18-pro/bright-setup-edge.jpg) | [Before](overlap/before/iphone-18-pro/dark-setup-edge.jpg) | [After](overlap/after/iphone-18-pro/dark-setup-edge.jpg) |
| Setup at background grid | [Before](overlap/before/iphone-18-pro/bright-setup-grid.jpg) | [After](overlap/after/iphone-18-pro/bright-setup-grid.jpg) | [Before](overlap/before/iphone-18-pro/dark-setup-grid.jpg) | [After](overlap/after/iphone-18-pro/dark-setup-grid.jpg) |

### iPhone SE (2nd generation)

| Screen | Bright before | Bright after | Dark before | Dark after |
| --- | --- | --- | --- | --- |
| Room picker at top | [Before](overlap/before/iphone-se/bright-picker-top.jpg) | [After](overlap/after/iphone-se/bright-picker-top.jpg) | [Before](overlap/before/iphone-se/dark-picker-top.jpg) | [After](overlap/after/iphone-se/dark-picker-top.jpg) |
| Room picker at edge | [Before](overlap/before/iphone-se/bright-picker-edge.jpg) | [After](overlap/after/iphone-se/bright-picker-edge.jpg) | [Before](overlap/before/iphone-se/dark-picker-edge.jpg) | [After](overlap/after/iphone-se/dark-picker-edge.jpg) |
| Room picker at background grid | [Before](overlap/before/iphone-se/bright-picker-grid.jpg) | [After](overlap/after/iphone-se/bright-picker-grid.jpg) | [Before](overlap/before/iphone-se/dark-picker-grid.jpg) | [After](overlap/after/iphone-se/dark-picker-grid.jpg) |
| Question at top | [Before](overlap/before/iphone-se/bright-question-top.jpg) | [After](overlap/after/iphone-se/bright-question-top.jpg) | [Before](overlap/before/iphone-se/dark-question-top.jpg) | [After](overlap/after/iphone-se/dark-question-top.jpg) |
| Question scrolled | [Before](overlap/before/iphone-se/bright-question-scroll.jpg) | [After](overlap/after/iphone-se/bright-question-scroll.jpg) | [Before](overlap/before/iphone-se/dark-question-scroll.jpg) | [After](overlap/after/iphone-se/dark-question-scroll.jpg) |
| Reading idle | [Before](overlap/before/iphone-se/bright-reading-idle.jpg) | [After](overlap/after/iphone-se/bright-reading-idle.jpg) | [Before](overlap/before/iphone-se/dark-reading-idle.jpg) | [After](overlap/after/iphone-se/dark-reading-idle.jpg) |
| Reading thinking | [Before](overlap/before/iphone-se/bright-reading-thinking.jpg) | [After](overlap/after/iphone-se/bright-reading-thinking.jpg) | [Before](overlap/before/iphone-se/dark-reading-thinking.jpg) | [After](overlap/after/iphone-se/dark-reading-thinking.jpg) |
| Setup at top | [Before](overlap/before/iphone-se/bright-setup-top.jpg) | [After](overlap/after/iphone-se/bright-setup-top.jpg) | [Before](overlap/before/iphone-se/dark-setup-top.jpg) | [After](overlap/after/iphone-se/dark-setup-top.jpg) |
| Setup at edge | [Before](overlap/before/iphone-se/bright-setup-edge.jpg) | [After](overlap/after/iphone-se/bright-setup-edge.jpg) | [Before](overlap/before/iphone-se/dark-setup-edge.jpg) | [After](overlap/after/iphone-se/dark-setup-edge.jpg) |
| Setup at background grid | [Before](overlap/before/iphone-se/bright-setup-grid.jpg) | [After](overlap/after/iphone-se/bright-setup-grid.jpg) | [Before](overlap/before/iphone-se/dark-setup-grid.jpg) | [After](overlap/after/iphone-se/dark-setup-grid.jpg) |
