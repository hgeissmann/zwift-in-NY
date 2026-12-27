#!/bin/bash
# Finder opens this file in Terminal. No shell command or admin password is needed.
set -euo pipefail
export PATH=/usr/bin:/bin:/usr/sbin:/sbin
export LC_ALL=C
cd -P "$(dirname "$0")"
[[ -f extension/manifest.json && -f scripts/bridge.sh ]] || {
  echo 'Extract the entire Zwift in NY ZIP before running Install.command.' >&2
  exit 1
}
cat <<'HELP'

  Zwift in NY  /  Mac setup

  Keep this folder in a permanent location before loading the extension.
  Already loaded it in Chrome? Go straight to step 3.

  1. In Google Chrome, open chrome://extensions and turn on Developer mode.
  2. Click Load unpacked and select the extension folder next to this file.
  3. Copy the 32-letter ID on the Zwift in NY card.

  To use the Mac Bluetooth bridge, stop any ride, then paste that ID below.
  For a demo or Chrome Bluetooth only, leave it blank and press Return.

HELP
while true; do
  printf 'Extension ID: '
  IFS= read -r id || exit 1
  if [[ -z "$id" ]]; then
    echo 'Skipped the Mac bridge. Click the bike icon in Chrome to open the game.'
    exit 0
  fi
  [[ "$id" =~ ^[a-p]{32}$ ]] && break
  echo 'That ID was not recognized. Copy only the 32 letters from Chrome.'
done

if ! xcode-select -p >/dev/null 2>&1 || ! xcrun --find swiftc >/dev/null 2>&1; then
  printf 'Apple Command Line Tools are needed. Open the Apple installer? [y/N] '
  IFS= read -r answer || exit 1
  if [[ "$answer" == [Yy] ]]; then
    xcode-select --install
    echo 'After Apple finishes installing the tools, double-click Install.command again.'
  else
    echo 'Skipped the Mac bridge.'
  fi
  exit 0
fi
echo 'Building the Bluetooth bridge on your Mac. This may take a minute...'
exec /bin/bash scripts/bridge.sh install "$id"
