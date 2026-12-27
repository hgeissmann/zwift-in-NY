#!/bin/bash
# Run only on request, never from Chrome or the Bluetooth bridge.
set -euo pipefail
export PATH=/usr/bin:/bin:/usr/sbin:/sbin
cd -P "$(dirname "$0")"
exec /bin/bash scripts/update.sh
