#!/bin/sh
# Launch the adjacent editor without installing anything.
set -eu
dir=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd -P)
file="$dir/Covercut.html"
[ -f "$file" ] || { echo "Extract the full ZIP first."; exit 1; }
url=$(osascript -l JavaScript -e 'function run(args){return "file://" + args[0].split("/").map(encodeURIComponent).join("/")}' "$file")
for app in "Google Chrome" "Microsoft Edge" "Chromium"; do
  if [ -d "/Applications/$app.app" ] || [ -d "$HOME/Applications/$app.app" ]; then
    exec open -na "$app" --args "--app=$url"
  fi
done
exec open "$file"
