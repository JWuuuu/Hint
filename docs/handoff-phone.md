# iPhone feel fixes · December 12, 2026

The changes are local on `job/phone-1212` in `hint-phone`. Scan App Features owns integration. The base is `a0994223d50f0ef08858cb056c4747ca726d8c2b` from `candidate/hint-iphone-2026-12-11`. No merge, push, deployment or install on a physical device.

| Commit | Change |
| --- | --- |
| `eee2a01` | Anchor iOS typing bars and restrict selection to text |
| `f216f80` | Warm Ask and separate Tarot decoding from the first flip |

After integration, rebuild the bundled interface and run `pnpm exec cap sync ios` in `artifacts/hint` before building in Xcode. The new keyboard behavior depends on the bundled Capacitor configuration and the interface shipping together.

## What changed

**Keyboard.** The original native resize waited for the keyboard animation and an extra 200 ms. It resized the whole WebView. I reviewed `~/Projects/hint-keyboard-follow-untested.patch` and kept its overlay approach. Only the Ask, Tarot question and reading chat bars lift when the native keyboard event arrives. The patch's whole-shell animation would have moved the page again. The app keeps the full window height, lets inline forms scroll inside their own panel, and keeps the Android fullscreen setting. Ask also keeps its large guide in place while focusing the empty conversation. The thread can still scroll to reach the prompts. Supported iOS versions size multiline drafts in CSS. Older versions retain the measured fallback. Confirming an in-progress Chinese character with Enter in Ask no longer submits it.

**Selection.** WebKit selection, image dragging and callouts are disabled on controls and artwork. Editable fields, reading paragraphs and letter text opt back in. Holding the mascot, a Tarot prompt tile and a revealed card produced no Copy menu. The tile still activated on release. A saved Ask reply showed selection handles on both devices. Screenshots after release cannot rule out a transient magnifier under a real finger.

**First open.** Ask opens an invitation card. Its route loaded on the first tap and showed a loader in the baseline. Ask now warms its local code alongside Tarot, without mounting it or requesting a reading. The Tarot trace showed the first face had finished decoding 934 ms before its turn. The second decode ran from 56 to 215 ms into the turn, coinciding with the 177 ms frame gap. No font completion event appeared during the flip. Another slow baseline run showed independent timers could reveal several cards together.

Normal motion now decodes the first two faces sequentially during the existing lead-in, with at most two held offscreen. Reduced motion still prepares one at a time. The animation never waits on decoding. Each following timer starts after the previous face commits. The review screen reserves caption space, scales the progress fill and skips unused shared layout measurement. Card artwork, arc, spread and selection are unchanged.

## Simulator measurements

One paired observation per cell, in portrait. The Mac had other work running and load varied. These samples show behavior and timing on the Simulator only. They cannot isolate each optimization or guarantee smooth animation on a phone.

| iPhone 17e | Before | After |
| --- | ---: | ---: |
| Ask navigation to first field in the room | 407 ms | 31 ms |
| Tarot navigation to first field | 54 ms | 19 ms |
| Ask focus to keyboard announcement | 2,394 ms | 864 ms |
| Tarot focus to keyboard announcement | 2,549 ms | 302 ms |
| Ask announcement to bar at final position | 389 ms | 3 ms |
| Tarot announcement to bar at final position | 665 ms | 4 ms |
| Gap above keyboard, Ask / Tarot | 16 / 13 pt | 4 / 4 pt |
| App height with keyboard open | 516 pt | 844 pt |
| Largest frame interval in the first 410 ms of the Tarot flip | 177 ms | 41 ms |

The updated iPhone keyboard started at y = 516 and both bars ended at y = 512. Ask's header and Tarot's question heading stayed at y = 0 and 138 respectively. Outer scroll remained zero. Both fields accepted “Hello”. The first two images finished decoding over a second before the first flip. The three faces appeared 437 ms and 435 ms apart. The bar timing starts at `keyboardWillShow` and excludes the wait for iOS to announce the keyboard.

Two further iPhone runs through the offline [Tarot follow-up chat](phone/iphone-after-followup.jpg) and letter recorded first-flip maxima of **144 ms** and **34 ms**. Both faces were ready before the first flip in each run. The larger gap occurred under heavier host load. The new timing avoids the overlapping decode and simultaneous flips, but there is still a risk of dropped frames. The follow-up bar took 8 ms from the keyboard event in both runs. Focus to announcement still took 1,687 ms and 1,433 ms there.

On iPad (A16), the updated bars reached y = 839 with the keyboard at y = 843 in 4 ms for Ask and 9 ms for Tarot. Window height stayed at 1,180 pt with zero outer scroll. The Tarot baseline shrank to 843 pt and took 952 ms to place the bar. The baseline Ask capture lacked a keyboard event, so there is no paired iPad Ask timing. The updated first-flip maximum was 69 ms. The earlier iPad reveal fixture used a different back identifier and was excluded from the comparison.

## What ran

* Focused Vitest run from `artifacts/hint` passed 250 tests in 16 files. This includes the keyboard event and form cases, Chinese composition, control and letter selection styles, Ask focus and loading, Tarot fallback and reduced motion, delayed commits, reading chat, receipt reading and route tests.
* `pnpm exec tsc -b ../../lib/api-client-react` built the local declarations. `pnpm run typecheck`, `pnpm run mobile:build`, `pnpm exec cap sync ios`, `node scripts/check-native-assets.mjs` and `node scripts/check-ios-release.mjs --static` passed. All 767 bundled files matched. The build emitted a dropdown-menu source map warning and a chunk size warning.
* Xcode 27.2 ran the app and XCUITest in iPhone 17e and iPad (A16) Simulators on 27.2. Both final interaction runs passed. The tests used a separate Simulator-only copy of the app target, local assets and a separate bundle ID. It used offline responses, synthetic Ask history and a restored three-card Classic reading. The probe recorded frame intervals, font events, image decoding, and field and heading positions. Screenshots and traces were reviewed separately from the XCTest assertions. No real account, live replies or browser was used.

### Before and after

| Screen | Before | After |
| --- | --- | --- |
| iPhone Ask at rest | [Before](phone/iphone-before-rest.jpg) | [After](phone/iphone-after-rest.jpg) |
| iPhone Ask while typing | [Before](phone/iphone-before-ask.jpg) | [After](phone/iphone-after-ask.jpg) |
| iPhone Tarot question | [Before](phone/iphone-before-tarot.jpg) | [After](phone/iphone-after-tarot.jpg) |
| iPhone three-card result | [Before](phone/iphone-before-reveal.jpg) | [After](phone/iphone-after-reveal.jpg) |
| iPad Ask at rest | [Before](phone/ipad-before-ask.jpg) | [After](phone/ipad-after-ask.jpg) · [Typing](phone/ipad-after-typing.jpg) |
| iPad Tarot question | [Before](phone/ipad-before-tarot.jpg) | [After](phone/ipad-after-tarot.jpg) |

Long presses on the [mascot](phone/iphone-after-mascot.jpg), [prompt tile](phone/iphone-after-tile.jpg) and [iPhone reply](phone/iphone-after-selection.jpg) show the resulting states. The [iPad reply](phone/ipad-after-selection.jpg) also has selection handles. In the [Tarot letter](phone/iphone-after-letter.jpg), holding “hope” brought up the iPhone Copy menu.

## On your iPhone

1. Force-quit and open Hint. Immediately tap Ask and type the first few letters without waiting. Repeat in Tarot and in its follow-up chat. Check for missed characters, a late bar, or movement of the heading. Repeat once with a long thread.
2. Switch between English, Traditional Chinese and emoji while typing. Confirm a candidate, type several lines, hide the keyboard and reopen it. Check the 4 pt gap, selection handles, visible caret and restored bottom controls. Try a lower inline field such as a journal note.
3. Press and hold for two seconds on a card, tile label, mascot and button, then drag slightly. Look for a transient magnifier while still touching the glass. Select and copy text from a reply, a Tarot reading and a letter. Normal taps and reading scroll should still work.
4. On a fresh launch, compare the first Ask invitation and the first Tarot flip with an immediate repeat, using the same deck and motion setting as December 9. Check for a blank face, pause or simultaneous flips. A real device is needed to judge frame pacing, including under Low Power Mode.

Physical iPhone and iPad behavior, floating and hardware keyboards, live provider responses, signed builds and TestFlight remain unverified. The Daily, Astrology and Today layouts, receipt artwork, and card picking flow were left alone. Collection and Personalities stayed closed.

## Local evidence

Before editing the interface I archived the source, iOS project and configuration in `tmp/phone/before-a099422.tar.gz` (SHA-256 `1591e8bdf33647eb3bfdef845a2750c1d022186b602cf5f894222678b2364269`). The base commit also preserves those files. Original PNGs, timing logs and Xcode results are local to this worktree under `tmp/phone/{ref,phone-after,pad-before,pad-after,letter,letter-check}`. The committed images are smaller copies. The test-only Xcode target and probes live in ignored `artifacts/hint/ios/.cache` and are excluded from shipping code.
