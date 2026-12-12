# Screenshot sharing and receipt printing

December 12, 2026 · `job/share-1212` · Local worktree `hint-share`

The integration chat merged the feature and original handoff at `5152a49` on the local iPhone candidate. **Live result links still need a signed device and a working download host.** This checkout made no merge, push, deployment, website change or browser check.

## Commits and backup

| Commit | Contents |
| --- | --- |
| `a0994223d50f0ef08858cb056c4747ca726d8c2b` | Base from `candidate/hint-iphone-2026-12-11` |
| `3c076100e0f1c0bb15be6ae2d172e3cce99331b7` | Capacitor plugin, sharing flow, card links, printer gesture and regression tests |
| `da7c3fa43d5f600032d56ce0af83babc68543a66` | iPhone and iPad Simulator comparisons in `docs/share-simulator` |
| `c4224bb4668b247e86f26d0bbeb75a8bce286f4c` | Original handoff, included in the integration chat’s merge |

Before editing the UI I archived the source and iOS files in `.cache/share/before.tar.gz` in this worktree and captured the baseline on both Simulators. The local backup has SHA-256 `823807fc10720b85ce9fffd47c67f361829c3dc2836a7639f7bbf92879c4f277`. The base commit is the tracked restore point.

## What changed

The first screenshot per local installation opens the full page. A preview sits on the left. Share opens the native iOS destination chooser. Print uses Hint’s in-app printer. Save and Copy link are separate actions. Subsequent screenshots show only a tappable, dismissible top prompt for four seconds. If local storage is unavailable, the first-use flag lasts for that session. All five languages have copy.

The Capacitor plugin listens for `UIApplication.userDidTakeScreenshotNotification` on the active app view. iOS sends an event without the image, so the plugin freezes only Hint’s view before the prompt appears. It skips presented native sheets. The pending image is held in memory and released on retrieval, dismissal, replacement, backgrounding or a ten-second timeout. Detection requires no Photos access. Only an explicit save uses the existing Photos flow.

Daily cards and saved tarot results use the receipt renderer. Their links encode the date, spread, ordered cards and orientations in a validated fragment on the configured download URL. Anyone with the link can see those fields. No question, chat, custom answer, score, name or account identifier goes into the URL. Hint displays the public cards in the recipient’s language without a new draw or history entry. Other screens use an app-only screenshot with a privacy reminder and a general download link. Visible personal information can still appear in that image, so the user reviews it before sharing.

Hint leans toward the printer light twice during 1.85 seconds of the existing feed. The gesture and glow are clipped above the slot, ignore touches and disappear with Skip. Reduced motion hides the gesture. The paper timing, receipt artwork, center layouts, tarot selection flow, Collection and Personalities are unchanged.

## Verification

| Check | Result |
| --- | --- |
| Focused Vitest run with two workers | **500 passed in 26 files**. Screenshot flow, app navigation, cold and warm links, receipt printer, tarot receipt export and room flow |
| `pnpm run typecheck:libs` at the root and `pnpm run typecheck` in `artifacts/hint` | Passed |
| `pnpm run mobile:build`, `pnpm exec cap copy ios`, `node scripts/check-ios-release.mjs --static` | Passed with build warnings including large chunks |
| iOS Swift source type check for arm64 Simulator and `plutil -lint` on the Xcode project | Passed |
| Xcode on iPhone 18 Pro and iPad Air 11-inch (M4), iOS and iPadOS 27.2 | Opened the first share page, observed the later prompt and expiry, printed the sample receipt and checked the ordinary screenshot preview. Reopened The Star, reversed Ace of Wands and The Lovers in order using the local link parser and receiver. |
| iPhone native actions | Copy confirmed. The share sheet showed “1 Link and 1 Image”. Cancelled without sending. |

The Xcode checks used isolated local builds with a separate bundle ID, synthetic data and the app’s actual UI and Capacitor plugin. The harness posted the UIKit screenshot notification through NotificationCenter. The images below are app-window captures from those running Simulators, resized for review. The harness is excluded from the commits.

The focused tests also exercise unavailable images, invalid links, privacy when a received reading covers a local one, immediate pointer-down Skip, reduced motion and printing again from a screenshot taken inside the printer. The final guard for replay after a printer unmount was tested and rebuilt after the Simulator captures.

## Verification after integration

The existing worktree, source backup and 22 Simulator captures were intact. The backup checksum matched. The integration moved the Daily screenshot hook to `DailyReceiptButton.tsx` and kept the deferred printer in `ScreenshotPage.tsx`. No further changes to the app were needed.

* On `c4224bb`, 303 focused tests passed across 22 files with normal test settings. The Xcode project lint and iOS static preflight passed. An initial run with the mobile build environment exported failed five existing language cases in `ReceiptShareDialog.test.tsx` because each expects an unset download URL. With that environment removed, all five passed.
* With the download URL configured, 79 focused tests passed across seven files on a source snapshot of `5152a49` inside this worktree. These covered screenshot sharing, result links, the native link handler, the Daily button, the deferred launcher, receipt sharing and Skip. The test counts overlap.
* CoreSimulator refused the connection during this recheck. The images below come from the original job builds. The merged app has not been run on a device or Simulator as part of this recheck.

## Remaining checks before release

1. On a signed physical iPhone and iPad, use hardware screenshot buttons, relaunch to confirm the prompt stays small, try Photos permission denied and allowed, and confirm image plus link delivery in a destination app. Additional themes, rotations and language combinations remain unverified.
2. Check installed and uninstalled routing for a sample such as `https://www.mydailyhint.com/download#cards=v1.2026-12-01.relationship.17-star.~ace-wands.6-lovers`. With an associated installation, the public spread should open in Hint. Without one, the URL targets the download page. The [existing release report](release-reliability-2026-12-12.md) records HTML at the Apple association endpoint and missing download content. Hosting and signed Universal Link routing remain unverified here. No production link or App Store delivery is claimed.

## Simulator comparisons

Select an image to open the larger capture. The before and after printing rows use matching capture times during the feed and after completion.

| State | iPhone | iPad |
| --- | --- | --- |
| Saved Daily card before the change | [<img src="share-simulator/iphone-before-card.jpg" width="155" alt="iPhone Saved Daily card before the change">](share-simulator/iphone-before-card.jpg) | [<img src="share-simulator/ipad-before-card.jpg" width="245" alt="iPad Saved Daily card before the change">](share-simulator/ipad-before-card.jpg) |
| First screenshot with the card's share version | [<img src="share-simulator/iphone-daily-preview.jpg" width="155" alt="iPhone First screenshot with the card's share version">](share-simulator/iphone-daily-preview.jpg) | [<img src="share-simulator/ipad-daily-preview.jpg" width="245" alt="iPad First screenshot with the card's share version">](share-simulator/ipad-daily-preview.jpg) |
| Later screenshot with the top prompt | [<img src="share-simulator/iphone-after-banner.jpg" width="155" alt="iPhone Later screenshot with the top prompt">](share-simulator/iphone-after-banner.jpg) | [<img src="share-simulator/ipad-after-banner.jpg" width="245" alt="iPad Later screenshot with the top prompt">](share-simulator/ipad-after-banner.jpg) |
| After the prompt expires | [<img src="share-simulator/iphone-after-gone.jpg" width="155" alt="iPhone After the prompt expires">](share-simulator/iphone-after-gone.jpg) | [<img src="share-simulator/ipad-after-gone.jpg" width="245" alt="iPad After the prompt expires">](share-simulator/ipad-after-gone.jpg) |
| Paper feed before the change | [<img src="share-simulator/iphone-before-print-1130.jpg" width="155" alt="iPhone Paper feed before the change">](share-simulator/iphone-before-print-1130.jpg) | [<img src="share-simulator/ipad-before-print-1130.jpg" width="245" alt="iPad Paper feed before the change">](share-simulator/ipad-before-print-1130.jpg) |
| Same point in the feed with Hint | [<img src="share-simulator/iphone-after-print-1130.jpg" width="155" alt="iPhone Same point in the feed with Hint">](share-simulator/iphone-after-print-1130.jpg) | [<img src="share-simulator/ipad-after-print-1130.jpg" width="245" alt="iPad Same point in the feed with Hint">](share-simulator/ipad-after-print-1130.jpg) |
| Finished receipt before the change | [<img src="share-simulator/iphone-before-print-5100.jpg" width="155" alt="iPhone Finished receipt before the change">](share-simulator/iphone-before-print-5100.jpg) | [<img src="share-simulator/ipad-before-print-5100.jpg" width="245" alt="iPad Finished receipt before the change">](share-simulator/ipad-before-print-5100.jpg) |
| Finished receipt with the change | [<img src="share-simulator/iphone-after-print-5100.jpg" width="155" alt="iPhone Finished receipt with the change">](share-simulator/iphone-after-print-5100.jpg) | [<img src="share-simulator/ipad-after-print-5100.jpg" width="245" alt="iPad Finished receipt with the change">](share-simulator/ipad-after-print-5100.jpg) |
| Screen without a shareable card | [<img src="share-simulator/iphone-raw-original.jpg" width="155" alt="iPhone Screen without a shareable card">](share-simulator/iphone-raw-original.jpg) | [<img src="share-simulator/ipad-raw-original.jpg" width="245" alt="iPad Screen without a shareable card">](share-simulator/ipad-raw-original.jpg) |
| App-only image in the share page | [<img src="share-simulator/iphone-raw-preview.jpg" width="155" alt="iPhone App-only image in the share page">](share-simulator/iphone-raw-preview.jpg) | [<img src="share-simulator/ipad-raw-preview.jpg" width="245" alt="iPad App-only image in the share page">](share-simulator/ipad-raw-preview.jpg) |
| Reopened spread with the middle card reversed | [<img src="share-simulator/iphone-letter.jpg" width="155" alt="iPhone Reopened spread with the middle card reversed">](share-simulator/iphone-letter.jpg) | [<img src="share-simulator/ipad-letter.jpg" width="245" alt="iPad Reopened spread with the middle card reversed">](share-simulator/ipad-letter.jpg) |
