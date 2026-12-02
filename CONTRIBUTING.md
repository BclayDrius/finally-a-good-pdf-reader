# Contributing

Thanks for helping make a good PDF reader. The project has three parts:

| Folder | What | How to run |
|---|---|---|
| `Sources/ReaderCore` | Platform-neutral logic: colour matrices, themes, reflow, library format | `swift test` |
| `Sources/FinallyPDF` | macOS app (SwiftUI + PDFKit + TextKit 2) | `./build.sh` (macOS 26, Xcode 26) |
| `windows/` | Windows app (Electron + pdf.js), same features and the same `library.json` | `cd windows && npm ci && npm test && npm start` |

Ground rules

- Keep it light. No timers, no polling, no work while idle. Prefer one GPU pass over many.
- The colour engine and the library file format are shared. If you change `Color.swift`, `Reflow.swift` or `Models.swift`, change the JS port in `windows/renderer/core/` and the tests on both sides in the same pull request.
- Privacy first: nothing is uploaded, ever. Features that look at your files (the "All PDFs" search) must be opt-in.
- Try it on a 500-page PDF before you open a PR.

Bugs and ideas: open an issue with a screenshot if it is visual.
