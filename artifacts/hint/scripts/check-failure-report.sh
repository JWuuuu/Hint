#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
dir=$(mktemp -d "${TMPDIR:-/tmp}/hint-report.XXXXXX")
trap 'rm -rf "$dir"' EXIT
native=ios/App/App
xcrun clang -Wall -Werror -I "$native" "$native/HintCrashMarker.c" scripts/failure-report/marker.c -o "$dir/marker"
"$dir/marker" "$dir/crash"
xcrun swiftc -module-cache-path "$dir/modules" "$native/HintFailureReport.swift" scripts/failure-report/main.swift -o "$dir/report"
"$dir/report" "$dir"
