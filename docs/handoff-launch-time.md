# Launch time

**Ready for Scan App Features to merge.** Branch `job/launch-time-1213` starts at `a6f71dd2`. The timed app includes `75b91ea8`, `22b3b31b` and `c085df84`. The fixture and evidence are separate from the shipped app.

**7.5/10 before, 8/10 after.** This private demo score credits faster median taps and reliable Skip on relaunch. Both time targets still need work.

## Release Simulator results

Each figure is an independent median in milliseconds over 20 fresh processes on an iPhone 18 Pro Max Simulator, iOS 27.2. All 80 measured processes reached Begin. The first actionable control is Skip intro on a first launch. On return, Begin is available without replaying the flight.

| Measurement (ms) | First before | First after | Return before | Return after |
| --- | ---: | ---: | ---: | ---: |
| Process to Skip | 4,969.8 | 4,105.6 | 4,950.7 | 4,092.5 |
| Process to Begin | 7,487.0 | 6,532.6 | 4,952.8 | 4,094.0 |
| Process to native constructor | 572.6 | 559.8 | 574.1 | 560.2 |
| Process to app delegate | 584.9 | 571.4 | 587.4 | 571.2 |
| Process to scene connection | 2,257.7 | 2,239.5 | 2,300.0 | 2,339.2 |
| Process to bridge registration complete | 2,334.3 | 643.4 | 2,376.3 | 644.0 |
| Custom plugin registration | 0.3 | 0.2 | 0.3 | 0.3 |
| Bridge registration to navigation | 2,351.4 | 3,213.1 | 2,325.5 | 3,218.3 |
| Process to WebView navigation | 4,667.8 | 3,850.0 | 4,654.2 | 3,875.3 |
| Navigation to document response end | 52.0 | 15.0 | 52.0 | 15.0 |
| Script load and parse window | 80.5 | 55.0 | 78.0 | 51.5 |
| Entry evaluation to data start | 9.0 | 7.0 | 9.0 | 6.5 |
| Local data | 4.0 | 4.0 | 3.0 | 4.0 |
| Data ready to welcome mount | 46.0 | 39.5 | 38.5 | 40.0 |
| Navigation to welcome mount | 198.5 | 133.5 | 186.5 | 130.5 |
| Mount to Begin including any flight | 2,660.0 | 2,541.5 | 99.0 | 98.0 |
| Navigation to Begin | 2,842.5 | 2,671.0 | 287.5 | 233.0 |

First Skip improved by **864.2 ms** (17.4%). Its median exceeded 4 s by 105.6 ms. Four of 20 launches beat that target. Returning Begin improved by **858.8 ms** (17.3%). The fastest return reached WebView navigation at 3.74 s, already 1.24 s past the 2.5 s target. The longest first-launch interval from welcome mount through Begin was **2,556 ms** after the update. All 20 were within 3 s.

The clock starts at process creation. **Begin** includes delivery of the timing message to native code. Skip uses the WebView clock. Both controls must be enabled, unobstructed at the center and outside any inert parent for two consecutive frames. Begin also requires its containing action area to reach 95% opacity. The control itself can still be fading. Only the separate screenshot checks activate Skip.

Bridge registration finished before scene connection in all 40 updated launches and after scene connection in all 40 baseline launches. WebKit can now start while UIKit connects the scene. The interval from registration to navigation grows because the bridge is ready earlier, while the actual navigation starts sooner. The custom scheme exposes no separate timing for entry script bytes. The load and parse row includes stylesheet waits, JavaScript delivery, parsing and scheduling. Data measures local identity and language startup with remote fetches blocked. Intervals are medians of different observations and do not add up to the median total.

First launches start with empty web storage. Returning launches have the greeting flags set with setup unfinished, matching the earlier welcome benchmark. These are new processes on a booted Simulator with warm OS and WebKit caches. The baseline ran first. Some baseline launches coincided with Explore first checks on the SE, so host load could account for part of the difference. All samples are included. First Skip ranged from 4.64 to 10.01 s before and 3.87 to 4.36 s after. Returning Begin ranged from 4.67 to 7.81 s before and 3.96 to 4.62 s after. See the [80 samples](launch-time/launches.csv), [method and fixture](launch-time/README.md) and [light and dark comparisons](launch-time/README.md#simulator-screenshots).

## What changed

* The app delegate loads the existing storyboard controller early when protected data is available. The first scene takes that controller once, creates its own window and forwards launch links to Capacitor. An unprepared or reconnected scene can still create its own controller. Removing automatic Main loading avoids a second WebView. LaunchScreen remains in place.
* The iOS root route resolves before mounting the router. The welcome no longer draws a second sky behind its opaque background or starts timers for an invisible intro. The 1,600-star flight sky is created only during an actual flight or replay.
* If animation frames stall, the welcome releases Begin at 2,550 ms from layout, with 300 ms left for its longest fade and 150 ms for scheduling. Reduced motion bypasses the wait. Skip remains available throughout and records the greeting before leaving for tester entry. It also works if storage throws.

## Checks and follow-up

Both Xcode Release runs completed with zero failures or errors. Each produced 45 records, including 40 timed samples, two warm-ups and three checks excluded from timing. The collector accepted the complete dataset and rejected incomplete, duplicate, mixed-model, invalid-state, script-error, timeout and out-of-order samples.

All ten screenshot pairs were reviewed. In the separate relaunch checks, the old app replayed the flight after Skip. The updated app showed Begin in both themes without a replay, with the greeting flag saved and setup still unfinished.

The targeted suite passed 242 tests in 21 files, plus eight native release preflight tests. TypeScript, the launch intro check, static iOS release checks and the mobile Release bundle build passed. Coverage includes first launch, returning welcome, explicit replay, reduced motion, a stalled renderer, blocked storage, a restart from the tester form, route preservation, and rejection of duplicate storyboard loading.

**Jack or real hardware.** Measure a fresh install and an enrolled return to Today on a phone, including a cold WebKit process. Check startup before and after unlocking, reconnecting a scene and opening a deep link. Trace the time between WebKit setup and the first local navigation. Most of the remaining wait occurs before the app script can run. No physical device, deployment, upload or merge was used for this work.
