#!/bin/sh
# Open a local app window in an installed Chromium-based browser.
set -eu
dir=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd -P)
file="$dir/Covercut.html"
[ -f "$file" ] || { echo "Extract the full ZIP first."; exit 1; }
if command -v python3 >/dev/null 2>&1; then
  url=$(python3 -c 'from pathlib import Path; import sys; print(Path(sys.argv[1]).as_uri())' "$file")
  for app in google-chrome google-chrome-stable chromium chromium-browser microsoft-edge microsoft-edge-stable; do
    if command -v "$app" >/dev/null 2>&1; then
      exec "$app" "--app=$url"
    fi
  done
fi
exec xdg-open "$file"
