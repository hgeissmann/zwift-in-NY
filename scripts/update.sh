#!/bin/bash
# Manual updates for extracted release folders. This script never runs in Chrome.
set -euo pipefail
umask 077
export PATH=/usr/bin:/bin:/usr/sbin:/sbin
export LC_ALL=C
unset TAR_OPTIONS
repo=hgeissmann/zwift-in-NY
asset=Zwift-in-NY.zip
items=(extension native scripts docs tests Install.command Update.command README.md
       PRIVACY.md SECURITY.md CONTRIBUTING.md LICENSE)

fail() { printf 'Update stopped. %s\n' "$*" >&2; exit 1; }

download() {
  # Ignore user curl settings. Never send credentials, the ID or the local version.
  curl -q --fail --silent --show-error --location --max-redirs 5 \
    --proto '=https' --proto-redir '=https' --connect-timeout 12 --max-time 90 \
    --max-filesize 20971520 --output "$2" "$1"
}

valid_version() {
  [[ "$1" =~ ^(0|[1-9][0-9]{0,4})\.(0|[1-9][0-9]{0,4})\.(0|[1-9][0-9]{0,4})$ ]] || return 1
  local IFS=.
  set -- $1
  (( $1 <= 65535 && $2 <= 65535 && $3 <= 65535 ))
}

newer() {
  local IFS=.
  set -- $1 $2
  (( $1 > $4 || ($1 == $4 && ($2 > $5 || ($2 == $5 && $3 > $6))) ))
}

# Only accept the named asset on the stable, numeric release. The URL is built
# locally. The digest verifies the download against GitHub's release metadata.
release_digest() {
  local count i name
  count="$(plutil -extract assets raw "$work/latest.json")"
  [[ "$count" =~ ^[0-9]{1,3}$ ]] || return 1
  for ((i=0; i<count; i++)); do
    name="$(plutil -extract "assets.$i.name" raw "$work/latest.json")"
    if [[ "$name" == "$asset" ]]; then
      plutil -extract "assets.$i.digest" raw "$work/latest.json"
      return
    fi
  done
  return 1
}

# The digest covers the uploaded bytes. Check the release layout as well so
# a packaging error cannot silently break the next Chrome reload.
check_extension() {
  local manifest="$next/extension/manifest.json" entry key count
  for key in background.service_worker icons.{16,24,32,48,128} action.default_icon.{16,24,32,48,128}; do
    entry="$(plutil -extract "$key" raw "$manifest")" || fail "Missing $key."
    [[ -f "$next/extension/$entry" && -s "$next/extension/$entry" ]] || fail "Missing $entry."
  done
  count="$(plutil -extract content_scripts raw "$manifest")"
  [[ "$count" =~ ^[1-9][0-9]?$ ]] || fail 'Missing content scripts.'
  local i j size
  for ((i=0; i<count; i++)); do
    key="content_scripts.$i.js"
    size="$(plutil -extract "$key" raw "$manifest")"
    [[ "$size" =~ ^[1-9][0-9]?$ ]] || fail 'Missing script list.'
    for ((j=0; j<size; j++)); do
      entry="$(plutil -extract "$key.$j" raw "$manifest")"
      [[ -f "$next/extension/$entry" && -s "$next/extension/$entry" ]] || fail "Missing $entry."
    done
  done
}

unpack() {
  local zip="$work/release.zip" actual entry
  download "https://github.com/$repo/releases/download/$tag/$asset" "$zip" ||
    fail 'Could not download the release from GitHub.'
  actual="$(shasum -a 256 < "$zip")"
  [[ "sha256:${actual%% *}" == "$digest" ]] || fail 'The ZIP checksum did not match GitHub.'
  # This project ships ASCII file names and ordinary files and directories only.
  # Reject path traversal and links before extraction into a private staging area.
  tar -tf "$zip" | awk '
    !/^Zwift-in-NY\/[a-zA-Z0-9_.\/-]*$/ || /\/\.\.?($|\/)/ || /\/\// || seen[tolower($0)]++ {exit 1}
    NR > 1000 {exit 1}
  ' || fail 'Unexpected file path in the ZIP.'
  tar -tvf "$zip" | awk '!/^[-d]/ || $5 > 20971520 {exit 1}
    {total += $5} total > 52428800 {exit 1}' || fail 'Unexpected file type or size in the ZIP.'
  tar -xf "$zip" -C "$work" || fail 'Could not extract the ZIP.'
  # New root-level components may need a migration that this updater cannot perform.
  for entry in "$next"/*; do
    case " ${items[*]} " in
      *" ${entry##*/} "*) ;;
      *) fail 'This release needs a manual update. Follow the latest release notes.' ;;
    esac
  done
  for entry in "${items[@]}"; do
    [[ -e "$next/$entry" && ! -L "$next/$entry" ]] || fail "Missing release item $entry."
  done
  for entry in Install.command Update.command \
    extension/{manifest.json,connect.html,connect.js,setup.js,setup.css,bike.svg,gears.js,sensors.js,trip.js} \
    scripts/bridge.sh scripts/update.sh native/main.swift native/Devices.swift native/FTMS.swift native/Info.plist; do
    [[ -f "$next/$entry" && -s "$next/$entry" ]] || fail "Incomplete release. Missing $entry."
  done
  [[ -x "$next/Install.command" && -x "$next/Update.command" &&
     "$(plutil -extract name raw "$next/extension/manifest.json")" == 'Zwift in NY' &&
     "$(plutil -extract version raw "$next/extension/manifest.json")" == "$version" ]] ||
    fail 'The package or its version does not match the release.'
  check_extension
}

cleanup() {
  local status=$? entry
  trap - EXIT
  trap '' INT TERM HUP
  set +e
  if [[ -n "$backup" && "$complete" == no ]]; then
    echo 'Restoring the previous version...' >&2
    for entry in "${items[@]}"; do
      [[ -e "$backup/$entry" ]] || continue
      if [[ -e "$root/$entry" ]]; then
        mv "$root/$entry" "$work/rejected/$entry" || continue
      fi
      mv "$backup/$entry" "$root/$entry"
    done
    rmdir "$backup" 2>/dev/null || echo "Check the remaining backup files in $backup" >&2
  fi
  if [[ -n "$work" ]]; then rm -rf "$work"; fi
  rmdir "$lock"
  exit "$status"
}

apply_release() {
  local entry refresh=no
  for entry in scripts/bridge.sh native/{main.swift,Devices.swift,FTMS.swift,Info.plist}; do
    if ! cmp -s "$root/$entry" "$next/$entry"; then refresh=yes; fi
  done
  mkdir "$work/rejected"
  backup="$(mktemp -d "$root/../Zwift-in-NY-backup-v$current.XXXXXXXX")"
  [[ "$(stat -f %d "$root")" == "$(stat -f %d "$backup")" ]] ||
    fail 'The backup must be on the same volume as the installation.'
  echo "Backup: $backup"
  for entry in "${items[@]}"; do
    mv "$root/$entry" "$backup/$entry"
    mv "$next/$entry" "$root/$entry"
  done
  if [[ "$refresh" == yes ]]; then
    echo 'Checking the Mac bridge...'
    # Let the child handle interruption until its final atomic rename. The
    # result of that operation determines whether the source must roll back.
    trap ':' INT TERM HUP
    /bin/bash "$root/scripts/bridge.sh" refresh || fail 'Could not refresh the Mac bridge.'
  fi
  complete=yes
}

main() {
  [[ "$(uname -s)" == Darwin && $EUID -ne 0 ]] || fail 'Run as your regular macOS user.'
  [[ "$(sw_vers -productVersion | cut -d. -f1)" -ge 12 ]] || fail 'Updates require macOS 12 or later.'
  root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd -P)"
  cd "$root"
  [[ "$root" != / && "$root" != "$HOME" ]] || fail 'Use a dedicated Zwift in NY folder.'
  local entry
  for entry in "${items[@]}"; do
    [[ -e "$entry" && ! -L "$entry" ]] || fail "Missing or linked item $entry. Use a fresh release ZIP."
  done
  current="$(plutil -extract version raw extension/manifest.json)"
  valid_version "$current" || fail 'Unrecognized installed version.'
  echo "Zwift in NY v$current  /  Checking GitHub Releases..."
  work='' backup='' complete=no
  lock="$root/.zwift-in-ny-update.lock"
  if ! mkdir "$lock" 2>/dev/null; then
    echo "Update lock: $lock" >&2
    fail 'Check for an active update, then see Troubleshooting in the README.'
  fi
  trap cleanup EXIT
  trap 'exit 1' INT TERM HUP
  work="$(mktemp -d "$root/.zwift-in-ny.XXXXXXXX")"
  next="$work/Zwift-in-NY"
  download "https://api.github.com/repos/$repo/releases/latest" "$work/latest.json" ||
    fail 'Could not check GitHub Releases. Try again later.'
  tag="$(plutil -extract tag_name raw "$work/latest.json")" || fail 'Invalid GitHub response.'
  version="${tag#v}"
  [[ "$tag" == v* && "$(plutil -extract draft raw "$work/latest.json")" == false &&
     "$(plutil -extract prerelease raw "$work/latest.json")" == false ]] &&
    valid_version "$version" || fail 'Expected a stable GitHub release.'
  if ! newer "$version" "$current"; then
    echo "No update needed. Latest stable version: $tag."
    exit 0
  fi
  [[ ! -e .git ]] || fail 'This is a Git checkout. Use Git to update it.'
  digest="$(release_digest)" || fail "Release $tag has no verified $asset."
  [[ "$digest" =~ ^sha256:[a-f0-9]{64}$ ]] || fail 'Missing GitHub checksum.'
  printf 'Available: %s\nhttps://github.com/%s/releases/tag/%s\n' "$tag" "$repo" "$tag"
  echo 'Stop grade, disconnect the bike and close Ride setup before continuing.'
  echo 'This replaces the project files, keeps a backup and refreshes the bridge if needed.'
  printf 'Download and install this release? [y/N] '
  if ! IFS= read -r answer || [[ "$answer" != [yY] ]]; then
    echo 'Update cancelled. No files replaced.'
    exit 0
  fi
  unpack
  apply_release
  printf '\nUpdated to %s. In chrome://extensions click Reload on Zwift in NY.\n' "$tag"
  echo 'Reload the game tab too. Keep this folder in place.'
}

if [[ "${BASH_SOURCE[0]}" == "$0" ]]; then main; fi
