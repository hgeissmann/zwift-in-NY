#!/bin/bash
# Exercise the installer in a disposable home. Never launch a Bluetooth session.
set -euo pipefail
cd "$(dirname "$0")/.."
temp="$(mktemp -d "${TMPDIR:-/tmp}/zwift-install-test.XXXXXXXX")"
trap 'rm -rf "$temp"' EXIT
export HOME="$temp/Home with spaces and \"quotes\""
mkdir -p "$HOME"
id="$(printf 'a%.0s' {1..32})"
support="$HOME/Library/Application Support"
manifest="$support/Google/Chrome/NativeMessagingHosts/org.zwiftinny.bridge.json"
program="$support/ZwiftInNY/ride-bridge"
for invalid in '' 'short' "$id!" "${id:1}q" "${id}/"; do
  if ./scripts/bridge.sh install "$invalid" 2>/dev/null; then exit 1; fi
done
[[ ! -e "$manifest" && ! -e "$program" ]]
./scripts/bridge.sh install "$id"
[[ "$(plutil -extract allowed_origins raw "$manifest")" == 1 ]]
[[ "$(plutil -extract allowed_origins.0 raw "$manifest")" == "chrome-extension://$id/" ]]
[[ "$(plutil -extract path raw "$manifest")" == "$program" ]]
codesign --verify "$program"
status=0
"$program" 'chrome-extension://wrong/' </dev/null || status=$?
[[ $status == 1 ]]
touch "$support/ZwiftInNY/keep-me"
./scripts/bridge.sh uninstall
[[ ! -e "$manifest" && ! -e "$program" && -e "$support/ZwiftInNY/keep-me" ]]
echo 'unrelated' > "$manifest"
if ./scripts/bridge.sh uninstall 2>/dev/null; then exit 1; fi
[[ "$(cat "$manifest")" == unrelated ]]
echo 'OK · isolated installation, origin check, signature, uninstall and unrelated files'
