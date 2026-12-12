HOLD: needs Jack's approval before merge

# iPad fit

The room art reaches both edges on the A16 and 13-inch iPad Pro. The question heading starts at 131 pt in all four layouts. The iPhone 18 Pro measurements match the baseline exactly.

## Branch and backup

Work stayed in `hint-ipad-fit` on `job/ipad-fit-1212`. The starting tip of `candidate/hint-iphone-2026-12-11` was `5e6a7a7746a781c55e1f71b83aac2c7232a65f48`. It already contained b11 (`090e3502`) and overlap (`6f558ee7`). No merge, push or deployment took place.

The local branch `backup/ipad-fit-1212` and verified complete bundle `.fit/before.bundle` preserve that starting commit. The baseline screenshots were committed before the layout edits.

| Commit | Contents |
| --- | --- |
| `b360a973ee95e2f588169d853cd6f007a5a94b08` | Before screenshots and geometry |
| `d5f61718d5afc58c504e6320f67e7c99893b4f6f` | Layout changes and tests |
| `a6580eebcc76ed2ae0b39e846e0727f76d7c145f` | After screenshots, extra interactions and geometry checks |

The final documentation commit is available with `git log -1 --format=%H -- docs/handoff-ipad-fit.md`.

## What changed

The app background already covered the window in the baseline. Nested width limits kept the controls, question and draw in narrow strips. The regular-width iPad now insets the content while the background and scroll clip span the window. The design uses the original room surface behind the reveal. The existing clip starts 4 pt below the controls. Hint stays on the right at title height and scrolls away with the step. The reading keeps the existing shared header.

In landscape the room preview and current selections sit beside the options. The question sits beside six suggestions, and a separate bottom row holds the composer as the draft grows. The reading shows the cards on the left and meanings on the right. The draw uses the measured space for the fan and tray, with Expand, Close and Reveal clear of the cards. The arc calculation, spread coordinates, selection rules, type, palette, artwork, Today and Daily centre content and receipt were left alone.

| Simulator and orientation | Window in pt | Side inset in pt | Question title top in pt, before → after | Draw area width in pt, before → after |
| --- | ---: | ---: | ---: | ---: |
| A16 portrait | 820 × 1180 | 33 | 348 → 131 | 440 → 820 |
| A16 landscape | 1180 × 820 | 47 | 168 → 131 | 440 → 1180 |
| 13-inch Pro portrait | 1032 × 1376 | 41 | 446 → 131 | 440 → 1032 |
| 13-inch Pro landscape | 1376 × 1032 | 48 | 274 → 131 | 440 → 1376 |

## Changed files

| Path | Change |
| --- | --- |
| `artifacts/hint/src/lib/mobile/ipad.css` | Regular iPad margins, columns, room stages, Ask, History and Profile |
| `artifacts/hint/src/modules/tarot/components/TarotRoomFlow.tsx` | Step layout hooks, measured fan area, ritual guide and clipped reveal |
| `artifacts/hint/src/modules/tarot/components/ReadingReveal.tsx` | Responsive iPad card faces, room backdrop and guide |
| `artifacts/hint/src/modules/ask/AskHint.tsx` | Invitation and suggestion styling hooks |
| `artifacts/hint/src/App.ipad.test.tsx` | Resize, compact fallback and reveal regression tests |
| `docs/ipad-fit/check.mjs` | Checks saved geometry and screenshot coverage |
| `docs/ipad-fit/{before,after,interactions}/` | JPEGs and per-device geometry.json files indexed below |
| `docs/handoff-ipad-fit.md` | This handoff |

## Verification

| Check | Result |
| --- | --- |
| `pnpm run typecheck:libs`, `pnpm run typecheck:web`, `pnpm run typecheck:api` | All passed |
| `pnpm --filter @workspace/hint exec vitest run --maxWorkers=3 --testTimeout=25000` | 2,391 passed in 216 files |
| `node --test scripts/*.test.mjs` from `artifacts/hint` | 45 passed |
| `pnpm run mobile:build`, Capacitor copy, native asset check and static iOS release check | Passed. All 768 bundled files matched. Used local build settings and placeholder service values. |
| Xcode Debug, iOS and iPadOS 27.2 Simulator | A16 and iPad Pro 13-inch (M5) each completed 56 pairs plus six interaction views. iPhone 18 Pro completed 24 portrait pairs plus two interaction views. |
| `node docs/ipad-fit/check.mjs` | Passed for 136 pairs and 14 extra views. Checks full-window layers, title and guide clearance, columns, card controls and composer positions. |
| iPhone 18 Pro, 402 × 874 pt | All 642 recorded rectangles match. Both [before](ipad-fit/before/iphone-18-pro/geometry.json) and [after](ipad-fit/after/iphone-18-pro/geometry.json) geometry files have SHA-256 `4f7b26914bd5023210a28078478cc9416c0f32a305b220560b3baf4f7e0c66af`. |

An initial test run inherited the mobile build environment and failed 45 tests in seven files. All 130 tests in those files passed with the normal test environment. The full suite then passed with the build settings kept separate.

### Capture scope

The screenshots come from the UIKit window of an isolated Debug copy of the iOS app target, using the regular-width bridge, bundled app components and a local capture harness. The bundle ID was `com.mydailyhint.ipadfitcheck`. The harness opened each state with English sample data, Deep Sea, a three-card reading and a local saved letter. Network responses were stubbed. The iPad interactions switched picker tabs, activated Auto Wash into cut, expanded and closed the fan, selected three cards and entered a three-line draft. Measurements record visible element bounds rounded to whole points. The two themes use the same fixture. System status icons are outside the captured window.

These are full-window Simulator checks. Physical hardware, a raised software keyboard, live readings, other languages, Split View and Stage Manager were outside this capture run. No installed build on Jack's devices changed.

### Left for review

On iPhone the existing Expand button sits over the fan. Its placement is unchanged to preserve phone geometry. See the [original](ipad-fit/before/iphone-18-pro/portrait-bright-pick.jpg) and [current](ipad-fit/after/iphone-18-pro/portrait-bright-pick.jpg) screenshots.

## Screenshot index

The 286 screenshots below include both themes, all three picker tabs on iPad and separate spread and setup steps. The extra interactions use the bright theme. Each device folder also contains its measured geometry.

### iPad A16

| Screen | Portrait bright | Portrait dark | Landscape bright | Landscape dark |
| --- | --- | --- | --- | --- |
| Room | [Before](ipad-fit/before/ipad-a16/portrait-bright-picker.jpg) / [After](ipad-fit/after/ipad-a16/portrait-bright-picker.jpg) | [Before](ipad-fit/before/ipad-a16/portrait-dark-picker.jpg) / [After](ipad-fit/after/ipad-a16/portrait-dark-picker.jpg) | [Before](ipad-fit/before/ipad-a16/landscape-bright-picker.jpg) / [After](ipad-fit/after/ipad-a16/landscape-bright-picker.jpg) | [Before](ipad-fit/before/ipad-a16/landscape-dark-picker.jpg) / [After](ipad-fit/after/ipad-a16/landscape-dark-picker.jpg) |
| Fronts | [Before](ipad-fit/before/ipad-a16/portrait-bright-front.jpg) / [After](ipad-fit/after/ipad-a16/portrait-bright-front.jpg) | [Before](ipad-fit/before/ipad-a16/portrait-dark-front.jpg) / [After](ipad-fit/after/ipad-a16/portrait-dark-front.jpg) | [Before](ipad-fit/before/ipad-a16/landscape-bright-front.jpg) / [After](ipad-fit/after/ipad-a16/landscape-bright-front.jpg) | [Before](ipad-fit/before/ipad-a16/landscape-dark-front.jpg) / [After](ipad-fit/after/ipad-a16/landscape-dark-front.jpg) |
| Backs | [Before](ipad-fit/before/ipad-a16/portrait-bright-back.jpg) / [After](ipad-fit/after/ipad-a16/portrait-bright-back.jpg) | [Before](ipad-fit/before/ipad-a16/portrait-dark-back.jpg) / [After](ipad-fit/after/ipad-a16/portrait-dark-back.jpg) | [Before](ipad-fit/before/ipad-a16/landscape-bright-back.jpg) / [After](ipad-fit/after/ipad-a16/landscape-bright-back.jpg) | [Before](ipad-fit/before/ipad-a16/landscape-dark-back.jpg) / [After](ipad-fit/after/ipad-a16/landscape-dark-back.jpg) |
| Question | [Before](ipad-fit/before/ipad-a16/portrait-bright-question.jpg) / [After](ipad-fit/after/ipad-a16/portrait-bright-question.jpg) | [Before](ipad-fit/before/ipad-a16/portrait-dark-question.jpg) / [After](ipad-fit/after/ipad-a16/portrait-dark-question.jpg) | [Before](ipad-fit/before/ipad-a16/landscape-bright-question.jpg) / [After](ipad-fit/after/ipad-a16/landscape-bright-question.jpg) | [Before](ipad-fit/before/ipad-a16/landscape-dark-question.jpg) / [After](ipad-fit/after/ipad-a16/landscape-dark-question.jpg) |
| Spread | [Before](ipad-fit/before/ipad-a16/portrait-bright-spread.jpg) / [After](ipad-fit/after/ipad-a16/portrait-bright-spread.jpg) | [Before](ipad-fit/before/ipad-a16/portrait-dark-spread.jpg) / [After](ipad-fit/after/ipad-a16/portrait-dark-spread.jpg) | [Before](ipad-fit/before/ipad-a16/landscape-bright-spread.jpg) / [After](ipad-fit/after/ipad-a16/landscape-bright-spread.jpg) | [Before](ipad-fit/before/ipad-a16/landscape-dark-spread.jpg) / [After](ipad-fit/after/ipad-a16/landscape-dark-spread.jpg) |
| Reading setup | [Before](ipad-fit/before/ipad-a16/portrait-bright-setup.jpg) / [After](ipad-fit/after/ipad-a16/portrait-bright-setup.jpg) | [Before](ipad-fit/before/ipad-a16/portrait-dark-setup.jpg) / [After](ipad-fit/after/ipad-a16/portrait-dark-setup.jpg) | [Before](ipad-fit/before/ipad-a16/landscape-bright-setup.jpg) / [After](ipad-fit/after/ipad-a16/landscape-bright-setup.jpg) | [Before](ipad-fit/before/ipad-a16/landscape-dark-setup.jpg) / [After](ipad-fit/after/ipad-a16/landscape-dark-setup.jpg) |
| Shuffle | [Before](ipad-fit/before/ipad-a16/portrait-bright-shuffle.jpg) / [After](ipad-fit/after/ipad-a16/portrait-bright-shuffle.jpg) | [Before](ipad-fit/before/ipad-a16/portrait-dark-shuffle.jpg) / [After](ipad-fit/after/ipad-a16/portrait-dark-shuffle.jpg) | [Before](ipad-fit/before/ipad-a16/landscape-bright-shuffle.jpg) / [After](ipad-fit/after/ipad-a16/landscape-bright-shuffle.jpg) | [Before](ipad-fit/before/ipad-a16/landscape-dark-shuffle.jpg) / [After](ipad-fit/after/ipad-a16/landscape-dark-shuffle.jpg) |
| Cut | [Before](ipad-fit/before/ipad-a16/portrait-bright-cut.jpg) / [After](ipad-fit/after/ipad-a16/portrait-bright-cut.jpg) | [Before](ipad-fit/before/ipad-a16/portrait-dark-cut.jpg) / [After](ipad-fit/after/ipad-a16/portrait-dark-cut.jpg) | [Before](ipad-fit/before/ipad-a16/landscape-bright-cut.jpg) / [After](ipad-fit/after/ipad-a16/landscape-bright-cut.jpg) | [Before](ipad-fit/before/ipad-a16/landscape-dark-cut.jpg) / [After](ipad-fit/after/ipad-a16/landscape-dark-cut.jpg) |
| Pick | [Before](ipad-fit/before/ipad-a16/portrait-bright-pick.jpg) / [After](ipad-fit/after/ipad-a16/portrait-bright-pick.jpg) | [Before](ipad-fit/before/ipad-a16/portrait-dark-pick.jpg) / [After](ipad-fit/after/ipad-a16/portrait-dark-pick.jpg) | [Before](ipad-fit/before/ipad-a16/landscape-bright-pick.jpg) / [After](ipad-fit/after/ipad-a16/landscape-bright-pick.jpg) | [Before](ipad-fit/before/ipad-a16/landscape-dark-pick.jpg) / [After](ipad-fit/after/ipad-a16/landscape-dark-pick.jpg) |
| Reveal | [Before](ipad-fit/before/ipad-a16/portrait-bright-reveal.jpg) / [After](ipad-fit/after/ipad-a16/portrait-bright-reveal.jpg) | [Before](ipad-fit/before/ipad-a16/portrait-dark-reveal.jpg) / [After](ipad-fit/after/ipad-a16/portrait-dark-reveal.jpg) | [Before](ipad-fit/before/ipad-a16/landscape-bright-reveal.jpg) / [After](ipad-fit/after/ipad-a16/landscape-bright-reveal.jpg) | [Before](ipad-fit/before/ipad-a16/landscape-dark-reveal.jpg) / [After](ipad-fit/after/ipad-a16/landscape-dark-reveal.jpg) |
| Reading | [Before](ipad-fit/before/ipad-a16/portrait-bright-reading.jpg) / [After](ipad-fit/after/ipad-a16/portrait-bright-reading.jpg) | [Before](ipad-fit/before/ipad-a16/portrait-dark-reading.jpg) / [After](ipad-fit/after/ipad-a16/portrait-dark-reading.jpg) | [Before](ipad-fit/before/ipad-a16/landscape-bright-reading.jpg) / [After](ipad-fit/after/ipad-a16/landscape-bright-reading.jpg) | [Before](ipad-fit/before/ipad-a16/landscape-dark-reading.jpg) / [After](ipad-fit/after/ipad-a16/landscape-dark-reading.jpg) |
| History | [Before](ipad-fit/before/ipad-a16/portrait-bright-history.jpg) / [After](ipad-fit/after/ipad-a16/portrait-bright-history.jpg) | [Before](ipad-fit/before/ipad-a16/portrait-dark-history.jpg) / [After](ipad-fit/after/ipad-a16/portrait-dark-history.jpg) | [Before](ipad-fit/before/ipad-a16/landscape-bright-history.jpg) / [After](ipad-fit/after/ipad-a16/landscape-bright-history.jpg) | [Before](ipad-fit/before/ipad-a16/landscape-dark-history.jpg) / [After](ipad-fit/after/ipad-a16/landscape-dark-history.jpg) |
| Ask | [Before](ipad-fit/before/ipad-a16/portrait-bright-ask.jpg) / [After](ipad-fit/after/ipad-a16/portrait-bright-ask.jpg) | [Before](ipad-fit/before/ipad-a16/portrait-dark-ask.jpg) / [After](ipad-fit/after/ipad-a16/portrait-dark-ask.jpg) | [Before](ipad-fit/before/ipad-a16/landscape-bright-ask.jpg) / [After](ipad-fit/after/ipad-a16/landscape-bright-ask.jpg) | [Before](ipad-fit/before/ipad-a16/landscape-dark-ask.jpg) / [After](ipad-fit/after/ipad-a16/landscape-dark-ask.jpg) |
| Profile | [Before](ipad-fit/before/ipad-a16/portrait-bright-profile.jpg) / [After](ipad-fit/after/ipad-a16/portrait-bright-profile.jpg) | [Before](ipad-fit/before/ipad-a16/portrait-dark-profile.jpg) / [After](ipad-fit/after/ipad-a16/portrait-dark-profile.jpg) | [Before](ipad-fit/before/ipad-a16/landscape-bright-profile.jpg) / [After](ipad-fit/after/ipad-a16/landscape-bright-profile.jpg) | [Before](ipad-fit/before/ipad-a16/landscape-dark-profile.jpg) / [After](ipad-fit/after/ipad-a16/landscape-dark-profile.jpg) |

Portrait interactions · [Three-line draft](ipad-fit/interactions/ipad-a16/portrait-bright-question-draft.jpg) · [Expanded fan](ipad-fit/interactions/ipad-a16/portrait-bright-pick-expanded.jpg) · [Three selected cards](ipad-fit/interactions/ipad-a16/portrait-bright-pick-chosen.jpg)

Landscape interactions · [Three-line draft](ipad-fit/interactions/ipad-a16/landscape-bright-question-draft.jpg) · [Expanded fan](ipad-fit/interactions/ipad-a16/landscape-bright-pick-expanded.jpg) · [Three selected cards](ipad-fit/interactions/ipad-a16/landscape-bright-pick-chosen.jpg)

### iPad Pro 13-inch

| Screen | Portrait bright | Portrait dark | Landscape bright | Landscape dark |
| --- | --- | --- | --- | --- |
| Room | [Before](ipad-fit/before/ipad-pro-13/portrait-bright-picker.jpg) / [After](ipad-fit/after/ipad-pro-13/portrait-bright-picker.jpg) | [Before](ipad-fit/before/ipad-pro-13/portrait-dark-picker.jpg) / [After](ipad-fit/after/ipad-pro-13/portrait-dark-picker.jpg) | [Before](ipad-fit/before/ipad-pro-13/landscape-bright-picker.jpg) / [After](ipad-fit/after/ipad-pro-13/landscape-bright-picker.jpg) | [Before](ipad-fit/before/ipad-pro-13/landscape-dark-picker.jpg) / [After](ipad-fit/after/ipad-pro-13/landscape-dark-picker.jpg) |
| Fronts | [Before](ipad-fit/before/ipad-pro-13/portrait-bright-front.jpg) / [After](ipad-fit/after/ipad-pro-13/portrait-bright-front.jpg) | [Before](ipad-fit/before/ipad-pro-13/portrait-dark-front.jpg) / [After](ipad-fit/after/ipad-pro-13/portrait-dark-front.jpg) | [Before](ipad-fit/before/ipad-pro-13/landscape-bright-front.jpg) / [After](ipad-fit/after/ipad-pro-13/landscape-bright-front.jpg) | [Before](ipad-fit/before/ipad-pro-13/landscape-dark-front.jpg) / [After](ipad-fit/after/ipad-pro-13/landscape-dark-front.jpg) |
| Backs | [Before](ipad-fit/before/ipad-pro-13/portrait-bright-back.jpg) / [After](ipad-fit/after/ipad-pro-13/portrait-bright-back.jpg) | [Before](ipad-fit/before/ipad-pro-13/portrait-dark-back.jpg) / [After](ipad-fit/after/ipad-pro-13/portrait-dark-back.jpg) | [Before](ipad-fit/before/ipad-pro-13/landscape-bright-back.jpg) / [After](ipad-fit/after/ipad-pro-13/landscape-bright-back.jpg) | [Before](ipad-fit/before/ipad-pro-13/landscape-dark-back.jpg) / [After](ipad-fit/after/ipad-pro-13/landscape-dark-back.jpg) |
| Question | [Before](ipad-fit/before/ipad-pro-13/portrait-bright-question.jpg) / [After](ipad-fit/after/ipad-pro-13/portrait-bright-question.jpg) | [Before](ipad-fit/before/ipad-pro-13/portrait-dark-question.jpg) / [After](ipad-fit/after/ipad-pro-13/portrait-dark-question.jpg) | [Before](ipad-fit/before/ipad-pro-13/landscape-bright-question.jpg) / [After](ipad-fit/after/ipad-pro-13/landscape-bright-question.jpg) | [Before](ipad-fit/before/ipad-pro-13/landscape-dark-question.jpg) / [After](ipad-fit/after/ipad-pro-13/landscape-dark-question.jpg) |
| Spread | [Before](ipad-fit/before/ipad-pro-13/portrait-bright-spread.jpg) / [After](ipad-fit/after/ipad-pro-13/portrait-bright-spread.jpg) | [Before](ipad-fit/before/ipad-pro-13/portrait-dark-spread.jpg) / [After](ipad-fit/after/ipad-pro-13/portrait-dark-spread.jpg) | [Before](ipad-fit/before/ipad-pro-13/landscape-bright-spread.jpg) / [After](ipad-fit/after/ipad-pro-13/landscape-bright-spread.jpg) | [Before](ipad-fit/before/ipad-pro-13/landscape-dark-spread.jpg) / [After](ipad-fit/after/ipad-pro-13/landscape-dark-spread.jpg) |
| Reading setup | [Before](ipad-fit/before/ipad-pro-13/portrait-bright-setup.jpg) / [After](ipad-fit/after/ipad-pro-13/portrait-bright-setup.jpg) | [Before](ipad-fit/before/ipad-pro-13/portrait-dark-setup.jpg) / [After](ipad-fit/after/ipad-pro-13/portrait-dark-setup.jpg) | [Before](ipad-fit/before/ipad-pro-13/landscape-bright-setup.jpg) / [After](ipad-fit/after/ipad-pro-13/landscape-bright-setup.jpg) | [Before](ipad-fit/before/ipad-pro-13/landscape-dark-setup.jpg) / [After](ipad-fit/after/ipad-pro-13/landscape-dark-setup.jpg) |
| Shuffle | [Before](ipad-fit/before/ipad-pro-13/portrait-bright-shuffle.jpg) / [After](ipad-fit/after/ipad-pro-13/portrait-bright-shuffle.jpg) | [Before](ipad-fit/before/ipad-pro-13/portrait-dark-shuffle.jpg) / [After](ipad-fit/after/ipad-pro-13/portrait-dark-shuffle.jpg) | [Before](ipad-fit/before/ipad-pro-13/landscape-bright-shuffle.jpg) / [After](ipad-fit/after/ipad-pro-13/landscape-bright-shuffle.jpg) | [Before](ipad-fit/before/ipad-pro-13/landscape-dark-shuffle.jpg) / [After](ipad-fit/after/ipad-pro-13/landscape-dark-shuffle.jpg) |
| Cut | [Before](ipad-fit/before/ipad-pro-13/portrait-bright-cut.jpg) / [After](ipad-fit/after/ipad-pro-13/portrait-bright-cut.jpg) | [Before](ipad-fit/before/ipad-pro-13/portrait-dark-cut.jpg) / [After](ipad-fit/after/ipad-pro-13/portrait-dark-cut.jpg) | [Before](ipad-fit/before/ipad-pro-13/landscape-bright-cut.jpg) / [After](ipad-fit/after/ipad-pro-13/landscape-bright-cut.jpg) | [Before](ipad-fit/before/ipad-pro-13/landscape-dark-cut.jpg) / [After](ipad-fit/after/ipad-pro-13/landscape-dark-cut.jpg) |
| Pick | [Before](ipad-fit/before/ipad-pro-13/portrait-bright-pick.jpg) / [After](ipad-fit/after/ipad-pro-13/portrait-bright-pick.jpg) | [Before](ipad-fit/before/ipad-pro-13/portrait-dark-pick.jpg) / [After](ipad-fit/after/ipad-pro-13/portrait-dark-pick.jpg) | [Before](ipad-fit/before/ipad-pro-13/landscape-bright-pick.jpg) / [After](ipad-fit/after/ipad-pro-13/landscape-bright-pick.jpg) | [Before](ipad-fit/before/ipad-pro-13/landscape-dark-pick.jpg) / [After](ipad-fit/after/ipad-pro-13/landscape-dark-pick.jpg) |
| Reveal | [Before](ipad-fit/before/ipad-pro-13/portrait-bright-reveal.jpg) / [After](ipad-fit/after/ipad-pro-13/portrait-bright-reveal.jpg) | [Before](ipad-fit/before/ipad-pro-13/portrait-dark-reveal.jpg) / [After](ipad-fit/after/ipad-pro-13/portrait-dark-reveal.jpg) | [Before](ipad-fit/before/ipad-pro-13/landscape-bright-reveal.jpg) / [After](ipad-fit/after/ipad-pro-13/landscape-bright-reveal.jpg) | [Before](ipad-fit/before/ipad-pro-13/landscape-dark-reveal.jpg) / [After](ipad-fit/after/ipad-pro-13/landscape-dark-reveal.jpg) |
| Reading | [Before](ipad-fit/before/ipad-pro-13/portrait-bright-reading.jpg) / [After](ipad-fit/after/ipad-pro-13/portrait-bright-reading.jpg) | [Before](ipad-fit/before/ipad-pro-13/portrait-dark-reading.jpg) / [After](ipad-fit/after/ipad-pro-13/portrait-dark-reading.jpg) | [Before](ipad-fit/before/ipad-pro-13/landscape-bright-reading.jpg) / [After](ipad-fit/after/ipad-pro-13/landscape-bright-reading.jpg) | [Before](ipad-fit/before/ipad-pro-13/landscape-dark-reading.jpg) / [After](ipad-fit/after/ipad-pro-13/landscape-dark-reading.jpg) |
| History | [Before](ipad-fit/before/ipad-pro-13/portrait-bright-history.jpg) / [After](ipad-fit/after/ipad-pro-13/portrait-bright-history.jpg) | [Before](ipad-fit/before/ipad-pro-13/portrait-dark-history.jpg) / [After](ipad-fit/after/ipad-pro-13/portrait-dark-history.jpg) | [Before](ipad-fit/before/ipad-pro-13/landscape-bright-history.jpg) / [After](ipad-fit/after/ipad-pro-13/landscape-bright-history.jpg) | [Before](ipad-fit/before/ipad-pro-13/landscape-dark-history.jpg) / [After](ipad-fit/after/ipad-pro-13/landscape-dark-history.jpg) |
| Ask | [Before](ipad-fit/before/ipad-pro-13/portrait-bright-ask.jpg) / [After](ipad-fit/after/ipad-pro-13/portrait-bright-ask.jpg) | [Before](ipad-fit/before/ipad-pro-13/portrait-dark-ask.jpg) / [After](ipad-fit/after/ipad-pro-13/portrait-dark-ask.jpg) | [Before](ipad-fit/before/ipad-pro-13/landscape-bright-ask.jpg) / [After](ipad-fit/after/ipad-pro-13/landscape-bright-ask.jpg) | [Before](ipad-fit/before/ipad-pro-13/landscape-dark-ask.jpg) / [After](ipad-fit/after/ipad-pro-13/landscape-dark-ask.jpg) |
| Profile | [Before](ipad-fit/before/ipad-pro-13/portrait-bright-profile.jpg) / [After](ipad-fit/after/ipad-pro-13/portrait-bright-profile.jpg) | [Before](ipad-fit/before/ipad-pro-13/portrait-dark-profile.jpg) / [After](ipad-fit/after/ipad-pro-13/portrait-dark-profile.jpg) | [Before](ipad-fit/before/ipad-pro-13/landscape-bright-profile.jpg) / [After](ipad-fit/after/ipad-pro-13/landscape-bright-profile.jpg) | [Before](ipad-fit/before/ipad-pro-13/landscape-dark-profile.jpg) / [After](ipad-fit/after/ipad-pro-13/landscape-dark-profile.jpg) |

Portrait interactions · [Three-line draft](ipad-fit/interactions/ipad-pro-13/portrait-bright-question-draft.jpg) · [Expanded fan](ipad-fit/interactions/ipad-pro-13/portrait-bright-pick-expanded.jpg) · [Three selected cards](ipad-fit/interactions/ipad-pro-13/portrait-bright-pick-chosen.jpg)

Landscape interactions · [Three-line draft](ipad-fit/interactions/ipad-pro-13/landscape-bright-question-draft.jpg) · [Expanded fan](ipad-fit/interactions/ipad-pro-13/landscape-bright-pick-expanded.jpg) · [Three selected cards](ipad-fit/interactions/ipad-pro-13/landscape-bright-pick-chosen.jpg)

### iPhone 18 Pro

| Screen | Portrait bright | Portrait dark |
| --- | --- | --- |
| Room | [Before](ipad-fit/before/iphone-18-pro/portrait-bright-picker.jpg) / [After](ipad-fit/after/iphone-18-pro/portrait-bright-picker.jpg) | [Before](ipad-fit/before/iphone-18-pro/portrait-dark-picker.jpg) / [After](ipad-fit/after/iphone-18-pro/portrait-dark-picker.jpg) |
| Question | [Before](ipad-fit/before/iphone-18-pro/portrait-bright-question.jpg) / [After](ipad-fit/after/iphone-18-pro/portrait-bright-question.jpg) | [Before](ipad-fit/before/iphone-18-pro/portrait-dark-question.jpg) / [After](ipad-fit/after/iphone-18-pro/portrait-dark-question.jpg) |
| Spread | [Before](ipad-fit/before/iphone-18-pro/portrait-bright-spread.jpg) / [After](ipad-fit/after/iphone-18-pro/portrait-bright-spread.jpg) | [Before](ipad-fit/before/iphone-18-pro/portrait-dark-spread.jpg) / [After](ipad-fit/after/iphone-18-pro/portrait-dark-spread.jpg) |
| Reading setup | [Before](ipad-fit/before/iphone-18-pro/portrait-bright-setup.jpg) / [After](ipad-fit/after/iphone-18-pro/portrait-bright-setup.jpg) | [Before](ipad-fit/before/iphone-18-pro/portrait-dark-setup.jpg) / [After](ipad-fit/after/iphone-18-pro/portrait-dark-setup.jpg) |
| Shuffle | [Before](ipad-fit/before/iphone-18-pro/portrait-bright-shuffle.jpg) / [After](ipad-fit/after/iphone-18-pro/portrait-bright-shuffle.jpg) | [Before](ipad-fit/before/iphone-18-pro/portrait-dark-shuffle.jpg) / [After](ipad-fit/after/iphone-18-pro/portrait-dark-shuffle.jpg) |
| Cut | [Before](ipad-fit/before/iphone-18-pro/portrait-bright-cut.jpg) / [After](ipad-fit/after/iphone-18-pro/portrait-bright-cut.jpg) | [Before](ipad-fit/before/iphone-18-pro/portrait-dark-cut.jpg) / [After](ipad-fit/after/iphone-18-pro/portrait-dark-cut.jpg) |
| Pick | [Before](ipad-fit/before/iphone-18-pro/portrait-bright-pick.jpg) / [After](ipad-fit/after/iphone-18-pro/portrait-bright-pick.jpg) | [Before](ipad-fit/before/iphone-18-pro/portrait-dark-pick.jpg) / [After](ipad-fit/after/iphone-18-pro/portrait-dark-pick.jpg) |
| Reveal | [Before](ipad-fit/before/iphone-18-pro/portrait-bright-reveal.jpg) / [After](ipad-fit/after/iphone-18-pro/portrait-bright-reveal.jpg) | [Before](ipad-fit/before/iphone-18-pro/portrait-dark-reveal.jpg) / [After](ipad-fit/after/iphone-18-pro/portrait-dark-reveal.jpg) |
| Reading | [Before](ipad-fit/before/iphone-18-pro/portrait-bright-reading.jpg) / [After](ipad-fit/after/iphone-18-pro/portrait-bright-reading.jpg) | [Before](ipad-fit/before/iphone-18-pro/portrait-dark-reading.jpg) / [After](ipad-fit/after/iphone-18-pro/portrait-dark-reading.jpg) |
| History | [Before](ipad-fit/before/iphone-18-pro/portrait-bright-history.jpg) / [After](ipad-fit/after/iphone-18-pro/portrait-bright-history.jpg) | [Before](ipad-fit/before/iphone-18-pro/portrait-dark-history.jpg) / [After](ipad-fit/after/iphone-18-pro/portrait-dark-history.jpg) |
| Ask | [Before](ipad-fit/before/iphone-18-pro/portrait-bright-ask.jpg) / [After](ipad-fit/after/iphone-18-pro/portrait-bright-ask.jpg) | [Before](ipad-fit/before/iphone-18-pro/portrait-dark-ask.jpg) / [After](ipad-fit/after/iphone-18-pro/portrait-dark-ask.jpg) |
| Profile | [Before](ipad-fit/before/iphone-18-pro/portrait-bright-profile.jpg) / [After](ipad-fit/after/iphone-18-pro/portrait-bright-profile.jpg) | [Before](ipad-fit/before/iphone-18-pro/portrait-dark-profile.jpg) / [After](ipad-fit/after/iphone-18-pro/portrait-dark-profile.jpg) |

Portrait interactions · [Three-line draft](ipad-fit/interactions/iphone-18-pro/portrait-bright-question-draft.jpg) · [Three selected cards](ipad-fit/interactions/iphone-18-pro/portrait-bright-pick-chosen.jpg)
