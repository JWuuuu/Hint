# Receipts and sharing

The local branch `job/receipt-8-1212` starts at `22dd694`. Commits `2037edf` and `d8f4ecd` contain the fixes and regression tests.

**Scan App Features can merge this branch now.** The simulator review is complete. Please keep the signed-phone checks below on the demo checklist.

**Private demo estimate** was 7.5/10 in [the prior review](quality-goal.md). After the fixes, native Simulator review and local tests, the estimate is 8/10. Native permission changes still need a signed phone.

## Changes

The Home pill, Hint heading and question belong to the reading behind the receipt. The light receipt used a transparent background. It now paints an opaque base immediately and uses the same constellation sky in the receipt layer. Dark keeps its existing night sky. The title and back button stay in the receipt header. Skip, Read letter and Show receipt share a separate row above the scrolling content.

A denied iOS save offers **Open Settings** and **Try again** in all five languages. Hint opens only its own settings and only on a tap. It still requests add-only Photos access. If Settings cannot open, manual instructions, retry and sharing remain available. The same image is retained for the next attempt.

Cancelling the share sheet returns to the same receipt or reading view. Both forms of the native cancellation message are handled, with real sharing errors still shown. Print again resets the reading and both scroll positions, restores focus once the printer is visible and reuses the prepared image. Skip is available immediately during replay.

Angelina's paper, illustrations, export layout, timing and card images are unchanged. No Tarot draw, selection or reading logic changed.

## Local checks

| Check | Result |
| --- | --- |
| Receipt, screenshot, image export, message action and selection suites | 418 passed across 27 files |
| Receipt cases selected from TarotRoomFlow | 8 passed, including menu focus, closure during preparation, privacy and export |
| Shared declarations and app type check | Passed, including launch source check |
| Mobile build and Capacitor iOS copy | Passed. The 768 bundled files matched. The build emitted source map and chunk size warnings. |
| Native sources | iOS release preflight, project lint and Swift type check of the updated Photos plugin against the arm64 iOS 27.2 Simulator SDK passed. |

## Simulator review

[Open the 56 before and after pairs](receipt-8/README.md). The 112 iOS app window captures cover seven states on iPhone SE and iPhone 18 Pro Max in light and dark at standard and largest text. The native body font sizes were 17 and 53 points. The isolated build used a synthetic Tarot reading, local Daily data and simulated Photos denial and share cancellation. The baseline is `22dd694`.

The title, back arrow and mode button stay clear of the underlying Home pill, wordmark and question on both phones. The baseline did not reproduce all three reported overlaps in these settled receipt views. In the baseline, **Show receipt** covered reading text and cancelling a share produced a false failure notice. The revised mode row clears the paper. Cancelling keeps the same reading without a success or failure notice. Replay shows Skip and the printer again.

At largest text on SE, the original Tarot paper viewport was 141 pt high. The first pass left only 129 pt. Compact header and action spacing raised it to 305 pt. The denial message and both recovery buttons now fit in a 343 pt scrolling pane. Open Settings and Try again are visible above the footer in all eight configurations. Long letters still scroll.

The source frames show the reading before the receipt opens. In [light mode](receipt-8/standard/iphone-se/after/light-source.jpg), the mascot briefly crosses the Hint wordmark during the reading's entrance animation. At [largest text on SE](receipt-8/largest/iphone-se/after/dark-source.jpg), the reading's message placeholder is cut short. Both are on the reading screen outside the receipt.

After the short-screen adjustment, 180 targeted tests in 17 files passed again, along with the 14-state fixture smoke check, mobile build, 768-file iOS asset comparison and static release preflight.

## Phone check

1. Open a long Tarot receipt from the reading in both appearances. Scroll the full paper and switch to Read letter and back. Check that the Home pill, Hint heading and private question stay out of sight. Close and verify the original reading is intact.
2. Deny Photos, select Open Settings and grant permission to add photos. Return and choose Try again. Check Photos for one copy with the same cards and no private question.
3. Cancel the native share sheet. Check there is no success or error notice. From the reading view, tap Print again, then Skip. Confirm immediate replay of the same letter and no repeated save or share.
