<p align="center">
  <img src="docs/images/banner.png" alt="Finally a good PDF reader" width="100%">
</p>

<p align="center">
  <a href="https://github.com/BclayDrius/finally-a-good-pdf-reader/releases/latest"><img alt="Download" src="https://img.shields.io/github/v/release/BclayDrius/finally-a-good-pdf-reader?label=download&color=1a9499&style=for-the-badge"></a>
  <img alt="macOS 26+" src="https://img.shields.io/badge/macOS-26%2B-111?style=for-the-badge&logo=apple&logoColor=white">
  <img alt="Windows 10/11" src="https://img.shields.io/badge/Windows-10%20%7C%2011-0078D4?style=for-the-badge&logo=windows&logoColor=white">
  <img alt="License MIT" src="https://img.shields.io/badge/license-MIT-c6ef62?style=for-the-badge&labelColor=333">
</p>

<p align="center">
  <b>A fast, tiny PDF reader that changes how the page looks with one click, and never loses your place.</b><br>
  Dark · Black · Sepia · night shift · Reader mode with your fonts · named bookmarks · a library of every PDF you own.
</p>

<p align="center">
  <a href="#download">Download</a> ·
  <a href="#features">Features</a> ·
  <a href="#screenshots">Screenshots</a> ·
  <a href="#shortcuts">Shortcuts</a> ·
  <a href="#how-it-stays-fast">How it stays fast</a> ·
  <a href="#build-from-source">Build</a> ·
  <a href="#author">Author</a>
</p>

---

## Download

| | |
|---|---|
| **macOS** (Apple silicon and Intel, macOS 26 Tahoe or newer) | [**Finally-a-good-PDF-reader-1.0.0.dmg**](https://github.com/BclayDrius/finally-a-good-pdf-reader/releases/latest) |
| **Windows** (10 and 11, 64-bit) | [**Installer (.exe)** or **portable (.exe)**](https://github.com/BclayDrius/finally-a-good-pdf-reader/releases/latest) |

**macOS install:** open the DMG and drag the app onto *Applications*. The first time, right-click the app and choose **Open** (it is open source and not notarized by Apple yet). If macOS still refuses, run once:

```bash
xattr -dr com.apple.quarantine "/Applications/Finally a good PDF reader.app"
```

**Windows install:** run the installer. If SmartScreen warns you (the app is not code-signed yet), click *More info → Run anyway*. The portable build needs no install.

Your PDFs never leave your computer. There is no account, no analytics, no network access.

## Why

Most PDF readers show one fixed white page and forget where you were. Reading at night, or for hours, deserves better:

- **Change the page, not your eyes.** One click to a soft charcoal, a true black for OLED, or warm sepia. Add a night-shift tone. Dim below the display's minimum.
- **Reflow when the layout gets in the way.** Reader mode turns the PDF into a clean column with the typeface, size and spacing you like.
- **Never lose your place.** Close the app mid-paragraph; it reopens on the same page, same scroll position, same zoom and look. Scrolled too far? **Back to page N** returns to the exact spot.
- **Stay light.** No timers, no polling, 0 % CPU while you read.

## Screenshots

<p align="center">
  <img src="docs/screenshots/macos-hero-light.png" alt="Reading a PDF with the glass control panel" width="49%">
  <img src="docs/screenshots/macos-reader-dark.png" alt="Reader mode, dark theme with night shift" width="49%">
</p>
<p align="center">
  <sub><b>Page mode</b> with the glass control panel &nbsp;·&nbsp; <b>Reader mode</b>, dark theme with night shift</sub>
</p>

<p align="center">
  <img src="docs/images/themes.png" alt="One page in four looks: Original, Sepia, Dark and Black" width="100%">
</p>

<p align="center">
  <img src="docs/screenshots/macos-bookmarks.png" alt="Named, coloured bookmarks with notes" width="49%">
  <img src="docs/screenshots/macos-back.png" alt="The Back to page button, with the page bar on the left" width="49%">
</p>
<p align="center">
  <sub><b>Named bookmarks</b>: colour, note, several per page &nbsp;·&nbsp; <b>Back to page N</b> after scrolling too far, with the page bar moved to the left</sub>
</p>

### Your library

<p align="center">
  <img src="docs/screenshots/macos-library-recent.png" alt="Recent PDFs with thumbnails and progress" width="32%">
  <img src="docs/screenshots/macos-library-pinned.png" alt="Pinned PDFs with their own bookmarks" width="32%">
  <img src="docs/screenshots/macos-library-all.png" alt="Every PDF on the computer, found with Spotlight" width="32%">
</p>
<p align="center">
  <sub><b>Recent</b> · <b>Pinned</b>, each with its own bookmarks · <b>All PDFs</b>, an opt-in search of your whole computer</sub>
</p>

### Windows

<p align="center">
  <img src="docs/screenshots/windows-reader-dark.png" alt="Windows: Reader mode, dark theme" width="49%">
  <img src="docs/screenshots/windows-page-light.png" alt="Windows: two-page layout with bookmarks and the Back button" width="49%">
</p>
<p align="center">
  <img src="docs/screenshots/windows-library.png" alt="Windows: library with recent and pinned PDFs" width="49%">
  <img src="docs/screenshots/windows-panel-look.png" alt="Windows: the glass control panel" width="49%">
</p>
<p align="center">
  <sub>The Windows app has the same features, the same shortcuts logic and the same <code>library.json</code>. These screenshots show its interface rendered by Electron; on Windows 11 the window also gets the native title bar buttons and a Mica material.</sub>
</p>


## Features

<p align="center">
  <img src="docs/images/features.png" alt="Feature overview" width="100%">
</p>

| | |
|---|---|
| **Themes** | Original · Dark (soft charcoal) · Black (true black, OLED) · Sepia. Photos keep their hues in the dark themes. |
| **Night shift, brightness, contrast** | Three sliders, independent of the theme. |
| **Reader mode** | Reflowed text in one column. Font, size, line spacing, column width, left or justified. Touching any text control switches to Reader for you. |
| **Page mode** | The original pages: continuous scroll, two pages, or single page; zoom and fit width. |
| **Resume anywhere** | Reopens at the exact page, scroll position, zoom, mode and theme. Per document. Moved files are found again. |
| **Library** | **Recent** with covers and progress · **Pinned** files, each with its own bookmarks · **All PDFs**: an opt-in search of your whole computer (macOS asks Spotlight; Windows scans your Documents, Downloads and Desktop plus folders you choose). |
| **Bookmarks** | As many as you like, even several on one page. Give each a name, a colour and a note. Jump between them from the keyboard. |
| **Go back / forward** | A pill appears when you jump or scroll 2+ pages away: **Back to page N**. Exact position, not just the page. |
| **Page bar** | A plain docked bar (‹ page of N, slider, % ›). Put it **top, bottom, left, right** or hide it. |
| **Immersive full screen** | Edge to edge: no title bar, no border, no corners. Controls hide; the page bar slides in at its edge. `Esc` exits. |
| **Find** | Searches the whole PDF without blocking, highlights every match. |
| **Also** | Drag and drop, password-protected PDFs, "Open with" from the file manager, one shared `library.json` format on both platforms. |

## Shortcuts

| | macOS | Windows |
|---|---|---|
| Open | `⌘O` | `Ctrl+O` |
| Library | `⌘L` (or the toolbar button) | Library tab in the side panel |
| Pin to library | `⇧⌘P` (or the pin button) | pin button on a card or in the toolbar |
| Immersive full screen | `⇧⌘F` · `Esc` exits | `Ctrl+Shift+F` or `F11` · `Esc` exits |
| Bookmark this page | `⌘D` | `Ctrl+D` |
| Previous / next bookmark | `⌥⌘[` / `⌥⌘]` | `Ctrl+Alt+[` / `Ctrl+Alt+]` |
| Back / forward in history | `⌘[` / `⌘]` | `Ctrl+[` / `Ctrl+]` or `Alt+←` / `Alt+→` |
| Find, next, previous | `⌘F`, `⌘G`, `⇧⌘G` | `Ctrl+F`, `F3` or `Ctrl+G`, with `Shift` for previous |
| Page ⇄ Reader | `⌘R` | `Ctrl+R` |
| Show / hide controls | `⌥⌘S` | `Ctrl+Alt+S` |
| Zoom (Page) or font size (Reader) | `⌘+` `⌘−` | `Ctrl+=` `Ctrl+−` |
| Fit width (Page) | `⌘0` | `Ctrl+0` |
| Dark on / off | `⇧⌘D` (themes `⌃⌘1…4`) | `Ctrl+Shift+D` (themes from the panel) |

## How it stays fast

<p align="center">
  <img src="docs/images/how-it-works.png" alt="Every look is folded into one colour matrix run in a single GPU pass" width="100%">
</p>

- **Zero idle cost.** No timers, no polling, no animation running. Idle CPU is 0 %.
- **One GPU pass for every look.** Theme, night shift, brightness and contrast are composed into a single 3×3 matrix on the CPU, once, and applied as one `CIColorMatrix` (macOS) or one SVG `feColorMatrix` (Windows). A neutral look removes the filter entirely.
- **Lazy by design.** PDFKit / pdf.js render only the pages on screen. Reader mode extracts text on a background copy of the document, in chunks, so the first screen is ready after four pages; the text view lays out only what you see.
- **Opening never blocks.** Files load off the main thread, so a slow disk or a permission prompt can't freeze the window.
- **Quiet saving.** Your position is saved 0.7 s after you stop scrolling, and flushed when you quit or switch apps.

## Privacy

- Nothing is uploaded. No account, no telemetry, no network calls.
- The **All PDFs** search is **off until you turn it on**, and it only lists files. On macOS it asks Spotlight, the index your Mac already keeps. On Windows it walks your Documents, Downloads, Desktop and the folders you choose.
- Your reading state lives in one human-readable file you can delete: `~/Library/Application Support/FinallyPDF/library.json` (macOS) or `%APPDATA%/Finally a good PDF reader/library.json` (Windows).

## Build from source

**macOS** (macOS 26 Tahoe, Xcode 26):

```bash
./build.sh            # build/Finally a good PDF reader.app   (universal: arm64 + x86_64)
./build.sh install    # also copy it to /Applications
./build.sh dmg        # also create dist/Finally-a-good-PDF-reader-<version>.dmg
swift test            # tests for the shared core
```

**Windows** (Node 22):

```bash
cd windows
npm ci
npm test              # tests for the shared core, ported to JS
npm start             # run it
npm run dist          # installer + portable .exe in windows/dist
```

## Project layout

```
Sources/ReaderCore/    shared logic: colour matrices, themes, reflow, library format  (Foundation only, tested)
Sources/FinallyPDF/    macOS app: SwiftUI + PDFKit + TextKit 2, Liquid Glass
windows/               Windows app: Electron + pdf.js, same features, same library.json
docs/GLASS.md          the glass design recipe, in numbers, for any platform
docs/PORTING.md        what is shared and what is platform specific
samples/               a free sample PDF to try the themes on
tools/                 icon, DMG and art generators
```

The colour engine, the reflow rules and the library file format are written once in `ReaderCore` and ported 1:1 to JavaScript, with the same tests on both sides.

## Roadmap

- [ ] Notarized macOS build and a code-signed Windows installer
- [ ] Highlights and notes on the page itself
- [ ] Choose which folders the "All PDFs" search covers (macOS)
- [ ] Linux build
- [ ] Sync `library.json` through a folder you already sync (iCloud Drive, OneDrive, Dropbox)

Ideas and bug reports are welcome: open an issue. See [CONTRIBUTING.md](CONTRIBUTING.md).

## Author

<table>
  <tr>
    <td width="120"><img src="docs/images/app-icon.png" width="96" alt=""></td>
    <td>
      <b>Barclay Leach</b><br>
      Web developer in Lima, Perú · <a href="https://barclayleach.com">barclayleach.com</a><br>
      GitHub: <a href="https://github.com/BclayDrius">@BclayDrius</a>
    </td>
  </tr>
</table>

Built because every PDF reader I tried forgot where I was and hurt my eyes at 2 a.m.

## License

[MIT](LICENSE) © 2026 Barclay Leach. The sample PDF in `samples/` is original and free to use.
