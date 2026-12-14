# Native launch

**Ready for Scan App Features to merge the native cleanup and profiling tools.** Branch `job/launch-native-1214`, based on `49b36378`. The app changes are in `030a5ffe` and the profiling fixture is in `ba986681`, `0aa45736` and `444fbe96`. No merge was made.

**Native launch speed 7/10 before, 7/10 after.** Returning Begin still misses the 2.5 s target by 1.46 s. First Skip has just 27 ms of headroom against 4 s, and the baseline also meets that median. Neither change establishes a reliable speedup. The prior 8/10 covered the welcome experience, including the shorter, skippable animation. This score measures launch speed against the two time targets.

## Release Simulator

[All 80 records](launch-native/launches.csv) · [Repeat the measurement](launch-native/README.md)

Each number below is a median in milliseconds over 20 fresh app processes. The same iPhone 18 Pro Max Simulator, iOS 27.2, ran both builds in an alternating order. The local app data for a first visit and a return to the unfinished welcome match the [prior benchmark](handoff-launch-time.md). An enrolled return to Today is a different path.

| Time in ms | First before | First after | Return before | Return after |
| --- | ---: | ---: | ---: | ---: |
| Process to Skip | 3,977.37 | 3,973.02 | 3,989.66 | 3,962.83 |
| Process to Begin | 6,399.64 | 6,422.67 | 3,991.09 | 3,964.49 |
| Process to constructor | 394.85 | 395.04 | 396.84 | 394.93 |
| Process to app delegate | 405.78 | 406.44 | 408.09 | 406.75 |
| Crash marker startup | 0.58 | 0.59 | 0.60 | 0.60 |
| Marker ready to WebView factory | 30.93 | 30.71 | 32.01 | 30.60 |
| Process to WebView factory | 437.94 | 438.96 | 442.53 | 436.95 |
| WebView construction | 32.76 | 32.95 | 32.46 | 33.51 |
| WebView created to Capacitor bridge ready | 5.24 | 5.58 | 4.90 | 5.61 |
| Custom plugin registration, including probe | 0.42 | 0.39 | 0.42 | 0.39 |
| Process to WebKit loading signal | 478.61 | 481.50 | 483.23 | 479.93 |
| Process to scene connection | 2,039.21 | 2,096.91 | 2,041.05 | 2,063.81 |
| Process to viewDidAppear | 2,273.05 | 2,307.49 | 2,273.69 | 2,276.23 |
| WebKit loading signal to first page | 3,246.10 | 3,239.75 | 3,218.24 | 3,218.71 |
| Process to first local navigation | 3,714.69 | 3,729.11 | 3,698.71 | 3,706.33 |
| Navigation to Begin | 2,695.50 | 2,702.50 | 283.50 | 282.50 |
| Welcome mount to Begin | 2,543.50 | 2,543.50 | 95.00 | 115.00 |

**First Skip** ranged from 3.806 to 4.609 s before and 3.847 to 5.188 s after. Ten of 20 beat 4 s before and 11 of 20 after. The median improved by 4 ms. The longest updated wait from welcome mount to Begin was 2.564 s, so all 20 were under 3 s for that interval.

**Returning Begin** ranged from 3.796 to 4.749 s before and 3.753 to 5.191 s after. No return met 2.5 s on either build. The median improved by 27 ms. Even the fastest updated return reached local navigation at 3.563 s.

Within each matched pair, the update was faster on 11 of 20 first visits and 13 of 20 returns. The median paired differences were 21 ms and 31 ms faster, respectively. Exploratory two-sided exact sign tests give p = 0.824 and p = 0.263. Neither result is statistically significant. The same host ran every trial, so changing load could affect successive pairs.

The earlier 3.88 s figure was the median to the first page in a separate Simulator session. The matched comparison above uses the same session for both builds. The first profiling run on the baseline was stopped after 23 launches when several other builds and Simulators were active. That run located early startup delays. No samples from it appear in the matched comparison. Every timed pair in the complete run is retained, including outliers.

The process, WebKit and scene clocks overlap. The first scene uses the same controller that the delegate started warming. The loading signal is observed through WKWebView.isLoading, and the local navigation starts at the document time origin. The difference includes system scheduling. Do not add the columns or treat the interval as WebKit CPU time.

## Profiling evidence

The [native signposts](../artifacts/hint/scripts/launch-time/Probe.swift) show that the WebView began loading before scene connection in all 80 launches. Across 40 updated processes, the median from app delegate to WebKit loading was 74 ms. The call that initiates the page load took 2.8 ms. The median from the loading signal to scene connection was 1.58 s and from scene connection to local navigation was 1.64 s. The app calls Capacitor’s local load directly without waiting for the scene or a server.

The [earlier paired run](launch-native/targeted.csv) also completed 80 measurements. It showed a 160 ms difference before the first C constructor. Xcode attached Main Thread Checker and log redirection to the updated app as its test target. The baseline ran by bundle identifier. The [independent test host](launch-native/README.md#how-the-test-runner-affects-launch) ran both installed apps by bundle identifier for the comparison above. The same pre-constructor gap fell below 2 ms.

The [WebKit process log](launch-native/processes.csv) from the earlier run covers the updated target only. Across 40 launches the GPU, networking and WebContent processes started concurrently in 1.63, 1.67 and 1.64 s at the median. WebContent startup was reported 86 ms after scene connection. Another 1.43 s elapsed before navigation. Keyboard and accessibility services were active during that period. These logs cannot establish which work blocked navigation.

A [separate four-launch check](launch-native/focus.csv) toggled initial keyboard focus on the test host. Returning Begin took 6.21 and 4.66 s with focus off and 4.70 and 4.51 s with focus on. The first disabled trial was also the host’s first launch. This small check gives no reason to alter the shipping app’s focus behavior.

## Where startup work went

* The app already starts its one WebView at app delegate initialization when protected data is available. The new code creates the same HintBridgeViewController directly. Its superclass builds the view. The Main storyboard had only this controller, with no connected outlets. It remains bundled for the release preflight but is no longer decoded on launch. The iOS launch storyboard, protected-data check, scene handoff, reconnection and link forwarding are unchanged.
* Speech installs interruption and background observers under its existing command lock just before queuing the first start. A pending start can still be cancelled. The audio engine was already created only on a recording request. The photo library was already accessed only through explicit permission and save methods.
* The crash marker stays active from launch. On a clean launch, the previous-crash check no longer reads the error history file. A previous crash, a new error or Copy report loads the history on the existing serial queue. Reminders open the system notification center only when checking, requesting or replacing reminders.
* All six custom plugins still register before navigation so Capacitor can export the real JavaScript methods to the first document. The table below combines both welcome states, 40 observations per build. The probe and signpost overhead are included.

| Registration in ms | Before | After |
| --- | ---: | ---: |
| Probe and speech | 0.254 | 0.246 |
| Failure report | 0.039 | 0.035 |
| Device credential | 0.032 | 0.026 |
| Photos | 0.024 | 0.029 |
| Screenshot listener | 0.029 | 0.031 |
| Reminders | 0.034 | 0.026 |
| Custom plugins | 0.424 | 0.392 |

## Verification and limits

The bundled mobile interface rebuilt byte-for-byte across 776 assets. The instrumented targets, independent host, UI test and shipping Swift sources typechecked for Simulator. The iOS preflight, intro lock, eight permission and release checks, crash marker and report checks, 110 focused app tests across ten files and three fixture tests passed. The new collector also reproduced the previous 80-row CSV exactly.

Both complete Release XCUITests finished without errors or failures. I reviewed [ten screenshot pairs](launch-native/README.md#simulator-captures). The welcome text, layout, settled mascot and controls match. The mascot has yet to appear in the earliest return captures on both builds. It is present at the 950 ms capture. The separate Skip probes activated the control and found the tester input and “Connect to the private beta” heading in all four checks. Those screenshots show the transition before the form paints.

**Jack or hardware.** Trace WebContent startup and the delay from process startup to the first local navigation in Instruments. Compare a fresh install, an enrolled return, a locked-to-unlocked launch and a cold deep link. Check voice interruption during a pending start, reminder permissions and the crash report prompt on hardware. No live service, physical device, deployment, upload or merge was used.
