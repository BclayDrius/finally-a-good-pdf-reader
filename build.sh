#!/bin/bash
# Builds "Finally a good PDF reader.app" into ./build (universal: Apple silicon + Intel).
#   ./build.sh            build the app
#   ./build.sh install    also copy it to /Applications
#   ./build.sh dmg        also create dist/Finally-a-good-PDF-reader-<version>.dmg
set -euo pipefail
cd "$(dirname "$0")"
APP="build/Finally a good PDF reader.app"
VERSION=$(/usr/libexec/PlistBuddy -c "Print :CFBundleShortVersionString" Info.plist)

swift build -c release --arch arm64 --arch x86_64
BIN="$(swift build -c release --arch arm64 --arch x86_64 --show-bin-path)/FinallyPDF"
[ -f build/AppIcon.icns ] || swift tools/make-icon.swift build

rm -rf "$APP"
mkdir -p "$APP/Contents/MacOS" "$APP/Contents/Resources"
cp "$BIN" "$APP/Contents/MacOS/FinallyPDF"
cp Info.plist "$APP/Contents/Info.plist"
cp build/AppIcon.icns "$APP/Contents/Resources/AppIcon.icns"
codesign --force --deep --sign - "$APP" >/dev/null 2>&1
echo "Built $APP (v$VERSION, $(lipo -archs "$APP/Contents/MacOS/FinallyPDF"))"

for arg in "$@"; do
  case "$arg" in
    install)
      rm -rf "/Applications/Finally a good PDF reader.app"
      cp -R "$APP" /Applications/
      echo "Installed in /Applications" ;;
    dmg) ./tools/make-dmg.sh "$APP" "$VERSION" ;;
  esac
done
