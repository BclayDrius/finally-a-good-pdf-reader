#!/bin/bash
# Renders docs/art/*.html into docs/images/*.png with headless Chrome. usage: tools/render-art.sh
set -euo pipefail
cd "$(dirname "$0")/.."
CHROME="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
render(){ "$CHROME" --headless=new --disable-gpu --hide-scrollbars --force-device-scale-factor=1 --window-size="$2,$3" --screenshot="docs/images/$1.png" "file://$PWD/docs/art/$1.html" >/dev/null 2>&1; echo "docs/images/$1.png"; }
render banner 1600 720
render themes 1600 1330
render features 1600 800
render how-it-works 1600 430
