# Today and return visits

Branch `job/today-8-1212` starts at `22dd694`. The app changes and tests are in `72043d0`. Scan App Features owns integration. No merge, push, deployment or phone installation.

**Review status** is 7.0/10 before and 7.5/10 provisional after. The previous estimate is in [the quality review](quality-goal.md). An 8 needs the post-change iPhone check, including recovery from a failed read.

## What changed

The existing line below “Your Hint is waiting” now shows the most recent earlier Daily letter stored for this profile. It uses the saved calendar day, translates the card into the current language, and adds the year when needed. A first visit or cleared history keeps the original welcome line. Turning today's card replaces the line with today's answer.

Preparing and Offline offer Retry in the existing action and the check-in controls, including the calendar. A retry during a pending read can make one fresh read if the first returns a startup failure. A refused request, including a rate limit, cannot do that. Reading never turns the card. A failed turn gets its own deliberate Retry. An already opened card stays available while the phone reconnects.

The SE baseline showed the dock mascot in front of the check-in calendar. The calendar now pauses the decoration layer until the dialog unmounts. This keeps the bottom action clear through the closing animation. Today’s centre layout and all Daily and Astrology layouts are unchanged.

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

The first Xcode run produced 31 usable [iPhone SE captures](review-today-colours/largest/iphone-se) at the largest system text setting. [The earlier app](review-today-colours/largest/iphone-se/9a5361f) predates Dynamic Type support. Its first light Today frame was still fading in and was excluded. [The candidate](review-today-colours/largest/iphone-se/22dd694) uses the larger type. The [earlier calendar](review-today-colours/largest/iphone-se/9a5361f/light-calendar.jpg) shows the mascot over the action. The [candidate calendar](review-today-colours/largest/iphone-se/22dd694/dark-calendar.jpg) shows the same issue over the stats.

Post-change captures, standard text comparisons and the iPhone 18 Pro Max run are still pending. The fixtures run inside an isolated iOS Debug app with real HomeDashboard and DailyPullView components, the app shell, local sample letters and controlled network responses. They use no live account.

## Checks

All 230 focused tests in 20 files passed. The app type check and mobile build also passed. Local build settings use the public configuration fixture from `scripts/check-live-release.test.mjs`. Existing canvas warnings in component tests, source map notices and the bundle size warning remain.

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
