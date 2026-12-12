# Today and return visits

**Scan App Features** should hold `job/today-8-1212` until the final standard-size date check below. The branch starts at `22dd694`. The app changes and tests are in `72043d0`, `1b33b9b`, `715385c` and `e1a7525`. No merge, push, deployment or phone installation was performed here.

**Demo assessment** moved from [7/10](quality-goal.md) to a provisional 8/10 based on the Simulator comparisons and the two recovery paths. Physical reconnection and day rollover still need a phone.

## Final date check

The [standard SE capture](review-today-colours/standard/iphone-se/after/light-today.jpg) at `715385c` showed “Dec 11” intact but touching the edge of the card. A separate text-only follow-up in `e1a7525` reduces the available line on SE from 194 to 170 pt. With the measured 23 pt left inset and card edge at 208 pt, the expected gap is 15 pt. Pro Max keeps its 195 pt cap. The fix excludes enlarged text and iPad.

The Mac locked before the updated Simulator run. Recheck standard light and dark on both phones with the latest build, including Today, Preparing, Offline, Retry recovery and the scrolled tile view. Replace the standard after screenshots when verified. The largest-size captures remain applicable.

## What changed

The existing line below “Your Hint is waiting” now shows the most recent earlier Daily letter stored for this profile. It uses the saved calendar day, translates the card into the current language, and adds the year when needed. A first visit or cleared history keeps the original welcome line. Turning today's card replaces the line with today's answer.

Preparing and Offline offer Retry in the existing action and the check-in controls, including the calendar. A retry during a pending read can make one fresh read if the first returns a startup failure. A refused request, including a rate limit, cannot do that. Reading never turns the card. A failed turn gets its own deliberate Retry. An already opened card stays available while the phone reconnects.

The SE baseline showed the dock mascot in front of the check-in calendar. The calendar now pauses the decoration layer until the dialog unmounts. This keeps the bottom action clear through the closing animation.

At larger iPhone text sizes, the opened letter now wraps beside the card and continues across the full available width below it. The card keeps its position and tap target. At standard size, the previous letter date stays together. The two Your Spaces links use the existing caption and compact text scales at larger sizes on iPhone. The centre layout, tile grid and iPad layouts stay in place.

## Colour review

I compared `9a5361f`, b2's colour change `f4ad68c` and the candidate. The only b2 changes to these pages were in Today and its check-in calendar. Daily's own card and date strip had no b2 colour edit to undo.

The tests use b2's sky samples, the actual gradient stops and translucent tints. The thresholds are 4.5 for small text and 3 for large text. These are calculated contrast ratios on representative surfaces. The moving sky still needs a device check.

| Original colour and surface | Ratio | Decision |
| --- | ---: | --- |
| Light italic title on the sky | 3.20 | Restored |
| Light letter copy on the sky | 6.56 | Restored |
| Light details link on the sky | 4.59 | Restored |
| Dark italic title on the sky | 4.17 | Restored |
| Dark letter copy on the sky | 4.85 | Restored |
| Dark reveal pill at its lightest stop | 4.66 | Restored |
| Light reveal pill at its darkest stop | 4.46 | Kept b2 |
| Light score on the sky | 2.67 | Kept b2 |
| Light tile description on the sky | 3.83 | Kept b2 |
| Dark calendar date under the selected tint | 4.40 | Kept b2 |
| Dark calendar caption over the stats tile | 4.19 | Kept b2 |

Original heading, check-in, calendar and night action colours also return where they meet the same thresholds. The 44 pt targets remain in place.

## Simulator evidence

I compared the light and dark pairs at both system text settings in the iOS Simulator. The isolated Debug app used HomeDashboard, DailyPullView and the app shell with sample letters and controlled responses. No live account was used. All 226 screenshots are under [review-today-colours](review-today-colours). The `9a5361f` build predates Dynamic Type support. The largest after captures use `1b33b9b` for the top views and `715385c` for the scrolled tiles. Standard text uses `715385c` for the after views.

| iPhone and text | Colour reference | Before | After |
| --- | --- | --- | --- |
| SE, standard | [9a5361f (16)](review-today-colours/standard/iphone-se/9a5361f) | [22dd694 (18)](review-today-colours/standard/iphone-se/22dd694) | [after (22)](review-today-colours/standard/iphone-se/after) |
| 18 Pro Max, standard | [9a5361f (16)](review-today-colours/standard/iphone-18-pro-max/9a5361f) | [22dd694 (18)](review-today-colours/standard/iphone-18-pro-max/22dd694) | [after (22)](review-today-colours/standard/iphone-18-pro-max/after) |
| SE, largest | [9a5361f (18)](review-today-colours/largest/iphone-se/9a5361f) | [22dd694 (20)](review-today-colours/largest/iphone-se/22dd694) | [after (20)](review-today-colours/largest/iphone-se/after) |
| 18 Pro Max, largest | [9a5361f (16)](review-today-colours/largest/iphone-18-pro-max/9a5361f) | [22dd694 (20)](review-today-colours/largest/iphone-18-pro-max/22dd694) | [after (20)](review-today-colours/largest/iphone-18-pro-max/after) |

The [SE calendar before](review-today-colours/largest/iphone-se/22dd694/dark-calendar.jpg) shows the mascot covering the stats. The [same calendar after](review-today-colours/largest/iphone-se/after/dark-calendar.jpg) and [scrolled Retry action](review-today-colours/largest/iphone-se/after/light-calendar-action.jpg) are clear. At standard size the mascot also clears the [bottom action](review-today-colours/standard/iphone-se/after/light-offline-calendar.jpg).

The opened sample letter at the largest size went from eight lines to five. Its available width below the card increased from 167 to 323 pt on [SE](review-today-colours/largest/iphone-se/after/light-opened.jpg) and from 195 to 378 pt on [18 Pro Max](review-today-colours/largest/iphone-18-pro-max/after/dark-opened.jpg). The card bounds match the candidate in every opened and saved pair. At the largest size the SE still needs scrolling to read past the dock. The [two link captions](review-today-colours/largest/iphone-se/after/dark-today-rooms.jpg) keep whole English words without changing the two-column grid.

At standard text the driver tapped Retry in both [Offline](review-today-colours/standard/iphone-se/after/light-offline-recovered.jpg) and [Preparing](review-today-colours/standard/iphone-18-pro-max/after/dark-preparing-recovered.jpg) on each phone in both themes. All eight attempts made a fresh read, issued zero open requests and returned to the sealed card. The largest-size captures also show Retry in both states.

Daily appears here for the colour comparison only. Its enlarged date-strip labels still split on this isolated branch. Use `job/daily-8-1212` for the Daily fix.

## Checks

All 233 focused tests in 20 files passed. Type checking, the mobile build, static iOS release checks and an unsigned arm64 Xcode Debug build passed. All 768 bundled files matched the mobile build. Local build settings use the public configuration fixture from `scripts/check-live-release.test.mjs`. Existing canvas warnings in component tests, source map notices and the bundle size warning remain.

```sh
node_modules/.bin/tsc --build lib/api-client-react
pnpm --filter @workspace/hint run typecheck
pnpm --filter @workspace/hint exec vitest run --maxWorkers=2 \
  src/modules/home src/modules/features/DailyPullView src/lib/dailyRestore.test.ts \
  src/lib/dailyReceipts.test.ts src/lib/dailyTarotReceipts.test.ts \
  src/components/app/controls.test.tsx src/App.firstRun.test.tsx \
  src/App.accessibility.test.tsx src/App.ipad.test.tsx
pnpm --filter @workspace/hint run mobile:build
```

## Integration and phone check

If the separately held local-date branch is approved, preserve its optional daily key and pass this branch's pending-retry flag as a separate argument to `watchDailyCard`. Today should pass both the current day and the flag. Daily only needs its day. The candidate still uses its existing UTC rollover.

On a phone, check the next day with a previously opened letter. Switch Airplane Mode on and off before opening and after saving. Tap Retry and confirm the card stays sealed until a separate reveal, the saved letter still opens and check-in credit appears once. Check the calendar at the largest text size.
