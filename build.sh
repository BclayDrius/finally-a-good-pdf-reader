#!/bin/bash
# Builds "Finally a good PDF reader.app" into ./build. Add `install` to also copy it to /Applications.
set -euo pipefail
cd "$(dirname "$0")"
APP="build/Finally a good PDF reader.app"

swift build -c release
BIN="$(swift build -c release --show-bin-path)/FinallyPDF"
[ -f build/AppIcon.icns ] || swift tools/make-icon.swift build

rm -rf "$APP"
mkdir -p "$APP/Contents/MacOS" "$APP/Contents/Resources"
cp "$BIN" "$APP/Contents/MacOS/FinallyPDF"
cp Info.plist "$APP/Contents/Info.plist"
cp build/AppIcon.icns "$APP/Contents/Resources/AppIcon.icns"
codesign --force --sign - "$APP" >/dev/null 2>&1
echo "Built: $APP"

if [ "${1:-}" = "install" ]; then
  rm -rf "/Applications/Finally a good PDF reader.app"
  cp -R "$APP" /Applications/
  echo "Installed in /Applications"
fi
