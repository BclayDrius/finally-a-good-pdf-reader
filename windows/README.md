# Finally a good PDF reader, Windows edition

Electron + vanilla JS (ES modules, no bundler) + [pdf.js](https://github.com/mozilla/pdf.js) (Apache-2.0, copied locally, nothing loaded from a CDN).
Same features as the macOS app: themes + night shift, Reader mode, exact resume, library, bookmarks, "back to page N", docked page bar, immersive full screen, find.

## Develop

```bash
cd windows
npm install        # also copies pdf.js into renderer/vendor (scripts/vendor.mjs)
npm start          # run the app
npm test           # node:test: colour engine, reflow, history, library.json, search
npm run fixtures   # regenerate the sample PDFs in test-fixtures/ (needs Google Chrome)
```

Useful environment variables for development: `FPDF_USER_DATA` (use another data folder), `FPDF_SCAN_ROOTS` (folders the opt-in scan uses instead of Documents/Downloads/Desktop), `FPDF_OPEN` (open a file at launch), `FPDF_TEST=1` (exposes `window.__app` for automation), `FPDF_LARGE=1` (allow a window larger than the screen, for screenshots).

## Build

```bash
npm run dist       # NSIS installer + portable exe in windows/dist (run it on Windows)
```

CI: `.github/workflows/windows.yml` builds on `windows-latest` for tags `v*`, pull requests touching `windows/**`, and manual runs. On a tag it attaches the `.exe` files to the GitHub release.
The build is unsigned, so Windows SmartScreen will warn on first run.

## Where your data lives

`%APPDATA%\Finally a good PDF reader\` (Electron `userData`):

| File | What |
|---|---|
| `library.json` | schema v2, shared with the macOS app: per-document position, zoom, mode, pin, bookmarks |
| `settings.json` | look (theme, night shift, brightness, contrast), reader text settings, page bar position, layout, scan folders |
| `thumbs/` | cached first-page thumbnails |
| `window.json` | window size and position |

The "Find all PDFs on this computer" scan is opt-in: nothing is scanned until you accept the prompt, only file names, folders, sizes and dates are listed, and nothing leaves your PC.

## Shortcuts

| | |
|---|---|
| Ctrl+O | Open |
| Ctrl+R | Page / Reader |
| Ctrl+F, Enter, Shift+Enter | Find, next, previous (F3 / Ctrl+G also work) |
| Ctrl+D | Add a bookmark here (several per page allowed) |
| Ctrl+Alt+[ / ] | Previous / next bookmark |
| Alt+Left / Alt+Right, Ctrl+[ / ] | Back / forward in your reading history |
| Ctrl+Alt+S | Show or hide the side panel |
| Ctrl+Shift+F, F11, Esc | Immersive full screen |
| Ctrl + / - / 0, Ctrl+wheel | Zoom (Page) or font size (Reader), fit width |
| Space, PageUp/Down, arrows, Home/End | Scroll |
| Ctrl+Shift+D | Toggle dark |
