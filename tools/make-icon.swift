// Draws the app icon (glassy page on a deep gradient) and builds AppIcon.icns. Usage: swift tools/make-icon.swift <outdir>
import AppKit

let out = CommandLine.arguments.count > 1 ? CommandLine.arguments[1] : "build"
try? FileManager.default.createDirectory(atPath: out, withIntermediateDirectories: true)

func draw(_ s: CGFloat) -> NSImage {
    NSImage(size: NSSize(width: s, height: s), flipped: false) { r in
        let ctx = NSGraphicsContext.current!.cgContext
        let inset = s * 0.055
        let body = r.insetBy(dx: inset, dy: inset)
        let squircle = NSBezierPath(roundedRect: body, xRadius: body.width * 0.225, yRadius: body.width * 0.225)
        ctx.saveGState(); squircle.addClip()
        let g = CGGradient(colorsSpace: CGColorSpaceCreateDeviceRGB(),
                           colors: [NSColor(red: 0.07, green: 0.42, blue: 0.47, alpha: 1).cgColor,
                                    NSColor(red: 0.04, green: 0.13, blue: 0.22, alpha: 1).cgColor] as CFArray, locations: [0, 1])!
        ctx.drawLinearGradient(g, start: CGPoint(x: body.minX, y: body.maxY), end: CGPoint(x: body.maxX, y: body.minY), options: [])
        // soft glow
        let glow = CGGradient(colorsSpace: CGColorSpaceCreateDeviceRGB(),
                              colors: [NSColor(red: 0.78, green: 0.94, blue: 0.38, alpha: 0.55).cgColor, NSColor(red: 0.78, green: 0.94, blue: 0.38, alpha: 0).cgColor] as CFArray, locations: [0, 1])!
        ctx.drawRadialGradient(glow, startCenter: CGPoint(x: body.minX + body.width * 0.2, y: body.minY + body.height * 0.15), startRadius: 0,
                               endCenter: CGPoint(x: body.minX + body.width * 0.2, y: body.minY + body.height * 0.15), endRadius: body.width * 0.7, options: [])
        // page (centred, slightly up) with a soft shadow
        let pw = body.width * 0.44, ph = body.width * 0.56
        let page = NSRect(x: body.midX - pw / 2, y: body.midY - ph / 2 + body.width * 0.05, width: pw, height: ph)
        ctx.saveGState()
        ctx.setShadow(offset: CGSize(width: 0, height: -s * 0.022), blur: s * 0.05, color: NSColor.black.withAlphaComponent(0.38).cgColor)
        NSColor(white: 0.98, alpha: 1).setFill()
        NSBezierPath(roundedRect: page, xRadius: pw * 0.09, yRadius: pw * 0.09).fill()
        ctx.restoreGState()
        NSColor(white: 0.22, alpha: 0.85).setFill()
        for i in 0..<5 {
            let w = pw * (i == 4 ? 0.42 : 0.70)
            NSBezierPath(roundedRect: NSRect(x: page.minX + pw * 0.15, y: page.maxY - ph * (0.17 + 0.125 * CGFloat(i)), width: w, height: ph * 0.04),
                         xRadius: ph * 0.02, yRadius: ph * 0.02).fill()
        }
        // glass control pill sitting on the page's lower edge, fully inside the icon
        let pill = NSRect(x: body.midX - body.width * 0.21, y: page.minY - body.width * 0.075, width: body.width * 0.42, height: body.width * 0.15)
        let pp = NSBezierPath(roundedRect: pill, xRadius: pill.height / 2, yRadius: pill.height / 2)
        ctx.saveGState()
        ctx.setShadow(offset: CGSize(width: 0, height: -s * 0.012), blur: s * 0.03, color: NSColor.black.withAlphaComponent(0.35).cgColor)
        NSColor(red: 0.07, green: 0.30, blue: 0.36, alpha: 0.55).setFill(); pp.fill()
        ctx.restoreGState()
        ctx.saveGState(); pp.addClip()
        let gl = CGGradient(colorsSpace: CGColorSpaceCreateDeviceRGB(),
                            colors: [NSColor.white.withAlphaComponent(0.62).cgColor, NSColor.white.withAlphaComponent(0.14).cgColor] as CFArray, locations: [0, 1])!
        ctx.drawLinearGradient(gl, start: CGPoint(x: pill.midX, y: pill.maxY), end: CGPoint(x: pill.midX, y: pill.minY), options: [])
        ctx.restoreGState()
        // slider knob inside the pill
        NSColor.white.withAlphaComponent(0.95).setFill()
        let k = pill.height * 0.56
        NSBezierPath(ovalIn: NSRect(x: pill.minX + pill.width * 0.28, y: pill.midY - k / 2, width: k, height: k)).fill()
        NSColor.white.withAlphaComponent(0.55).setStroke(); pp.lineWidth = s * 0.006; pp.stroke()
        ctx.restoreGState()
        NSColor.white.withAlphaComponent(0.18).setStroke(); squircle.lineWidth = s * 0.004; squircle.stroke()
        return true
    }
}

let set = "\(out)/AppIcon.iconset"
try? FileManager.default.removeItem(atPath: set)
try! FileManager.default.createDirectory(atPath: set, withIntermediateDirectories: true)
for (name, px) in [("16", 16), ("16@2x", 32), ("32", 32), ("32@2x", 64), ("128", 128), ("128@2x", 256), ("256", 256), ("256@2x", 512), ("512", 512), ("512@2x", 1024)] {
    let img = draw(CGFloat(px))
    let rep = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: px, pixelsHigh: px, bitsPerSample: 8, samplesPerPixel: 4, hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0)!
    NSGraphicsContext.saveGraphicsState()
    NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: rep)
    img.draw(in: NSRect(x: 0, y: 0, width: px, height: px))
    NSGraphicsContext.restoreGraphicsState()
    try! rep.representation(using: .png, properties: [:])!.write(to: URL(fileURLWithPath: "\(set)/icon_\(name).png"))
}
let p = Process(); p.launchPath = "/usr/bin/iconutil"; p.arguments = ["-c", "icns", set, "-o", "\(out)/AppIcon.icns"]; try! p.run(); p.waitUntilExit()
print("icon ok")
