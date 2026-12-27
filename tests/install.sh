#!/bin/bash
# Exercise the installer in a disposable home. Never launch a Bluetooth session.
set -euo pipefail
# Bash 3.2 does not honor errexit on a standalone [[ ... ]] condition.
assertion_failed() { echo "Assertion failed on line $1" >&2; exit 1; }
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
[[ ! -e "$manifest" && ! -e "$program" ]] || assertion_failed "$LINENO"
printf '%s\n' "$id" | ./Install.command
[[ "$(cat "$support/ZwiftInNY/.extension-path")" == "$(pwd -P)/extension" ]] || assertion_failed "$LINENO"
[[ "$(plutil -extract allowed_origins raw "$manifest")" == 1 ]] || assertion_failed "$LINENO"
[[ "$(plutil -extract allowed_origins.0 raw "$manifest")" == "chrome-extension://$id/" ]] || assertion_failed "$LINENO"
[[ "$(plutil -extract path raw "$manifest")" == "$program" ]] || assertion_failed "$LINENO"
codesign --verify "$program"
status=0
"$program" 'chrome-extension://wrong/' </dev/null || status=$?
[[ $status == 1 ]] || assertion_failed "$LINENO"
# A rebuild preserves the host config. A different ZIP must not take it over.
cp "$manifest" "$temp/registered.json"
echo 'needs a rebuild' > "$program"
./scripts/bridge.sh refresh
codesign --verify "$program"
cmp "$manifest" "$temp/registered.json"
# Interrupt re-registration at the last move, after the new ID is on disk.
cp -p "$program" "$temp/previous"
other="$(printf 'b%.0s' {1..32})"
if /bin/bash -c '
  mv() {
    if [[ "$2" == "$work/path" ]]; then
      touch "$HOME/interrupted"
      return 1
    fi
    command mv "$@"
  }
  source "$0" "$@"
' ./scripts/bridge.sh install "$other"; then exit 1; fi
[[ -f "$HOME/interrupted" ]] || assertion_failed "$LINENO"
cmp "$manifest" "$temp/registered.json"
cmp "$program" "$temp/previous"
codesign --verify "$program"
mkdir -p "$temp/other/scripts"
cp scripts/bridge.sh "$temp/other/scripts/"
echo 'unrelated' > "$manifest"
"$temp/other/scripts/bridge.sh" refresh | grep -q 'registered elsewhere'
cp "$temp/registered.json" "$manifest"
touch "$support/ZwiftInNY/keep-me"
./scripts/bridge.sh uninstall
[[ ! -e "$manifest" && ! -e "$program" && ! -e "$support/ZwiftInNY/.extension-path" && -e "$support/ZwiftInNY/keep-me" ]] || assertion_failed "$LINENO"
echo 'unrelated' > "$manifest"
if ./scripts/bridge.sh uninstall 2>/dev/null; then exit 1; fi
[[ "$(cat "$manifest")" == unrelated ]] || assertion_failed "$LINENO"
echo 'OK · Finder install, origin check, signed rebuild, other folders and uninstall'
