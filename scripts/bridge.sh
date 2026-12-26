#!/bin/bash
# Build the bridge from source and register it only for this Chrome extension.
set -euo pipefail
umask 077
export LC_ALL=C
export PATH=/usr/bin:/bin:/usr/sbin:/sbin

fail() { printf '%s\n' "$*" >&2; exit 1; }
[[ "$(uname -s)" == Darwin ]] || fail 'The Bluetooth bridge requires macOS.'
[[ "$HOME" == /* && "$HOME" != / ]] || fail 'Expected an absolute home directory.'
[[ $EUID -ne 0 ]] || fail 'Run this as your regular user, without sudo.'

root="$(cd "$(dirname "$0")/.." && pwd)"
name=org.zwiftinny.bridge
support="$HOME/Library/Application Support"
folder="$support/ZwiftInNY"
hosts="$support/Google/Chrome/NativeMessagingHosts"
manifest="$hosts/$name.json"
program="$folder/ride-bridge"
marker="$folder/.managed-by-zwift-in-ny"
action=${1:-}
case "$action" in
  install)
    [[ $# -eq 2 && ${2:-} =~ ^[a-p]{32}$ ]] || fail 'Usage: ./scripts/bridge.sh install EXTENSION_ID (32 lowercase letters a-p)'
    origin="chrome-extension://$2/"
    ;;
  uninstall) [[ $# -eq 1 ]] || fail 'Usage: ./scripts/bridge.sh uninstall' ;;
  *) fail 'Usage: ./scripts/bridge.sh install EXTENSION_ID | uninstall' ;;
esac

for file in "$folder" "$hosts" "$program" "$marker" "$manifest"; do
  [[ ! -L "$file" ]] || fail 'Refusing to follow an installation symlink.'
done
if [[ -e "$program" || -e "$manifest" || -e "$marker" ]]; then
  [[ -f "$marker" && "$(cat "$marker")" == "$name" ]] || fail 'Unrecognized installation. No files changed.'
  if [[ -e "$manifest" ]]; then
    [[ "$(plutil -extract name raw "$manifest")" == "$name" &&
       "$(plutil -extract path raw "$manifest")" == "$program" ]] || fail 'Unexpected Chrome manifest. No files changed.'
  fi
fi
if [[ "$action" == uninstall ]]; then
  rm -f "$manifest" "$program" "$marker"
  rmdir "$folder" 2>/dev/null || true
  echo 'Removed the local bridge. Remove the extension separately in Chrome.'
  exit 0
fi

xcrun --find swiftc >/dev/null || fail 'Install the Apple Command Line Tools with xcode-select --install.'
work="$(mktemp -d "${TMPDIR:-/tmp}/zwift-in-ny.XXXXXXXX")"
trap 'rm -rf "$work"' EXIT
printf 'let allowedOrigin = "%s"\n' "$origin" > "$work/Origin.swift"
cd "$root/native"
swiftc -module-cache-path "$work/cache" Devices.swift FTMS.swift main.swift "$work/Origin.swift" \
  -o "$work/ride-bridge" -Xlinker -sectcreate -Xlinker __TEXT -Xlinker __info_plist -Xlinker Info.plist
codesign --force --sign - --identifier "$name" "$work/ride-bridge"
codesign --verify "$work/ride-bridge"
# Let plutil escape home directories containing quotes, spaces or non-ASCII characters.
file="$work/host.json"
plutil -create xml1 "$file"
plutil -insert name -string "$name" "$file"
plutil -insert description -string 'Zwift in NY Bluetooth bridge' "$file"
plutil -insert type -string stdio "$file"
plutil -insert path -string "$program" "$file"
plutil -insert allowed_origins -array "$file"
plutil -insert allowed_origins.0 -string "$origin" "$file"
plutil -convert json "$file"
mkdir -p "$folder" "$hosts"
printf '%s\n' "$name" > "$marker"
chmod 700 "$work/ride-bridge"
chmod 600 "$file"
mv -f "$work/ride-bridge" "$program"
mv -f "$file" "$manifest"
echo 'Bridge installed for this Chrome extension. Open Bike Around NYC and select Connect.'
