# The glass recipe

The macOS app uses the system Liquid Glass (`glassEffect`). That API does not exist elsewhere, so this file records
**what the design actually is**, in numbers, so any platform can reproduce it.

## Surfaces

| Surface | Size / shape | Notes |
|---|---|---|
| Control panel | 300 pt wide, 30 pt continuous corner radius, 16 pt padding, floats 14 pt from the right edge, 10 pt from top | the only large glass surface; holds a segmented Page/Reader switch, a 4-icon tab row, scrollable content |
| Page bar | capsule, ~44 pt tall, centred at the bottom, 16 pt above the edge | ‹ slider `n / total` › |
| Welcome cards | 22 pt radius, interactive (lift on press) | thumbnail + title + progress |
| Toolbar | system | 3 icon buttons: bookmark, controls, open |

**Rule:** glass only for floating chrome. Never glass inside glass: controls inside the panel are flat fills
(`primary @ 8 %` for chips and fields, `tint @ 22 %` for the selected tab, solid tint for the selected chip).

## Tokens

```
tint          #1A9499   (0.10, 0.58, 0.60)   selected chip, selected tab, slider, rings
section label 11 px / semibold / uppercase / tracking 0.6 / secondary
body          13 px · small captions 11–12 px · numbers monospaced-digit
chip          capsule, 12 px horizontal, 7 px vertical padding
swatch        54 px circle, 1 px hairline, 3 px tint ring when selected, "Aa" in the theme's ink on its paper
scheme        panel follows the theme: light scheme on Original/Sepia, dark scheme on Dark/Black
```

## Material (starting values for other engines)

Taken from the same look used on the Renacer landing (`backdrop-filter`) and tuned against macOS 26:

```
blur          14–22 px gaussian on what is behind
saturate      1.6 – 2.1
brightness    1.04
tint overlay  white @ 10–16 % (light scheme)  /  black @ 18–30 % (dark scheme)
rim light     1 px inner stroke, gradient white 55 % (top-left) -> 5 % (bottom-right)
shadow        0 20 44 -18  rgba(8,39,48,.45)
refraction    optional: displace backdrop samples near the edge, 8–14 px, ~1.5 IOR; RGB split (dispersion) ~1.0
```

## Mapping

| Platform | How |
|---|---|
| macOS 26 | `GlassEffectContainer` + `.glassEffect(.regular, in: shape)` (this repo) |
| Web / WebView2 / Tauri (**shortest path to Windows**) | `backdrop-filter: blur(20px) saturate(1.8) brightness(1.04)` + `background: rgba(255,255,255,.12)` + `box-shadow: inset 0 0 0 1px rgba(255,255,255,.3), …` |
| WinUI 3 | `DesktopAcrylicBackdrop` for the window, `AcrylicBrush` (in-app) for floating panels; for the real refraction a Composition `CompositionEffectBrush` (GaussianBlur + Saturation + tint) with a custom D2D pixel shader displacing near the rim |
| Linux (GTK4 / libadwaita) | `backdrop-filter` is not available; use a blurred screenshot layer or compositor blur hints |

The theme/tone engine is already platform-neutral: see `Sources/ReaderCore/Color.swift`.
