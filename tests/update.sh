#!/bin/bash
# Test the production update transaction against offline GitHub fixtures.
set -euo pipefail
# Bash 3.2 does not honor errexit on a standalone [[ ... ]] condition.
assertion_failed() { echo "Assertion failed on line $1" >&2; exit 1; }
cd "$(dirname "$0")/.."
project="$PWD"
temp="$(mktemp -d "${TMPDIR:-/tmp}/zwift-update.XXXXXXXX")"
trap 'rm -rf "$temp"' EXIT
export HOME="$temp/Home"
active="$temp/Current ride – NYC"
staging="$temp/Zwift-in-NY"
mkdir "$HOME" "$active" "$staging"
for entry in extension native scripts docs tests Install.command Update.command README.md \
  PRIVACY.md SECURITY.md CONTRIBUTING.md LICENSE; do
  cp -R "$project/$entry" "$active/"
done
printf 'nonsense\n\n' | "$active/Install.command" > "$temp/install.log"
grep -q 'not recognized' "$temp/install.log"
grep -q 'Skipped' "$temp/install.log"
[[ ! -e "$HOME/Library" ]] || assertion_failed "$LINENO"
cp -R "$active/." "$staging/"
touch "$active/personal-file"
cd "$temp"

# Use an isolated copy of the real launcher. Only replace its network transport.
cat > transport <<'MOCK'
mv() {
  if [[ -f "$HOME/fail-move" && "$1" == */Zwift-in-NY/docs ]]; then
    unlink "$HOME/fail-move"
    return 1
  fi
  command mv "$@"
}
download() {
  printf '%s\n' "$1" >> "$HOME/requests"
  case "$1" in
    https://api.github.com/repos/hgeissmann/zwift-in-NY/releases/latest)
      cp "$HOME/latest.json" "$2" ;;
    https://github.com/hgeissmann/zwift-in-NY/releases/download/v*/Zwift-in-NY.zip)
      cp "$HOME/package.zip" "$2" ;;
    *) return 1 ;;
  esac
}
MOCK
for dir in "$active" "$staging"; do
  # Source the updater without running main until the stub is in place.
  mv "$dir/scripts/update.sh" "$dir/scripts/core.sh"
  cat > "$dir/scripts/update.sh" <<'RUN'
source scripts/core.sh
source "$HOME/../transport"
main
RUN
done

set_version() {
  plutil -replace version -string "$2" "$1/extension/manifest.json"
  plutil -convert json "$1/extension/manifest.json"
}
installed() { plutil -extract version raw "$active/extension/manifest.json"; }
metadata() {
  printf '{"tag_name":"v%s","draft":false,"prerelease":%s,"assets":[{"name":"other"},{"name":"Zwift-in-NY.zip","digest":"sha256:%s"}]}\n' \
    "$1" "${2:-false}" "$sha" > "$HOME/latest.json"
}
package() {
  set_version "$staging" "$1"
  # Recreate from scratch so a removed file cannot survive from an earlier ZIP.
  rm -f "$HOME/package.zip"
  zip -qyr "$HOME/package.zip" Zwift-in-NY
  sha="$(shasum -a 256 < "$HOME/package.zip" | cut -d ' ' -f1)"
  metadata "$1"
}
run_update() {
  : > "$HOME/requests"
  printf '%s\n' "${1:-y}" | "$active/Update.command" > log 2>&1 || { cat log; exit 1; }
  [[ ! -e "$active/.zwift-in-ny-update.lock" ]] || assertion_failed "$LINENO"
}
reject() {
  if printf 'y\n' | "$active/Update.command" > log 2>&1; then cat log; exit 1; fi
  grep -q "$1" log || { cat log; exit 1; }
  [[ "$(installed)" == 0.9.9 && ! -e "$active/.zwift-in-ny-update.lock" ]] || assertion_failed "$LINENO"
}

set_version "$active" 0.9.9
package 0.10.0
run_update n
[[ "$(installed)" == 0.9.9 && "$(wc -l < "$HOME/requests")" -eq 1 ]] || assertion_failed "$LINENO"
metadata '0.10.0' true
reject 'stable'
metadata '0.10.0-rc'
reject 'stable'
metadata '0.8.1'
run_update
[[ "$(installed)" == 0.9.9 && "$(wc -l < "$HOME/requests")" -eq 1 ]] || assertion_failed "$LINENO"
metadata '0.10.1'
reject 'version'
metadata '0.10.0'
printf 'changed' >> "$HOME/package.zip"
reject 'checksum'
ln -s . "$staging/link"
package 0.10.0
reject 'file type'
unlink "$staging/link"
mv "$staging/extension/ride.js" hold
package 0.10.0
reject 'Missing ride.js'
mv hold "$staging/extension/ride.js"
mv "$staging/extension/connect.js" hold
package 0.10.0
reject 'Missing extension/connect.js'
mv hold "$staging/extension/connect.js"

# Fail both during the folder swap and during the final bridge step.
cp -R "$active" pristine
package 0.10.0
touch "$HOME/fail-move"
reject 'Restoring'
diff -qr pristine "$active"
printf '#!/bin/bash\nexit 1\n' > "$staging/scripts/bridge.sh"
package 0.10.0
reject 'refresh'
diff -qr pristine "$active"
cp "$project/scripts/bridge.sh" "$staging/scripts/bridge.sh"
printf '\n// Simulate a new bridge release.\n' >> "$staging/native/main.swift"
package 0.10.0
touch "$active/.git"
reject 'Git checkout'
unlink "$active/.git"
run_update
grep -q 'No Mac bridge installed' log
[[ "$(installed)" == 0.10.0 && -f "$active/personal-file" && ! -e "$HOME/Library" ]] || assertion_failed "$LINENO"
[[ -x "$active/Update.command" && -x "$active/Install.command" ]] || assertion_failed "$LINENO"
[[ "$(wc -l < "$HOME/requests")" -eq 2 ]] || assertion_failed "$LINENO"
grep -q '/download/v0.10.0/Zwift-in-NY.zip$' "$HOME/requests"
backups=("$temp"/Zwift-in-NY-backup-*)
[[ "${#backups[@]}" == 1 ]] || assertion_failed "$LINENO"
diff -qr pristine/extension "${backups[0]}/extension"
run_update
grep -q 'No update needed' log
[[ "$(wc -l < "$HOME/requests")" -eq 1 ]] || assertion_failed "$LINENO"
package 0.10.1
run_update
[[ "$(installed)" == 0.10.1 ]] || assertion_failed "$LINENO"
if grep -q 'Checking the Mac bridge' log; then exit 1; fi
echo 'OK · offline update, consent, version order, ZIP integrity, bridge rollback and backup'
