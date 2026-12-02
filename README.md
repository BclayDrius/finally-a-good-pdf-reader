# Finally a good PDF reader

A fast, tiny, native macOS PDF reader built around one idea: **change how the page looks with one click**, and **never lose your place**.
Liquid Glass controls float at the side; everything else gets out of your way.

![platform](https://img.shields.io/badge/macOS-26%2B-black) ![swift](https://img.shields.io/badge/Swift-6-orange)

## What it does

| | |
|---|---|
| **Themes** | Original · Dark (soft charcoal) · Black (true black, OLED) · Sepia. Photos keep their hues in dark themes. |
| **Night shift** | A warm tone slider (0–100 %), independent of the theme. |
| **Brightness / contrast** | Dim the page below the display's minimum, or push contrast. |
| **Reader mode** | Reflows the PDF's text into a clean column. Pick the **font** (New York, SF, Georgia, Charter, Palatino, OpenDyslexic if installed…), **size**, **line spacing**, **column width**, left / justified. Touching any text control switches to Reader automatically. |
| **Page mode** | The original pages: Scroll, Two pages, Single; zoom / fit width. |
| **Immersive full screen** | `⇧⌘F`: edge to edge, no title bar, no border, no corners. Controls disappear; the page bar slides in when the pointer touches its edge. `Esc` exits. |
| **Go back** | Scrolled too far, or jumped by mistake? A **Back to page N** pill appears (also `⌘[`); `⌘]` goes forward again. It remembers the exact spot, not just the page. |
| **Page bar** | A plain docked bar (‹ page of N, slider, % ›). Put it **top, bottom, left, right** or hide it: Look tab, the Read menu, or right-click the bar. |
| **Resume anywhere** | Closes and reopens on the exact page **and scroll position**, zoom, mode and theme. Per-document memory, moved files are found again. |
| **Bookmarks** | `⌘D` on any page; list with page snippet in the **Marks** tab; `⌘]` / `⌘[` jump between them. |
| **Find** | Searches the whole PDF on a background copy (never blocks), highlights every match. |
| **Recents** | Welcome screen with cover thumbnails and a progress bar per book. |
| Also | Drag & drop, password-protected PDFs, Open Recent menu, "Open With" from Finder. |

### Shortcuts

`⌘O` open · `⇧⌘F` immersive full screen · `⌘[` / `⌘]` back / forward · `⌘D` bookmark · `⌥⌘[` / `⌥⌘]` previous / next bookmark · `⌘F` find · `⌘G` / `⇧⌘G` next / previous match · `⌘R` Page ⇄ Reader · `⌥⌘S` hide / show controls ·
`⌘+` / `⌘−` zoom (Page) or font size (Reader) · `⌘0` fit width · `⌃⌘1…4` themes · `⇧⌘D` dark on / off.

## Why it is light

- **Zero idle cost**: no timers, no polling, no animations running. Idle CPU is 0 %.
- **One GPU filter** does every theme / tone / brightness / contrast: they are composed into a single 3×3 colour matrix on the CPU once, then run as one `CIColorMatrix` on the layer. Neutral look = filter removed.
- **PDFKit** renders the pages (tiled, lazy); the Reader is a single **TextKit 2** view that lays out only what is on screen, with text extracted on a background copy of the document, in chunks (the first screen is ready after 4 pages).
- Saving is debounced (position 0.7 s after you stop scrolling, disk 0.9 s later) and flushed on quit / app switch.

## Build

Requires macOS 26 (Tahoe) and Xcode 26+.

```bash
./build.sh            # builds build/Finally a good PDF reader.app
./build.sh install    # also copies it to /Applications
swift test            # tests for the portable core
```

The app is ad-hoc signed (runs on your Mac; for distribution use your own Developer ID + notarization).
State lives in `~/Library/Application Support/FinallyPDF/library.json` (positions, bookmarks) and `UserDefaults` (look settings).

## Layout

```
Sources/ReaderCore/   platform-neutral: colour math, themes, reflow, data model  (Foundation only, tested)
Sources/FinallyPDF/   macOS app: SwiftUI + PDFKit + TextKit 2, Liquid Glass UI
docs/GLASS.md         the glass design recipe, written for porting
docs/PORTING.md       how to bring it to Windows
tools/make-icon.swift draws the app icon
```

## Windows

Planned. The glass look and the reading logic are written to be portable: see [docs/GLASS.md](docs/GLASS.md) and [docs/PORTING.md](docs/PORTING.md).
