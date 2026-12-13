# Explore first · 13 December 2026

Ready for Scan App Features to review and merge `job/explore-first-1213` from `a6f71dd2`. I rate confidence in this path **7/10 before, 8.5/10 after**. The branch adds tests and evidence. The app UI and behavior are unchanged.

**Explore first worked in all four candidate checks and all four reruns.** With the tester field blank, the button opens service consent. Agree and continue opens Today with Connect still available. Daily opens from the dock. No name, birthday or invite was needed.

The [previous check](integration-log-1212.md#1623--final-simulator-build) recorded Device Hub rejecting a simulated tap. This points to the driver. We could not establish why Device Hub rejected that particular gesture. In a separate [SE pilot](explore-first/pilot-se-light.jpg) the test looked for Begin at 2.336 seconds while the opening animation still covered it. The driver now waits for a stable, visible, enabled target and checks the center in both WebKit and UIKit before sending a native tap.

## Simulator evidence

Each row is a fresh process on iOS 27.2. Before and after refer to the Explore first tap. I reviewed all 20 app-window captures. The button was fully visible without scrolling, 327 × 44 points on SE and 382 × 48 on Pro Max.

| Simulator | Start | Before Explore | After Explore | After consent | Dock |
| --- | --- | --- | --- | --- | --- |
| iPhone SE, light | [Begin](explore-first/se/light/welcome.jpg) | [Invite](explore-first/se/light/invite.jpg) | [Consent](explore-first/se/light/consent.jpg) | [Today](explore-first/se/light/today.jpg) | [Daily](explore-first/se/light/daily.jpg) |
| iPhone SE, dark | [Begin](explore-first/se/dark/welcome.jpg) | [Invite](explore-first/se/dark/invite.jpg) | [Consent](explore-first/se/dark/consent.jpg) | [Today](explore-first/se/dark/today.jpg) | [Daily](explore-first/se/dark/daily.jpg) |
| iPhone 18 Pro Max, light | [Begin](explore-first/max/light/welcome.jpg) | [Invite](explore-first/max/light/invite.jpg) | [Consent](explore-first/max/light/consent.jpg) | [Today](explore-first/max/light/today.jpg) | [Daily](explore-first/max/light/daily.jpg) |
| iPhone 18 Pro Max, dark | [Begin](explore-first/max/dark/welcome.jpg) | [Invite](explore-first/max/dark/invite.jpg) | [Consent](explore-first/max/dark/consent.jpg) | [Today](explore-first/max/dark/today.jpg) | [Daily](explore-first/max/dark/daily.jpg) |

Both Xcode test reports passed with zero failures and zero skips. The isolated Simulator app used the bundled mobile entry, fresh local and session storage and English in each app theme. XCTest delivered 16 trusted taps across the four paths. Explore first completed onboarding, leaving consent unset until the next tap. Only the readiness probe ran. The fixture returned HTTP 503 locally, so no live service, enrollment or profile request took place.

## Packaged XCTest reruns

I repeated the path using the committed test, in two separate Debug Simulator builds. Each ran one test through both themes with zero failures and zero skips. I reviewed all 20 XCTest attachments. Both sets show the same transition with an empty invite field.

| Simulator | App sources | Bundled entry | XCTest evidence |
| --- | --- | --- | --- |
| iPhone SE | Candidate `a6f71dd2` | `index-BRUFsT6R.js` | [Light and dark](explore-first/fixture-candidate-se.jpg) |
| iPhone 18 Pro Max | Launch changes through `c085df84` | `index-D26FTxVq.js` | [Light and dark](explore-first/fixture-launch-max.jpg) |

The Max check used a temporary copy of the final launch job’s AppDelegate, SceneDelegate, Info.plist and mobile build. No branches were merged. I checked the delegate files and plist against each source revision, accounting for the SE test app display name. All 775 assets beside the entry HTML matched their respective mobile builds byte for byte. Only the test observer was added to the HTML. The first attempt to build the temporary Max copy stopped before testing because its debug configuration file was missing. Restoring the file from the launch worktree fixed the build.

## Repeat the checks

The [app tests](../artifacts/hint/src/App.firstRun.test.tsx) cover the blank-code path and a blocked storage write followed by a successful retry. All 62 tests across these four suites passed. The app TypeScript check passed. Start at the repository root with workspace dependencies installed.

```sh
cd artifacts/hint
node node_modules/vitest/vitest.mjs run --maxWorkers=2 \
  src/App.firstRun.test.tsx src/components/app/TesterInviteGate.test.tsx \
  src/components/app/OnboardingGate.release.test.tsx src/components/app/ServiceConsentGate.test.tsx

VITE_API_BASE_URL=https://api.invalid VITE_HINT_PUBLIC_URL=https://hint.invalid \
  VITE_HINT_DOWNLOAD_URL=https://hint.invalid/download \
  node node_modules/vite/bin/vite.js build --mode mobile
python3 scripts/explore-first/prepare.py
```

Open the printed temporary project in Xcode. Select the Explore scheme, choose iPhone SE Simulator and press Command U. Repeat on iPhone 18 Pro Max Simulator. The [test](../artifacts/hint/scripts/explore-first/ExploreTests.swift) launches both themes and saves screenshots as XCTest attachments. The [setup](../artifacts/hint/scripts/explore-first/prepare.py) uses a separate bundle ID, restricts the copied project to Simulator and leaves the real Xcode target untouched. The observer never clicks controls or selects routes.

Jack can check touch and VoiceOver on a physical device separately. Live readings still require a valid tester code and a reachable service.
