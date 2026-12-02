# Porting to Windows

What is reusable as is, and what has to be replaced.

## Reusable (no changes)

`Sources/ReaderCore` is Foundation-only Swift (also builds with Swift on Windows):

- **Colour engine** – `ColorMat`, `Theme`, `lookMatrix(...)`. Every theme, night shift, brightness and contrast collapse into one
  3×3 matrix + bias. Feed it to:
  - Direct2D: `CLSID_D2D1ColorMatrix` (the 5×4 matrix: put the 3×3 in, alpha row `0 0 0 1`, bias in the 5th row),
  - Web / WebView2: SVG `<feColorMatrix type="matrix">` referenced by `filter: url(#look)`,
  - Skia / Flutter: `ColorFilter.matrix`.
  Remember the matrix is defined in **sRGB (gamma) space** – wrap it in linear→sRGB / sRGB→linear curves if the engine works in linear light (macOS does; see `FilterHost.setLook`).
- **Reflow** – `Reflow.reflow(_:)` turns hard-wrapped extracted text into paragraphs.
- **Data model** – `Entry` / `Mark` JSON (`library.json`): position, zoom, bookmarks, per document. Same file format on every platform.

## To replace

| Piece | macOS | Windows |
|---|---|---|
| PDF engine | PDFKit | PDFium (`pdfium-render`, or `PdfiumViewer`) or `Windows.Data.Pdf` |
| UI | SwiftUI | WinUI 3, or a WebView2 shell (Tauri) reusing the CSS recipe in `docs/GLASS.md` |
| Reader text view | TextKit 2 | RichTextBlock / a virtualised list of pages (one item per PDF page) |
| Glass | `glassEffect` | see `docs/GLASS.md` |
| File type / "Open with" | `CFBundleDocumentTypes` | file association in the installer |

## Suggested path

1. Tauri + PDFium (pdf.js is the pragmatic fallback) + the CSS glass from `docs/GLASS.md`.
2. Re-implement `ReaderCore` in TypeScript/Rust from the 40 lines of matrix math (tests in `Tests/ReaderCoreTests` document the expected values),
   or compile the Swift package for Windows and call it.
3. Keep `library.json` compatible so a synced folder keeps your place across Mac and PC.
