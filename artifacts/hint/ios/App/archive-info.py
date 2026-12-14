"""Generate the archive's Info.plist before Xcode expands and signs it."""

import fcntl
import os
from pathlib import Path
import plistlib
import re


def build_number(text):
    if not re.fullmatch(r"[1-9][0-9]*", text):
        raise ValueError("Expected a positive integer build number")
    return int(text)


def reserve_build(env):
    # Share the sequence across this Mac user's checkouts and DerivedData cleans.
    directory = Path(env["HINT_ARCHIVE_BUILD_DIR"])
    directory.mkdir(parents=True, exist_ok=True)
    last = directory / env["PRODUCT_BUNDLE_IDENTIFIER"]
    with last.with_suffix(".lock").open("a") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        floor = build_number(env["CURRENT_PROJECT_VERSION"])
        if last.exists():
            floor = max(floor, build_number(last.read_text().strip()))

        reserved = env.get("HINT_ARCHIVE_BUILD_NUMBER")
        number = build_number(reserved) if reserved else floor + 1
        if number <= floor:
            raise ValueError(f"Reserve a build above {floor} for this archive")

        # Consume a number even if a later compile or signing step fails.
        pending = last.with_suffix(".pending")
        pending.write_text(f"{number}\n")
        pending.replace(last)
        return str(number)


def main():
    env = os.environ
    source = Path(env["SCRIPT_INPUT_FILE_0"])
    output = Path(env["SCRIPT_OUTPUT_FILE_0"])
    if (env["ACTION"], env["CONFIGURATION"], env["PLATFORM_NAME"]) != ("install", "Release", "iphoneos"):
        output.write_bytes(source.read_bytes())
        return

    info = plistlib.loads(source.read_bytes())
    info["CFBundleVersion"] = reserve_build(env)
    output.write_bytes(plistlib.dumps(info, sort_keys=False))
    print(f"Hint archive build {info['CFBundleVersion']}")


if __name__ == "__main__":
    main()
