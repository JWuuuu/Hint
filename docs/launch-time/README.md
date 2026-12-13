# Release launch measurement

[Per-launch data](launches.csv) · [Results and handoff](../handoff-launch-time.md)

## Repeat the comparison

Use separate checkouts of `a6f71dd2` and this branch, with the same cached Node and Swift dependencies. In each checkout build the iOS bundle from `artifacts/hint` with Node 24 and Vite 7.3.7.

```sh
VITE_API_BASE_URL=https://api.invalid \
VITE_HINT_PUBLIC_URL=https://hint.invalid \
VITE_HINT_DOWNLOAD_URL=https://hint.invalid/download \
node node_modules/vite/bin/vite.js build --mode mobile
```

Run the [preparation script](../../artifacts/hint/scripts/launch-time/prepare.py) from **this branch's** `artifacts/hint` after the two mobile builds. Pass the baseline app directory with `--hint`. Each invocation prints a path to a temporary Release Simulator project with a separate app ID. Neither the probe nor its signing changes enter the app target.

```sh
before=$(python3 scripts/launch-time/prepare.py before --hint /path/to/other/artifacts/hint)
after=$(python3 scripts/launch-time/prepare.py after)
```

The recorded runs used Xcode's Test command (Command-U) with local paths to cached Swift packages. The command line example below uses a populated Xcode SourcePackages cache for the project's pinned dependencies.

Use a booted iPhone 18 Pro Max Simulator on iOS 27.2. Get its specific UDID from `xcrun simctl list devices booted`, and set `SIMULATOR_ID` to that UDID. Set `SWIFT_CACHE` to the cached Xcode SourcePackages directory. Keep the same Simulator booted between series. Each series uses a new timestamp marker so a rerun cannot silently include older files in the Simulator container.

```sh
results=$(mktemp -d)
for version in before after
do
  project="$before"
  if [ "$version" = after ]; then project="$after"; fi
  touch "$results/$version-start"
  xcodebuild test -project "$project" -scheme LaunchRelease -configuration Release \
    -destination "platform=iOS Simulator,id=$SIMULATOR_ID" \
    -clonedSourcePackagesDirPath "$SWIFT_CACHE" -disableAutomaticPackageResolution \
    -parallel-testing-enabled NO || break
  container=$(xcrun simctl get_app_container "$SIMULATOR_ID" com.mydailyhint.lt1213 data)
  find "$container/Documents" -name "p3-$version-sample-*.json" \
    -newer "$results/$version-start" -exec cp {} "$results/" \;
done
python3 scripts/launch-time/collect.py "$results" > "$results/launches.csv"
```

The [collector](../../artifacts/hint/scripts/launch-time/collect.py) checks each pair, process ID, model, runtime, greeting state, JS errors and timing order before writing any rows. A missing or duplicate sample fails the comparison. Use a fresh results directory and repeat the affected series if a run is interrupted.

The [UI test](../../artifacts/hint/scripts/launch-time/Tests.swift) launches without a debugger, waits for native confirmation and terminates the app. It alternates first then return with return then first over 20 pairs. Two warm-ups and the picture and activation checks are excluded. Each first-launch sample clears web storage. Each returning sample sets `hint_launch_seen_v2` and `hint_guide_welcome_seen_v32` to `1`. Setup remains unfinished on both paths. WebKit and OS caches stay warm. The [probe](../../artifacts/hint/scripts/launch-time/probe.js) blocks HTTP, HTTPS and API fetches while preserving local Capacitor assets.

The uninstrumented entry assets are `index-BRUFsT6R.js` (424,805 bytes) and `index-D26FTxVq.js` (425,107 bytes). The script probes only add clock marks. They do not change the identity check, the route, reduced motion or the animation.

## What the clock measures

Use milliseconds since the Unix epoch for native timestamps. Read the process start from `kinfo_proc.kp_proc.p_starttime` via `sysctl` for the running PID. Take a second timestamp in a C constructor and mark the app delegate after `super.init()`, the scene connection, and the start and end of custom plugin registration. Write these to the sample after recording the result to avoid timing file I/O. The constructor is an early checkpoint within native startup.

Use the WebView time origin for navigation and `performance.now()` for document and JS marks. Record the navigation entry's `responseEnd`, the first statement of the generated entry module, the start of the identity and language `Promise.all`, and entry into its resolution callback. The custom scheme exposes no separate entry-script Resource Timing event. The interval from document end to the first statement includes resource delivery, stylesheet waits, scheduling and parsing. An isolated parser CPU duration cannot be inferred.

Poll on animation frames. Record mount when `[data-testid=button-start-onboarding]` first exists. Require two consecutive successful frames for each control.

```js
function reachable(button) {
  if (!button || button.disabled || button.closest("[inert]") ||
      document.querySelector(".hint-launch-intro")) return false
  const { x, y, width, height } = button.getBoundingClientRect()
  return width > 0 && height > 0 &&
    button.contains(document.elementFromPoint(x + width / 2, y + height / 2))
}
```

Check Skip with `.hint-guide-welcome-header button`. For Begin also require computed opacity of its action area to be at least 0.95. This repeats the earlier criterion. The button itself can still be finishing its 220 ms fade. At that point send the marks to a `WKScriptMessageHandler`. Capture native time as the message arrives, before saving the sample. No timed run clicks Begin or Skip.

## Reading the data

All times are in milliseconds. Fields starting with `to_` measure from process creation. The native scene and bridge timestamps can overlap. The other columns name intervals, including navigation to document end, script load and parse, entry evaluation, local data, render, and mount to Begin. The last interval on first launch includes the deliberate introduction, fade and two-frame confirmation. On return it covers only presentation and hit testing. The full Begin measurement includes message delivery to native code. Skip uses the WebView timestamp directly.

Recalculate each median independently from the CSV with Python 3 in this folder. The CSV retains milliseconds to three decimal places and the table rounds each median to one decimal place.

```python
import csv
from statistics import median

with open("launches.csv") as source:
    rows = list(csv.DictReader(source))
for version in ("before", "after"):
    for path in ("first", "return"):
        group = [r for r in rows if r["version"] == version and r["path"] == path]
        assert len(group) == len({r["pid"] for r in group}) == 20
        print(version, path, {k: round(median(float(r[k]) for r in group), 1)
                              for k in group[0] if k.endswith("_ms")})
```

## Simulator screenshots

The review used separate runs of the same Release builds. The timing fixture captures at readiness. For these comparisons the capture run also sets `hint-theme` to `bright` or `dark` and waits for transitions to settle. The greeting capture is about 950 ms after mount, the settled welcome 1,100 ms after Begin becomes usable, and the tester form 1,250 ms after its input appears. The skip check activates the actual button with `.click()` in the installed app. The reopen check terminates the process at the tester form, then launches again **without setting either seen flag**.

| State | Light before | Light after | Dark before | Dark after |
| --- | --- | --- | --- | --- |
| First flight | [Before](before-light-first-greeting.jpg) | [After](after-light-first-greeting.jpg) | [Before](before-dark-first-greeting.jpg) | [After](after-dark-first-greeting.jpg) |
| First welcome | [Before](before-light-first-ready.jpg) | [After](after-light-first-ready.jpg) | [Before](before-dark-first-ready.jpg) | [After](after-dark-first-ready.jpg) |
| Returning welcome | [Before](before-light-return-ready.jpg) | [After](after-light-return-ready.jpg) | [Before](before-dark-return-ready.jpg) | [After](after-dark-return-ready.jpg) |
| Tester form after Skip | [Before](before-light-first-skipped.jpg) | [After](after-light-first-skipped.jpg) | [Before](before-dark-first-skipped.jpg) | [After](after-dark-first-skipped.jpg) |
| Relaunch after Skip | [Before](before-light-reopen-greeting.jpg) | [After](after-light-reopen-greeting.jpg) | [Before](before-dark-reopen-greeting.jpg) | [After](after-dark-reopen-greeting.jpg) |

On the first flight, the mascot is at slightly different points in the peek. The logo, header and Skip stay in place. On both settled welcome screens, the bubble, character, stars and Begin are present in both themes. Skip reaches the same offline tester form with Retry connection and Explore first. The controls and spacing match across versions.

The relaunch pairs show the behavioral fix. The old version still shows the flight about 950 ms after mount in both themes. The updated version shows the mascot, greeting and Begin. The saved greeting flag was missing at the old tester form and present on the updated one. Begin took 2,655 ms in light and 2,646 ms in dark from mount on the old relaunch. It took 119 ms and 96 ms respectively after the fix. These were single checks in each theme, separate from the median series.
