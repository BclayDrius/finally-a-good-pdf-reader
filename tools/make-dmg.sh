#!/bin/bash
# Builds a drag-to-Applications DMG. usage: make-dmg.sh <path/to/App.app> <version>
set -euo pipefail
cd "$(dirname "$0")/.."
APP="$1"; VERSION="$2"
NAME="Finally a good PDF reader"
OUT="dist/Finally-a-good-PDF-reader-${VERSION}.dmg"
STAGE="$(mktemp -d)/stage"; RW="$(mktemp -d)/rw.dmg"
mkdir -p dist "$STAGE/.background"  # removed below unless STYLE_DMG=1
cp -R "$APP" "$STAGE/"
ln -s /Applications "$STAGE/Applications"

CHROME="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
if [ -x "$CHROME" ]; then
  "$CHROME" --headless=new --disable-gpu --hide-scrollbars --force-device-scale-factor=2 --window-size=660,400 \
    --screenshot="$STAGE/.background/bg.png" "file://$PWD/tools/dmg-bg.html" >/dev/null 2>&1 || true
fi

[ "${STYLE_DMG:-0}" = "1" ] || rm -rf "$STAGE/.background"
rm -f "$OUT" "$RW"
hdiutil create -srcfolder "$STAGE" -volname "$NAME" -fs HFS+ -format UDRW -ov "$RW" >/dev/null
DEV=$(hdiutil attach -readwrite -noverify -noautoopen "$RW" | grep -E '^/dev/' | head -1 | awk '{print $1}')
MNT="/Volumes/$NAME"

# Optional pretty Finder layout: needs macOS to let your terminal control Finder, so it is OFF by default.
#   STYLE_DMG=1 ./build.sh dmg
if [ "${STYLE_DMG:-0}" = "1" ] && [ -f "$MNT/.background/bg.png" ]; then
  timeout 40 osascript >/dev/null 2>&1 <<OSA || echo "  (Finder layout skipped)"
tell application "Finder"
  tell disk "$NAME"
    open
    set current view of container window to icon view
    set toolbar visible of container window to false
    set statusbar visible of container window to false
    set the bounds of container window to {200, 120, 860, 520}
    set opts to the icon view options of container window
    set arrangement of opts to not arranged
    set icon size of opts to 112
    set background picture of opts to file ".background:bg.png"
    set position of item "$NAME.app" of container window to {170, 215}
    set position of item "Applications" of container window to {490, 215}
    close
    open
    update without registering applications
    delay 1
    close
  end tell
end tell
OSA
fi
sync; hdiutil detach "$DEV" >/dev/null 2>&1 || hdiutil detach "$DEV" -force >/dev/null
hdiutil convert "$RW" -format UDZO -imagekey zlib-level=9 -o "$OUT" >/dev/null
echo "DMG: $OUT ($(du -h "$OUT" | cut -f1))"
