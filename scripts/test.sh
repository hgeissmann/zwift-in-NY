#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
for file in ./*.command scripts/*.sh tests/*.sh; do /bin/bash -n "$file"; done
for file in extension/*.js; do node --check "$file"; done
for file in tests/*.mjs; do node "$file"; done
if [[ "$(uname -s)" != Darwin ]]; then
  echo 'Skipping the macOS bridge tests on this platform.'
  exit 0
fi
temp="$(mktemp -d "${TMPDIR:-/tmp}/zwift-bridge-tests.XXXXXXXX")"
trap 'rm -rf "$temp"' EXIT
plutil -lint native/Info.plist
swiftc -warnings-as-errors -module-cache-path "$temp/cache" native/Devices.swift native/FTMS.swift native/Tests.swift -o "$temp/tests"
"$temp/tests"
./tests/update.sh
./tests/install.sh
