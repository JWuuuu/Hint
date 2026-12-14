"""Validate one complete before and after launch series and write a CSV to stdout."""

import argparse
import csv
from datetime import datetime, timezone
import json
from pathlib import Path
import sys


def native_profile(sample):
    times = sample["times"]
    # The earlier welcome benchmark did not emit WebKit signposts.
    if "webStart" not in times:
        return {}
    start = sample["process"]
    # The original non-prewarmed app armed the marker at didFinishLaunching.
    marker = ("crashStart", "crashEnd") if "crashStart" in times else ("finishStart", "finishEnd")
    stages = [
        "delegate", *marker, "webStart", "webEnd", "bridge", "SpeechRecognition",
        "FailureReport", "DeviceCredential", "PhotoLibrary", "Screenshot",
        "plugins", "loadStart", "loadEnd",
    ]
    if any(times[b] < times[a] for a, b in zip(stages, stages[1:])):
        raise ValueError("Out-of-order startup signposts")
    if not times["loadStart"] <= times["loading"] <= sample["nav"]:
        raise ValueError("Invalid WebView loading signal")
    if not start <= times["scene"] <= times["appeared"] <= times["ready"]:
        raise ValueError("Invalid scene timeline")
    return {
        "crash_marker_ms": times[marker[1]] - times[marker[0]],
        "marker_to_web_start_ms": times["webStart"] - times[marker[1]],
        "to_web_start_ms": times["webStart"] - start,
        "web_init_ms": times["webEnd"] - times["webStart"],
        "web_end_to_bridge_ms": times["bridge"] - times["webEnd"],
        "probe_and_speech_ms": times["SpeechRecognition"] - times["bridge"],
        "failure_report_ms": times["FailureReport"] - times["SpeechRecognition"],
        "credential_ms": times["DeviceCredential"] - times["FailureReport"],
        "photos_ms": times["PhotoLibrary"] - times["DeviceCredential"],
        "screenshot_ms": times["Screenshot"] - times["PhotoLibrary"],
        "reminder_ms": times["plugins"] - times["Screenshot"],
        "load_call_ms": times["loadEnd"] - times["loadStart"],
        "to_loading_ms": times["loading"] - start,
        "loading_to_nav_ms": sample["nav"] - times["loading"],
        "to_appear_ms": times["appeared"] - start,
    }


def measure(sample):
    native = sample["times"]
    start = sample["process"]
    navigation = sample["nav"]
    if sample["errors"] or sample.get("button") != "Begin":
        raise ValueError("Welcome did not load cleanly")
    if sample["first"] == sample["hadGreeting"]:
        raise ValueError("Unexpected greeting state")
    if not (start <= sample["ctor"] <= native["delegate"] <= native["bridge"]
            <= native["plugins"] <= navigation <= sample["end"]):
        raise ValueError("Invalid native timestamps")
    if not (0 <= sample["docEnd"] <= sample["jsStart"] <= sample["startData"]
            <= sample["dataReady"] <= sample["mounted"] <= sample["skipReady"] <= sample["usable"]):
        raise ValueError("Invalid WebView timestamps")
    return {
        "to_ctor_ms": sample["ctor"] - start,
        "to_delegate_ms": native["delegate"] - start,
        "to_scene_ms": native["scene"] - start,
        "to_bridge_ready_ms": native["plugins"] - start,
        "custom_plugins_ms": native["plugins"] - native["bridge"],
        "bridge_to_nav_ms": navigation - native["plugins"],
        "to_nav_ms": navigation - start,
        "nav_to_doc_end_ms": sample["docEnd"],
        "doc_end_to_js_ms": sample["jsStart"] - sample["docEnd"],
        "entry_eval_ms": sample["startData"] - sample["jsStart"],
        "local_data_ms": sample["dataReady"] - sample["startData"],
        "data_to_mount_ms": sample["mounted"] - sample["dataReady"],
        "nav_to_mount_ms": sample["mounted"],
        "mount_to_begin_ms": sample["usable"] - sample["mounted"],
        "nav_to_begin_ms": sample["usable"],
        "to_skip_ms": navigation - start + sample["skipReady"],
        "to_begin_ms": sample["end"] - start,
        **native_profile(sample),
    }


def collect(source, paired=False):
    rows = []
    devices = set()
    for version in ("before", "after"):
        expected = {f"sample-{pair}-{path}" for pair in range(20) for path in ("first", "return")}
        pids = set()
        for file in sorted(source.glob(f"p3-{version}-sample-*.json")):
            sample = json.loads(file.read_text())
            key, pid = sample["key"], sample["pid"]
            if key not in expected or pid in pids:
                raise ValueError(f"{file.name} is a duplicate or extra sample. Use one fresh series per build.")
            if sample["version"] != version or file.stem != f"p3-{version}-{key}-{pid}":
                raise ValueError(f"{file.name} does not match its contents")
            _, pair, path = key.split("-")
            if sample["first"] != (path == "first"):
                raise ValueError(f"{file.name} has the wrong launch path")
            try:
                durations = measure(sample)
            except (KeyError, TypeError, ValueError) as error:
                raise ValueError(f"{file.name} is unusable. {error}") from error
            devices.add((sample["model"], sample["os"]))
            expected.remove(key)
            pids.add(pid)
            start = datetime.fromtimestamp(sample["process"] / 1000, timezone.utc)
            rows.append({
                "version": version, "path": path, "pair": int(pair) + 1, "pid": pid,
                "start_utc": start.isoformat(timespec="milliseconds").replace("+00:00", "Z"),
                **{k: round(v, 3) for k, v in durations.items()},
            })
        if expected:
            raise ValueError(f"Missing {len(expected)} {version} samples including {min(expected)}")
    if len(devices) != 1:
        raise ValueError("The Simulator model or runtime differs across samples")
    if any(row.keys() != rows[0].keys() for row in rows):
        raise ValueError("All launches must use the same startup probes")
    rows.sort(key=lambda row: row["start_utc"])
    if paired:
        expected = []
        for pair in range(20):
            first, second = ("first", "return") if pair % 2 == 0 else ("return", "first")
            for path, versions in [(first, ("before", "after")), (second, ("after", "before"))]:
                expected.extend((pair + 1, path, version) for version in versions)
        if [(r["pair"], r["path"], r["version"]) for r in rows] != expected:
            raise ValueError("Expected an alternating pair of builds for each launch state")
    return rows


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("folder", type=Path, help="Directory with 40 before and 40 after sample JSON files")
    parser.add_argument("--paired", action="store_true", help="Verify the matched launch order")
    args = parser.parse_args()
    try:
        samples = collect(args.folder, args.paired)
    except (KeyError, TypeError, ValueError) as error:
        parser.error(str(error))
    output = csv.DictWriter(sys.stdout, fieldnames=list(samples[0]), lineterminator="\n")
    output.writeheader()
    output.writerows(samples)
