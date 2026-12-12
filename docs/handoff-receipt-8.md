# Receipts and sharing

The local branch `job/receipt-8-1212` starts at `22dd694`. Commit `2037edf` contains the fixes and regression tests. Scan App Features owns integration.

**Private demo estimate** was 7.5/10 in [the prior review](quality-goal.md). The fixes and automated checks support a provisional 8/10. Visual acceptance and native permission checks are still open.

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

## Simulator review pending

The Mac locked before the receipt capture run. No new receipt screenshots have been reviewed. The isolated mobile fixtures in `tmp/screens/before` and `tmp/screens/after` are ready for the shared Xcode runner. A temporary component smoke test completed all ten fixture states with stubbed image preparation. That check supplies no visual evidence.

Capture the Tarot receipt, Read letter, denied Photos save, Print again and Daily receipt on iPhone SE and iPhone 18 Pro Max in light and dark. The driver uses a synthetic three-card reading, stubs denial and cancellation and blocks remote requests. A real permission change, Settings round trip and native share sheet still require a signed phone.

## Phone check

1. Open a long Tarot receipt from the reading in both appearances. Scroll the full paper and switch to Read letter and back. Check that the Home pill, Hint heading and private question stay out of sight. Close and verify the original reading is intact.
2. Deny Photos, select Open Settings and grant permission to add photos. Return and choose Try again. Check Photos for one copy with the same cards and no private question.
3. Cancel the native share sheet. Check there is no success or error notice. From the reading view, tap Print again, then Skip. Confirm immediate replay of the same letter and no repeated save or share.
