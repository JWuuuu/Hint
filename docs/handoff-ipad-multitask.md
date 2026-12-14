# iPad multitasking

Ready for Scan App Features to merge `job/ipad-multitask-1214` from `49b3637`. Keep the changes in `HintPadLayout` alongside the separate launch-native edits earlier in the same Swift file.

**Demo score 6/10 before, 8/10 after.** The collapsed system controls intersected 61 of 64 navigation targets by 3 to 15 points before the fix. All 64 targets cleared the controls after the fix. The score reflects these four screens at standard text size. Active two-app use and physical keyboard checks remain open.

The iPadOS window controls could intercept Home on Ask and Profile and Back on Settings and Edit Profile. The controls extend below the top safe area. The nearest control on Ask originally started just 18 points below that inset. [HintPadLayout](../artifacts/hint/ios/App/App/HintSpeechRecognitionPlugin.swift) now reports whether an iPadOS 26 or later scene occupies the whole screen, even when the width class stays regular. [The iPad rules](../artifacts/hint/src/lib/mobile/ipad.css) give these headers 28 extra points in smaller windows, clearing the 44-point expanded controls.

This change leaves full-screen iPads, phones, Today, Daily, Astrology, Tarot and receipt artwork alone. Multitasking remains enabled.

## What the captures show

Each size in points links to a full XCUIScreen capture of Settings and the iPadOS controls. Each route folder also contains UIKit window captures of Settings, Profile, Edit Profile and Ask. The window captures exclude system overlays. The whole-screen views include them. [Measurements](ipad-multitask/measurements.csv) compare native window controls with the app’s Home or Back target in the same window coordinates.

| Simulator | Orientation | Request | Before | After | Other screens |
|---|---|---|---|---|---|
| iPad A16 | portrait | 1/3 | [375 × 1061](ipad-multitask/a16/portrait/third/before-window.jpg) | [375 × 1061](ipad-multitask/a16/portrait/third/after-window.jpg) | [Routes](ipad-multitask/a16/portrait/third/) |
| iPad A16 | portrait | 1/2 | [405 × 1061](ipad-multitask/a16/portrait/half/before-window.jpg) | [405 × 1061](ipad-multitask/a16/portrait/half/after-window.jpg) | [Routes](ipad-multitask/a16/portrait/half/) |
| iPad A16 | portrait | 2/3 | [483.5 × 1061](ipad-multitask/a16/portrait/two-thirds/before-window.jpg) | [483.5 × 1061](ipad-multitask/a16/portrait/two-thirds/after-window.jpg) | [Routes](ipad-multitask/a16/portrait/two-thirds/) |
| iPad A16 | portrait | Slide Over | [375 × 1005](ipad-multitask/a16/portrait/slide/before-window.jpg) | [375 × 1005](ipad-multitask/a16/portrait/slide/after-window.jpg) | [Routes](ipad-multitask/a16/portrait/slide/) |
| iPad A16 | landscape | 1/3 | [396.5 × 697](ipad-multitask/a16/landscape/third/before-window.jpg) | [396.5 × 697](ipad-multitask/a16/landscape/third/after-window.jpg) | [Routes](ipad-multitask/a16/landscape/third/) |
| iPad A16 | landscape | 1/2 | [585 × 697](ipad-multitask/a16/landscape/half/before-window.jpg) | [585 × 697](ipad-multitask/a16/landscape/half/after-window.jpg) | [Routes](ipad-multitask/a16/landscape/half/) |
| iPad A16 | landscape | 2/3 | [774 × 697](ipad-multitask/a16/landscape/two-thirds/before-window.jpg) | [774 × 697](ipad-multitask/a16/landscape/two-thirds/after-window.jpg) | [Routes](ipad-multitask/a16/landscape/two-thirds/) |
| iPad A16 | landscape | Slide Over | [375 × 641](ipad-multitask/a16/landscape/slide/before-window.jpg) | [375 × 641](ipad-multitask/a16/landscape/slide/after-window.jpg) | [Routes](ipad-multitask/a16/landscape/slide/) |
| iPad Pro 13 | portrait | 1/3 | [375 × 1253](ipad-multitask/pro13/portrait/third/before-window.jpg) | [375 × 1253](ipad-multitask/pro13/portrait/third/after-window.jpg) | [Routes](ipad-multitask/pro13/portrait/third/) |
| iPad Pro 13 | portrait | 1/2 | [511 × 1253](ipad-multitask/pro13/portrait/half/before-window.jpg) | [511 × 1253](ipad-multitask/pro13/portrait/half/after-window.jpg) | [Routes](ipad-multitask/pro13/portrait/half/) |
| iPad Pro 13 | portrait | 2/3 | [675 × 1253](ipad-multitask/pro13/portrait/two-thirds/before-window.jpg) | [675 × 1253](ipad-multitask/pro13/portrait/two-thirds/after-window.jpg) | [Routes](ipad-multitask/pro13/portrait/two-thirds/) |
| iPad Pro 13 | portrait | Slide Over | [695 × 968](ipad-multitask/pro13/portrait/slide/before-window.jpg) | [695 × 968](ipad-multitask/pro13/portrait/slide/after-window.jpg) | [Routes](ipad-multitask/pro13/portrait/slide/) |
| iPad Pro 13 | landscape | 1/3 | [461 × 1032](ipad-multitask/pro13/landscape/third/before-window.jpg) | [461 × 1032](ipad-multitask/pro13/landscape/third/after-window.jpg) | [Routes](ipad-multitask/pro13/landscape/third/) |
| iPad Pro 13 | landscape | 1/2 | [683 × 1032](ipad-multitask/pro13/landscape/half/before-window.jpg) | [683 × 1032](ipad-multitask/pro13/landscape/half/after-window.jpg) | [Routes](ipad-multitask/pro13/landscape/half/) |
| iPad Pro 13 | landscape | 2/3 | [869.5 × 1032](ipad-multitask/pro13/landscape/two-thirds/before-window.jpg) | [905 × 1032](ipad-multitask/pro13/landscape/two-thirds/after-window.jpg) | [Routes](ipad-multitask/pro13/landscape/two-thirds/) |
| iPad Pro 13 | landscape | Slide Over | [695 × 968](ipad-multitask/pro13/landscape/slide/before-window.jpg) | [695 × 968](ipad-multitask/pro13/landscape/slide/after-window.jpg) | [Routes](ipad-multitask/pro13/landscape/slide/) |

## How to repeat

Use the iPadOS 27.2 Simulator with Windowed Apps enabled and an English light appearance at standard text size. The Simulator-only test copy was named Hint Resize. It loaded the locally built mobile bundle, used synthetic profile and Ask input, and blocked network responses. A transparent test button advanced the capture sequence outside the measured headers. The test opened Settings, used the iPadOS window menu’s Left tile, and dragged the native resize handle toward one third and two thirds. It selected Enter Slide Over from that menu and repeated the sequence after rotation. At each stop, visit Profile, type an unsaved name in Edit Profile, open Ask and type a question without sending. Return to Settings and dismiss the room exit notice.

The fractions describe the test targets. The actual widths vary with iPadOS minimums and snapping. After allowing 10 points for the divider, the drag targeted one third, with at least 320 points reserved for the narrower side. On the A16 in portrait that means a 320-point and a 490-point target. Both iPads stopped at 375 points on the narrow portrait drag. The table shows actual window sizes. These are system tiles and resizes over the Simulator desktop. They do not establish how a second active app behaves beside Hint. Slide Over used the system command and its remembered window size.

The targeted iPad, navigation and room-exit suites passed 34 tests. [The new test](../artifacts/hint/src/App.ipad.test.tsx) keeps an unsaved profile name and input mounted while crossing both the 720-point pane threshold and UIKit’s compact width class. The app type check and mobile build passed.

## Review notes

The four completed XCUITest runs covered the two devices before and after. I reviewed the 32 whole-screen and 128 in-app captures. Fifteen of the 16 pairs matched window sizes exactly. The Pro 13 landscape two-thirds drag settled at 869.5 points before and 905 points after. All 64 navigation targets moved down 28 points and kept a 44-point height. Rows below the fold in Settings, Edit and Ask are in scrollable areas.

On an earlier A16 rerun iPadOS restored a window partly offscreen after rotation. The test driver was updated to bring the title bar back before selecting a tile.

In the Pro 13 portrait Slide Over pair the [Settings dock](ipad-multitask/pro13/portrait/slide/after-settings.jpg) shows the Ask label without its mascot. The next [Profile capture](ipad-multitask/pro13/portrait/slide/after-profile.jpg) shows it again. This occurred in both builds. Check whether it returns while staying on Settings before changing the shared mascot.

## Remaining hardware check

On a physical iPad, pair Hint with another active app, move the divider with a finger and confirm the first tap reaches Home or Back. Try a hardware keyboard, then the floating keyboard with a draft open. No physical device or live account was used here.
