# Hint on iPad · b11

[Open the 15-page comparison PDF](b11/iPad-review.pdf) · [Full-resolution images](#screen-index) · [Window sizes](#window-sizes)

Ready for visual review on `job/b11-ipad-layout-1212`. The branch is local and unmerged. Scan App Features handles integration. No release or installed user app was updated.

## Commits and recovery

The worktree `hint-b11-ipad-layout` started at the then-current tip of `candidate/hint-iphone-2026-12-11`. The local backup branch `backup/b11-ipad-layout-1212` preserves that exact pre-change commit, `4eab81452e130437c8db56bbf4e4bfd7c0f99c2d`.

| Commit | Contents |
| --- | --- |
| `6eb5d1f2c5b660129d3c57adb41fba8cd9e2a139` | iPad window handling, layout and regression tests |
| `10c2d802d1574d220edd4f44650a9553a28fb138` | 120 before and after captures, seven size checks, the PDF and paired iPhone snapshots |
| This handoff | Record b11 iPad review and remaining device checks |

## How the layout responds

The iOS bridge reports the window’s horizontal size class only on iPad. The tablet stylesheet requires a regular window. A wide iPhone therefore keeps its existing layout, including in landscape. Compact iPad windows return to the single-screen layout. A regular window under 720 points keeps iPad margins with one pane.

* The existing dock stays centered and has a larger mascot. The content area ends above it. Ask uses the same bounded column for messages and the composer.
* History opens the latest saved letter beside the list. Selecting another letter keeps the list mounted. A direct link to an earlier letter survives changes between one and two panes.
* At 720 points and up, Tarot reading keeps the cards on the left using the existing spread coordinates. The meanings and composer occupy the right. Profile and Settings keep the navigation list beside the active detail.
* Today groups its existing card and energy side by side from 960 points. Daily puts notes alongside the day’s reading from 760 points. Both keep the original sections. The opening, tester form, Astrology and receipt controls have bounded widths.
* The original palette, typography, motion policy, Tarot arc, draw logic, spread definitions, selection flow and receipt artwork are unchanged. Collection and Personalities stay closed.

## Verification

| Check | Result |
| --- | --- |
| Targeted Vitest run | 934 tests passed in 84 files. Includes 15 cases in [App.ipad.test.tsx](../artifacts/hint/src/App.ipad.test.tsx) covering compact navigation, resize and selection, Settings, Tarot drafts and the bounds of all nine spreads. |
| Type checks | `pnpm run typecheck:libs` and `pnpm run typecheck:web` passed. The latter is the workspace’s TypeScript check for the bundled app. |
| Mobile production build | `pnpm run mobile:build` passed with local build-time values. `pnpm exec cap copy ios` and `node scripts/check-native-assets.mjs` under `artifacts/hint` confirmed that all 761 files matched. |
| Native builds | Xcode built and ran isolated simulator targets for the 11-inch iPad Pro (M5) and iPhone 18 Pro Max. Both capture runs were stopped. |
| iPhone snapshot comparison | All 339 measured elements matched across 15 screens in portrait, light theme, 440 × 956 points. [Before](b11/iphone/before.json) and [after](b11/iphone/after.json) compare byte for byte. Navigation tests also exercise 375, 440 and 956 points without a tablet bridge. |
| Review package | Checked all 15 PDF pages, their bookmarks and eight images per page. The table below links all 120 native-resolution JPEGs. |

Run the focused tests from the worktree root with Node 24 and pnpm 11.

```sh
pnpm --filter @workspace/hint exec vitest run --maxWorkers=2 --testTimeout=20000 --reporter=dot src/App.ipad.test.tsx src/App.accessibility.test.tsx src/AppShell.navigation.test.tsx src/App.firstRun.test.tsx src/modules/ask src/modules/home src/modules/features/DailyPullView src/modules/readings src/modules/me src/modules/tarot/components src/modules/receipt-printer src/components/mascot src/product src/lib/mobile
cmp docs/b11/iphone/before.json docs/b11/iphone/after.json
```

The mobile build used temporary environment values for API, public, download and associated-domain configuration and a placeholder Apple team ID. The asset check returned SHA-256 `9830b7c1f79518f27522bbe45b6e976532bdd790f3ad4a40b01aeeb7dbd93db1`. No production signing, server or distribution check was performed.

## Window sizes

Live rotation from 1210 × 834 to 834 × 1210 preserved the open Daily letter and its path. I also resized the native app view in a temporary UIKit host on the iPad simulator, overriding the horizontal size class for each step. The same selected letter stayed open throughout. The seven views below test layout at representative Split View and Stage Manager sizes. The simulator’s window grip did not reliably resize the actual system window, so full multitasking sessions still need a device check.

| Size in points | UIKit class | Observed History layout |
| --- | --- | --- |
| [816 × 660](b11/windows/816x660.png) | Regular | List and letter |
| [600 × 780](b11/windows/600x780.png) | Compact | Letter |
| [680 × 530](b11/windows/680x530.png) | Regular | Letter with iPad margins |
| [380 × 730](b11/windows/380x730.png) | Compact | Letter |
| [742 × 572](b11/windows/742x572.png) | Regular | List and letter |
| [500 × 758](b11/windows/500x758.png) | Compact | Letter |
| [810 × 704](b11/windows/810x704.png) | Regular | List and letter |

## Screen index

These are UIKit captures of the bundled interface on the 11-inch iPad Pro simulator running iPadOS 27.2. Portrait is 1668 × 2420 pixels and landscape is 2420 × 1668. Each pair uses the original or updated app components in the same temporary simulator harness, with local English sample data and remote responses stubbed. The harness loads each state directly. The receipt opens through the reading’s Share control after the shell mounts. The paper scrolls in landscape. No artwork was resized for the comparison. The PDF uses reduced copies for browsing.

| 01 Opening | [Before](b11/before/portrait-bright-opening.jpg) / [After](b11/after/portrait-bright-opening.jpg) | [Before](b11/before/portrait-dark-opening.jpg) / [After](b11/after/portrait-dark-opening.jpg) | [Before](b11/before/landscape-bright-opening.jpg) / [After](b11/after/landscape-bright-opening.jpg) | [Before](b11/before/landscape-dark-opening.jpg) / [After](b11/after/landscape-dark-opening.jpg) |
| 02 Tester code | [Before](b11/before/portrait-bright-tester.jpg) / [After](b11/after/portrait-bright-tester.jpg) | [Before](b11/before/portrait-dark-tester.jpg) / [After](b11/after/portrait-dark-tester.jpg) | [Before](b11/before/landscape-bright-tester.jpg) / [After](b11/after/landscape-bright-tester.jpg) | [Before](b11/before/landscape-dark-tester.jpg) / [After](b11/after/landscape-dark-tester.jpg) |
| 03 Today | [Before](b11/before/portrait-bright-today.jpg) / [After](b11/after/portrait-bright-today.jpg) | [Before](b11/before/portrait-dark-today.jpg) / [After](b11/after/portrait-dark-today.jpg) | [Before](b11/before/landscape-bright-today.jpg) / [After](b11/after/landscape-bright-today.jpg) | [Before](b11/before/landscape-dark-today.jpg) / [After](b11/after/landscape-dark-today.jpg) |
| 04 Daily | [Before](b11/before/portrait-bright-daily.jpg) / [After](b11/after/portrait-bright-daily.jpg) | [Before](b11/before/portrait-dark-daily.jpg) / [After](b11/after/portrait-dark-daily.jpg) | [Before](b11/before/landscape-bright-daily.jpg) / [After](b11/after/landscape-bright-daily.jpg) | [Before](b11/before/landscape-dark-daily.jpg) / [After](b11/after/landscape-dark-daily.jpg) |
| 05 Tarot setup | [Before](b11/before/portrait-bright-tarot.jpg) / [After](b11/after/portrait-bright-tarot.jpg) | [Before](b11/before/portrait-dark-tarot.jpg) / [After](b11/after/portrait-dark-tarot.jpg) | [Before](b11/before/landscape-bright-tarot.jpg) / [After](b11/after/landscape-bright-tarot.jpg) | [Before](b11/before/landscape-dark-tarot.jpg) / [After](b11/after/landscape-dark-tarot.jpg) |
| 06 Tarot draw | [Before](b11/before/portrait-bright-draw.jpg) / [After](b11/after/portrait-bright-draw.jpg) | [Before](b11/before/portrait-dark-draw.jpg) / [After](b11/after/portrait-dark-draw.jpg) | [Before](b11/before/landscape-bright-draw.jpg) / [After](b11/after/landscape-bright-draw.jpg) | [Before](b11/before/landscape-dark-draw.jpg) / [After](b11/after/landscape-dark-draw.jpg) |
| 07 Tarot reveal | [Before](b11/before/portrait-bright-reveal.jpg) / [After](b11/after/portrait-bright-reveal.jpg) | [Before](b11/before/portrait-dark-reveal.jpg) / [After](b11/after/portrait-dark-reveal.jpg) | [Before](b11/before/landscape-bright-reveal.jpg) / [After](b11/after/landscape-bright-reveal.jpg) | [Before](b11/before/landscape-dark-reveal.jpg) / [After](b11/after/landscape-dark-reveal.jpg) |
| 08 Tarot reading | [Before](b11/before/portrait-bright-reading.jpg) / [After](b11/after/portrait-bright-reading.jpg) | [Before](b11/before/portrait-dark-reading.jpg) / [After](b11/after/portrait-dark-reading.jpg) | [Before](b11/before/landscape-bright-reading.jpg) / [After](b11/after/landscape-bright-reading.jpg) | [Before](b11/before/landscape-dark-reading.jpg) / [After](b11/after/landscape-dark-reading.jpg) |
| 09 Ask | [Before](b11/before/portrait-bright-ask.jpg) / [After](b11/after/portrait-bright-ask.jpg) | [Before](b11/before/portrait-dark-ask.jpg) / [After](b11/after/portrait-dark-ask.jpg) | [Before](b11/before/landscape-bright-ask.jpg) / [After](b11/after/landscape-bright-ask.jpg) | [Before](b11/before/landscape-dark-ask.jpg) / [After](b11/after/landscape-dark-ask.jpg) |
| 10 History | [Before](b11/before/portrait-bright-history.jpg) / [After](b11/after/portrait-bright-history.jpg) | [Before](b11/before/portrait-dark-history.jpg) / [After](b11/after/portrait-dark-history.jpg) | [Before](b11/before/landscape-bright-history.jpg) / [After](b11/after/landscape-bright-history.jpg) | [Before](b11/before/landscape-dark-history.jpg) / [After](b11/after/landscape-dark-history.jpg) |
| 11 Selected letter | [Before](b11/before/portrait-bright-letter.jpg) / [After](b11/after/portrait-bright-letter.jpg) | [Before](b11/before/portrait-dark-letter.jpg) / [After](b11/after/portrait-dark-letter.jpg) | [Before](b11/before/landscape-bright-letter.jpg) / [After](b11/after/landscape-bright-letter.jpg) | [Before](b11/before/landscape-dark-letter.jpg) / [After](b11/after/landscape-dark-letter.jpg) |
| 12 Profile | [Before](b11/before/portrait-bright-profile.jpg) / [After](b11/after/portrait-bright-profile.jpg) | [Before](b11/before/portrait-dark-profile.jpg) / [After](b11/after/portrait-dark-profile.jpg) | [Before](b11/before/landscape-bright-profile.jpg) / [After](b11/after/landscape-bright-profile.jpg) | [Before](b11/before/landscape-dark-profile.jpg) / [After](b11/after/landscape-dark-profile.jpg) |
| 13 Settings | [Before](b11/before/portrait-bright-settings.jpg) / [After](b11/after/portrait-bright-settings.jpg) | [Before](b11/before/portrait-dark-settings.jpg) / [After](b11/after/portrait-dark-settings.jpg) | [Before](b11/before/landscape-bright-settings.jpg) / [After](b11/after/landscape-bright-settings.jpg) | [Before](b11/before/landscape-dark-settings.jpg) / [After](b11/after/landscape-dark-settings.jpg) |
| 14 Astrology | [Before](b11/before/portrait-bright-astrology.jpg) / [After](b11/after/portrait-bright-astrology.jpg) | [Before](b11/before/portrait-dark-astrology.jpg) / [After](b11/after/portrait-dark-astrology.jpg) | [Before](b11/before/landscape-bright-astrology.jpg) / [After](b11/after/landscape-bright-astrology.jpg) | [Before](b11/before/landscape-dark-astrology.jpg) / [After](b11/after/landscape-dark-astrology.jpg) |
| 15 Receipt sharing | [Before](b11/before/portrait-bright-receipt.jpg) / [After](b11/after/portrait-bright-receipt.jpg) | [Before](b11/before/portrait-dark-receipt.jpg) / [After](b11/after/portrait-dark-receipt.jpg) | [Before](b11/before/landscape-bright-receipt.jpg) / [After](b11/after/landscape-bright-receipt.jpg) | [Before](b11/before/landscape-dark-receipt.jpg) / [After](b11/after/landscape-dark-receipt.jpg) |

## What still needs a screen

* Use real Split View and Stage Manager beside another app. Drag through 720, 760 and 960 points and check the letter, composer, focus, dock and mascot while resizing. Verify on an iPad mini and a 13-inch iPad, including short windows with the keyboard visible.
* Check the largest Dynamic Type setting, longer translations, VoiceOver traversal between panes, Reduce Motion, dictation, and the physical keyboard. Exercise a long reading and scroll the paper to its end before opening the system share sheet. No live voice, print, share or network actions were performed.
* The iPhone snapshots record visible elements as tag, x, y, width and height in rounded points. An early opening capture sampled a heading during its 7-point transition. After waiting for the animation to settle, both runs matched. This comparison covers geometry on the sampled screens. Pixel equality, all orientations and themes, and physical phone interactions remain unverified.
