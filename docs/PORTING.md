# One app, two platforms

The Windows app lives in [`windows/`](../windows) (Electron + pdf.js). It is a port of the macOS app, not a rewrite: the parts that define how the reader *behaves* are shared, the parts that touch the operating system are not.

## Shared (written once, ported 1:1, tested on both sides)

| Piece | macOS | Windows |
|---|---|---|
| **Colour engine**: `ColorMat`, `Theme`, `lookMatrix(...)`. Every theme, night shift, brightness and contrast collapse into one 3×3 matrix + bias. | `Sources/ReaderCore/Color.swift` → `CIColorMatrix` (wrapped in sRGB curves, because Core Image works in linear light) | `windows/renderer/core/color.js` → one SVG `<feColorMatrix color-interpolation-filters="sRGB">` |
| **Reflow**: hard-wrapped extracted text → paragraphs (de-hyphenation, headings kept apart) | `Sources/ReaderCore/Reflow.swift` | `windows/renderer/core/reflow.js` |
| **Library format**: positions, bookmarks, pins, per document | `Sources/ReaderCore/Models.swift` | `windows/renderer/core/library.js` |
| **History** (back / forward) | `AppModel.swift` | `windows/renderer/core/history.js` |

The tests are the contract. `Tests/ReaderCoreTests/CoreTests.swift` and `windows/test/*.test.js` assert the same numbers: if you change a matrix or a rule on one side, the other side's tests tell you.

### `library.json` (v2)

Both apps read and write the same file, so a synced folder keeps your place across a Mac and a PC.

```json
{
  "version": 2,
  "entries": [{
    "path": "/Users/me/Documents/book.pdf",
    "title": "book", "pageCount": 320,
    "page": 41, "x": 0, "y": 612.5, "scale": 1.42, "fit": true, "frac": 0.0,
    "reader": false, "pinned": true, "opened": "2026-12-02T01:50:00Z",
    "marks": [{ "id": "…uuid…", "page": 12, "title": "Chapter 2", "note": "re-read", "color": "orange", "date": "2026-12-02T01:50:00Z" }]
  }]
}
```

`page` is 0-based. `x`/`y` are PDF-space points of the top-left of the visible area. `color` is one of `red, orange, yellow, green, blue, purple`. Readers are tolerant: missing fields get defaults.

## Platform specific

| Piece | macOS | Windows |
|---|---|---|
| PDF engine | PDFKit | pdf.js (bundled, no CDN) |
| UI | SwiftUI, system Liquid Glass | HTML/CSS, `backdrop-filter` glass recipe ([GLASS.md](GLASS.md)), Mica on Windows 11 |
| Reader text view | TextKit 2 (lazy layout) | virtualised per-page blocks |
| "All PDFs" search | Spotlight (`NSMetadataQuery`) | opt-in folder walk of Documents, Downloads, Desktop and folders you choose |
| Packaging | universal `.app` in a DMG (`./build.sh dmg`) | NSIS installer + portable `.exe` (GitHub Actions) |

## Adding a third platform

1. Port `ReaderCore` (about 40 lines of matrix math, the reflow rules, the JSON shape). The tests in both existing suites are the spec.
2. Pick a PDF engine and a UI; apply the colour matrix as a single filter on the page layer.
3. Keep the file format. That is what makes the reader feel like one app.
