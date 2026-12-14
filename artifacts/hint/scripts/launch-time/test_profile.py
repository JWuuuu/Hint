"""Validate the Release fixture with timestamps independent of Simulator load."""

import json
from pathlib import Path
import tempfile
import unittest

from collect import collect, native_profile
from prepare import BUNDLE, launch_suite


def launch(start, pair, path, version):
    stages = {
        "delegate": 5, "crashStart": 6, "crashEnd": 7, "webStart": 10, "webEnd": 40, "bridge": 45,
        "SpeechRecognition": 46, "FailureReport": 47, "DeviceCredential": 48,
        "PhotoLibrary": 49, "Screenshot": 50, "plugins": 51, "loadStart": 52,
        "loading": 55, "loadEnd": 56, "scene": 100, "appeared": 300, "ready": 450,
    }
    return {
        "pid": start, "version": version, "key": f"sample-{pair}-{path}",
        "first": path == "first", "hadGreeting": path == "return",
        "model": "Simulator", "os": "27.2", "button": "Begin", "errors": [],
        "process": start, "ctor": start + 2, "nav": start + 350, "end": start + 450,
        "docEnd": 10, "jsStart": 20, "startData": 30, "dataReady": 35,
        "mounted": 40, "skipReady": 45, "usable": 95,
        "times": {name: start + value for name, value in stages.items()},
    }


class NativeProfileTest(unittest.TestCase):
    def test_driver_keeps_both_builds_out_of_the_test_host(self):
        driver = launch_suite(driver=True)
        self.assertIn(f'baselineBundle = "{BUNDLE}"', driver)
        self.assertIn("independentHost = true", driver)
        self.assertIn('XCUIApplication(bundleIdentifier: baselineBundle + ".after")', driver)
        self.assertEqual(driver.count("XCUIApplication(bundleIdentifier:"), 2)
        self.assertLess(driver.index("skip-first"), driver.index("let host = XCUIApplication()"))
        self.assertIn("guard independentHost else { return }", driver)
        self.assertIn("independentHost = false", launch_suite(paired=True))

    def test_profile_separates_view_creation_from_navigation(self):
        app = launch(1000, 0, "first", "before")
        result = native_profile(app)
        self.assertEqual(result["crash_marker_ms"], 1)
        self.assertEqual(result["marker_to_web_start_ms"], 3)
        self.assertEqual(result["web_init_ms"], 30)
        self.assertEqual(result["to_loading_ms"], 55)
        self.assertEqual(result["loading_to_nav_ms"], 295)
        self.assertEqual(result["photos_ms"], 1)
        app["times"]["loading"] = app["nav"] + 2
        with self.assertRaisesRegex(ValueError, "loading signal"):
            native_profile(app)

    def test_paired_run_rejects_mixed_launch_order(self):
        with tempfile.TemporaryDirectory() as directory:
            source = Path(directory)
            start = 1000
            files = []
            for pair in range(20):
                states = ["first", "return"] if pair % 2 == 0 else ["return", "first"]
                for path, versions in zip(states, [["before", "after"], ["after", "before"]]):
                    for version in versions:
                        sample = launch(start, pair, path, version)
                        file = source / f"p3-{version}-{sample['key']}-{start}.json"
                        file.write_text(json.dumps(sample))
                        files.append(file)
                        start += 1000
            self.assertEqual(len(collect(source, paired=True)), 80)
            late = launch(start, 0, "first", "before")
            late["pid"] = 1000
            files[0].write_text(json.dumps(late))
            with self.assertRaisesRegex(ValueError, "alternating"):
                collect(source, paired=True)


if __name__ == "__main__":
    unittest.main()
