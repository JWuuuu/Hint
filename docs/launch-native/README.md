# Native launch profile

[Handoff](../handoff-launch-native.md) · [Matched launch records](launches.csv)

## What runs

The [Simulator fixture](../../artifacts/hint/scripts/launch-time/prepare.py) instruments a temporary copy of the iOS target. The app target and its release signing settings are untouched by the fixture. Its Release test scheme runs without a debugger. HTTP, HTTPS and API requests are blocked in the test copy. Both builds use the same bundled mobile assets. There is no remote service in the timing path.

The [Swift recorder](../../artifacts/hint/scripts/launch-time/Probe.swift) emits signpost events to Points of Interest under `com.mydailyhint.profiling` using the name `Launch`. The public field contains only a fixed stage name. Open that subsystem in Instruments to inspect a run. The recorder also writes each stage time directly into the test result JSON. This lets both series use the same clock without attaching a profiler. The events, C clock, JSON writer, web probes and screenshot capture are excluded from the shipping target.

* The process start is the kernel creation time of the process. A C constructor, the app delegate, crash marker setup, creation of the actual WKWebView, bridge registration, Capacitor's viewDidLoad, WebKit's first isLoading signal, scene connection and first viewDidAppear have separate timestamps.
* The interval after the crash marker through the start of WebView construction includes controller creation, bridge configuration and any scheduling delays. It cannot isolate storyboard decoding.
* The WebView constructor is measured around the superclass call. The interval from its return to capacitorDidLoad includes the rest of Capacitor's view setup, built-in plugin registration, JavaScript exports and bridge construction. It cannot isolate each built-in plugin.
* Six sequential marks cover the custom plugins. The first interval also includes registering the probe. Signpost overhead is included. Sub-millisecond differences here are descriptive.
* WebKit loading to the first page is measured from the first positive isLoading observation to the local document's performance.timeOrigin. This interval includes process and system scheduling and overlaps scene connection. It measures elapsed time, including waits. Signposts cannot assign all of it to one process.
* The [web probe](../../artifacts/hint/scripts/launch-time/probe.js) records the first local navigation, document end, entry script, identity and language initialization, and the welcome controls. Script delivery, stylesheet waits, scheduling and parsing share an interval because no separate script timing is exposed for this custom scheme.
* [Skip intro and Begin](../launch-time/README.md#what-the-clock-measures) must be enabled, outside inert parents, unobstructed at the center and reachable for two consecutive frames. Begin's action area must reach 95% opacity. Skip uses the web timestamp. Begin includes receipt of the timing message by native code. The measured launches check readiness without pressing the control. A separate run activates Skip and requires the tester form.

The [test](../../artifacts/hint/scripts/launch-time/Tests.swift) launches each binary in a fresh process. Initial and returning here refer to the welcome state. The initial state clears local and session storage. Returning sets the two greeting flags and leaves onboarding unfinished. The booted Simulator retains OS and WebKit caches. An enrolled return to Today and a full reinstall require separate measurements.

## Reproduce the paired run

Use a checkout at `49b36378` and one at the launch branch. Install the locked dependencies and use the same Swift package cache in both. From each checkout's `artifacts/hint` directory, build the bundled mobile interface with Node 24.

~~~sh
VITE_API_BASE_URL=https://api.invalid \
VITE_HINT_PUBLIC_URL=https://hint.invalid \
VITE_HINT_DOWNLOAD_URL=https://hint.invalid/download \
node node_modules/vite/bin/vite.js build --mode mobile
~~~

Run the following from the launch branch's `artifacts/hint` directory. Set `BASE_HINT` to the baseline's built `artifacts/hint` folder. Set `SIMULATOR_ID` to the explicit UDID of the booted iPhone 18 Pro Max Simulator. The temporary app targets and test host are restricted to iOS Simulator. Use a reserved Simulator, since the first-run cases clear storage in their own test copies.

~~~sh
set -eu
before=$(python3 scripts/launch-time/prepare.py before --hint "$BASE_HINT")
after=$(python3 scripts/launch-time/prepare.py after --paired)
driver=$(python3 scripts/launch-time/prepare.py driver)
run=$(mktemp -d)
mkdir "$run/results"
xcodebuild build -project "$before" -scheme LaunchRelease -configuration Release \
  -destination "platform=iOS Simulator,id=$SIMULATOR_ID" \
  -derivedDataPath "$run/base" -disableAutomaticPackageResolution
xcrun simctl install "$SIMULATOR_ID" "$run/base/Build/Products/Release-iphonesimulator/App.app"
xcodebuild build -project "$after" -scheme LaunchRelease -configuration Release \
  -destination "platform=iOS Simulator,id=$SIMULATOR_ID" \
  -derivedDataPath "$run/updated" -disableAutomaticPackageResolution
xcrun simctl install "$SIMULATOR_ID" "$run/updated/Build/Products/Release-iphonesimulator/App.app"
touch "$run/start"
xcodebuild test -project "$driver" -scheme LaunchRelease -configuration Release \
  -destination "platform=iOS Simulator,id=$SIMULATOR_ID" \
  -derivedDataPath "$run/paired" -parallel-testing-enabled NO -disableAutomaticPackageResolution
for id in com.mydailyhint.lt1213 com.mydailyhint.lt1213.after
do
  data=$(xcrun simctl get_app_container "$SIMULATOR_ID" "$id" data)
  find "$data/Documents" -name 'p3-*.json' -newer "$run/start" -exec cp {} "$run/results/" \;
done
python3 scripts/launch-time/collect.py --paired "$run/results" > "$run/launches.csv"
python3 -B scripts/launch-time/test_profile.py
~~~

The local run used Xcode's Test action with cached, path-based Swift packages. The temporary projects were NativeStart for the original app, NativePairs for the updated app and NativeEven for the independent driver. To separate results from prior passes, the temporary bundle IDs used `native1214` in place of `lt1213`. The same prefix was changed from `native1214-` to `p3-` on the local copies of JSON filenames for collection. No timestamps or contents changed.

In each series both builds get two unmeasured warm-ups. For even zero-based pairs, run baseline first launch, updated first launch, updated return and baseline return. Odd pairs reverse which state goes first. Each state goes first on each build ten times. Keep the full 80 records, including outliers. Exclude the four warm-ups and six separate capture launches. An interrupted series must be rerun. The [collector](../../artifacts/hint/scripts/launch-time/collect.py) rejects missing samples, duplicate pairs, bad timing order, wrong welcome states, mixed runtimes and incorrect interleaving.

## How the test runner affects launch

The [initial series](targeted.csv) paired an installed baseline with Xcode's designated target. To reproduce it, use `"$after"` as the project for the Test action above and collect that series into its own folder. The Xcode session log showed Main Thread Checker and log redirection for the designated target. The baseline was launched by bundle identifier. This is an unequal comparison even with the debugger disabled. The separate [driver](launches.csv) puts both installed apps on the same launch path. Its test target has a third bundle identifier. Only the two installed builds launch during measurement. Keep these data sets separate.

[WebKit process timings](processes.csv) come from the targeted app's Xcode standard output. The neutral run does not direct either app's output into the test log. Match each `[Process]` line containing `seconds to launch` to the measured PID, convert seconds to milliseconds, then subtract the matching scene, appearance and navigation clock readings. These messages arrive from the app's perspective and can include scheduling delays. GPU, networking and WebContent launch concurrently. The timestamp on the WebContent process message identifies when the app reported process startup. The document can become ready later.

## Keyboard focus trial

After both measured builds finish, the driver launches its own test host four times. The [host records](focus.csv) use the order off, on, on, off. Each signpost checks Capacitor’s actual `hasInitialFocus` setting for a returning welcome. The host uses the normal setting unless its test key begins with `focus-off-`. These four launches use Xcode’s target diagnostics. The first one is the first launch of the host. Compare these only within this trial. The host never enters the matched launch CSV. To collect these files separately, use the `com.mydailyhint.lt1213.host` data container and match `p3-after-focus-*.json`.

## Read the results

The CSV uses milliseconds. Columns beginning with `to_` start at process creation. Other columns measure individual intervals. Recalculate every median independently. Due to overlap and varying launches, the medians do not sum to a full launch.

~~~python
import csv
from statistics import median

with open("launches.csv") as file:
    rows = list(csv.DictReader(file))
assert len(rows) == 80
for path in ["first", "return"]:
    for version in ["before", "after"]:
        group = [row for row in rows if row["path"] == path and row["version"] == version]
        assert len(group) == 20
        print(path, version, {field: round(median(float(row[field]) for row in group), 3)
                              for field in group[0] if field.endswith("_ms")})
~~~

## Simulator captures

Separate launches of the iPhone 18 Pro Max Simulator provide the images below. The camera reads the app window and excludes the status bar. The captures run before the test adds its completion label. Both sets follow the same timing rules.

| Moment | Matched baseline | Matched updated | Targeted series baseline | Targeted series updated |
| --- | --- | --- | --- | --- |
| Flight, about 950 ms from mount | [Before](matched/before-first-greeting.jpg) | [After](matched/after-first-greeting.jpg) | [Before](targeted/before-first-greeting.jpg) | [After](targeted/after-first-greeting.jpg) |
| First Begin | [Before](matched/before-first-begin.jpg) | [After](matched/after-first-begin.jpg) | [Before](targeted/before-first-begin.jpg) | [After](targeted/after-first-begin.jpg) |
| Returning Begin | [Before](matched/before-return-begin.jpg) | [After](matched/after-return-begin.jpg) | [Before](targeted/before-return-begin.jpg) | [After](targeted/after-return-begin.jpg) |
| Return, about 950 ms from mount | [Before](matched/before-return-greeting.jpg) | [After](matched/after-return-greeting.jpg) | [Before](targeted/before-return-greeting.jpg) | [After](targeted/after-return-greeting.jpg) |
| Skip transition | [Before](matched/before-first-skipped.jpg) | [After](matched/after-first-skipped.jpg) | [Before](targeted/before-first-skipped.jpg) | [After](targeted/after-first-skipped.jpg) |

Begin is captured during the fade, so the mascot or button may still be arriving. The later return frame shows the settled welcome. Skip is captured as soon as the tester input exists, while the prior frame can still be onscreen. The separate probe triggers Skip in the WebView and checks for the actual form.
