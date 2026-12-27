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

[[ "$(sw_vers -productVersion | cut -d. -f1)" -ge 12 ]] || fail 'The Mac bridge installer requires macOS 12 or later.'
root="$(cd "$(dirname "$0")/.." && pwd)"
name=org.zwiftinny.bridge
support="$HOME/Library/Application Support"
folder="$support/ZwiftInNY"
hosts="$support/Google/Chrome/NativeMessagingHosts"
manifest="$hosts/$name.json"
program="$folder/ride-bridge"
marker="$folder/.managed-by-zwift-in-ny"
source_path="$folder/.extension-path"
action=${1:-}
case "$action" in
  install)
    [[ $# -eq 2 && ${2:-} =~ ^[a-p]{32}$ ]] || fail 'Usage: ./scripts/bridge.sh install EXTENSION_ID (32 lowercase letters a-p)'
    origin="chrome-extension://$2/"
    ;;
  refresh|uninstall) [[ $# -eq 1 ]] || fail 'Usage: ./scripts/bridge.sh refresh | uninstall' ;;
  *) fail 'Usage: ./scripts/bridge.sh install EXTENSION_ID | refresh | uninstall' ;;
esac

for file in "$folder" "$hosts" "$program" "$marker" "$source_path" "$manifest"; do
  [[ ! -L "$file" ]] || fail 'Refusing to follow an installation symlink.'
done
# Never claim another installation or opt a Chrome Bluetooth user into the bridge.
if [[ "$action" == refresh ]]; then
  if [[ ! -e "$marker" ]]; then
    echo 'No Mac bridge installed. Skipping the rebuild.'
    exit 0
  fi
  if [[ ! -f "$source_path" || "$(cat "$source_path")" != "$root/extension" ]]; then
    echo 'The Mac bridge is registered elsewhere or predates this installer.'
    echo 'To use it with this folder, run Install.command after reloading Chrome.'
    exit 0
  fi
fi
for file in "$program" "$marker" "$source_path" "$manifest"; do
  [[ ! -e "$file" || -f "$file" ]] || fail 'Unexpected file type in the bridge installation.'
done
if [[ -e "$program" || -e "$manifest" || -e "$marker" || -e "$source_path" ]]; then
  [[ -f "$marker" && "$(cat "$marker")" == "$name" ]] || fail 'Unrecognized installation. No files changed.'
  if [[ -e "$manifest" ]]; then
    [[ "$(plutil -extract name raw "$manifest")" == "$name" &&
       "$(plutil -extract path raw "$manifest")" == "$program" ]] || fail 'Unexpected Chrome manifest. No files changed.'
  fi
fi
if [[ "$action" == uninstall ]]; then
  rm -f "$manifest" "$program" "$marker" "$source_path"
  rmdir "$folder" 2>/dev/null || true
  echo 'Removed the local bridge. Remove the extension separately in Chrome.'
  exit 0
fi

if [[ "$action" == refresh ]]; then
  [[ -f "$program" && -f "$manifest" &&
     "$(plutil -extract allowed_origins raw "$manifest")" == 1 ]] || fail 'Incomplete bridge registration. Run Install.command.'
  origin="$(plutil -extract allowed_origins.0 raw "$manifest")"
  [[ "$origin" =~ ^chrome-extension://[a-p]{32}/$ ]] || fail 'Unexpected Chrome origin.'
fi

xcrun --find swiftc >/dev/null || fail 'Install the Apple Command Line Tools with xcode-select --install.'
# Build on the destination volume so that replacing the signed binary is atomic.
mkdir -p "$folder"
work="$(mktemp -d "$folder/.build.XXXXXXXX")"
# Keep the previous binary and registration together until installation succeeds.
targets=("$program" "$manifest" "$source_path" "$marker")
pending=no
finish() {
  local status=$? i failed=no
  trap - EXIT
  trap '' HUP INT TERM
  set +e
  if [[ "$pending" == yes ]]; then
    for i in "${!targets[@]}"; do
      if [[ -f "$work/old-$i" ]]; then
        mv -f "$work/old-$i" "${targets[$i]}" || failed=yes
      else
        rm -f "${targets[$i]}" || failed=yes
      fi
    done
  fi
  if [[ "$failed" == yes ]]; then
    echo "Could not restore every bridge file. Keep the backup at $work." >&2
  else
    rm -rf "$work"
  fi
  exit "$status"
}
trap finish EXIT
trap 'exit 1' HUP INT TERM
printf 'let allowedOrigin = "%s"\n' "$origin" > "$work/Origin.swift"
cd "$root/native"
swiftc -module-cache-path "$work/cache" Devices.swift FTMS.swift main.swift "$work/Origin.swift" \
  -o "$work/ride-bridge" -Xlinker -sectcreate -Xlinker __TEXT -Xlinker __info_plist -Xlinker Info.plist
codesign --force --sign - --identifier "$name" "$work/ride-bridge"
codesign --verify "$work/ride-bridge"
chmod 700 "$work/ride-bridge"
if [[ "$action" == refresh ]]; then
  # The host configuration and extension ID stay unchanged.
  trap '' HUP INT TERM
  mv -f "$work/ride-bridge" "$program"
  exit 0
fi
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
mkdir -p "$hosts"
printf '%s\n' "$name" > "$work/marker"
printf '%s\n' "$root/extension" > "$work/path"
chmod 600 "$file"
for i in "${!targets[@]}"; do
  if [[ -e "${targets[$i]}" ]]; then cp -p "${targets[$i]}" "$work/old-$i"; fi
done
pending=yes
mv -f "$work/marker" "$marker"
mv -f "$work/ride-bridge" "$program"
mv -f "$file" "$manifest"
mv -f "$work/path" "$source_path"
pending=no
echo 'Bridge installed for this Chrome extension. Open Bike Around NYC and select Connect.'
