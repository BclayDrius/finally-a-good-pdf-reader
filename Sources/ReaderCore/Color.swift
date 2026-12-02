import Foundation

// Platform-neutral core: no SwiftUI / AppKit / PDFKit here, so it can be reused on other platforms
// (see docs/PORTING.md). Every theme is folded into ONE 3x3 matrix + bias (a "5x4 colour matrix" minus alpha),
// which maps 1:1 to CIColorMatrix (macOS), Direct2D ColorMatrix (Windows) and CSS filter matrices (web).

public struct ColorMat: Equatable {
    public var m: [Double]   // 3x3 row-major
    public var b: [Double]   // bias

    public init(m: [Double], b: [Double]) { self.m = m; self.b = b }

    public static let identity = ColorMat(m: [1, 0, 0, 0, 1, 0, 0, 0, 1], b: [0, 0, 0])
    public static let invert = ColorMat(m: [-1, 0, 0, 0, -1, 0, 0, 0, -1], b: [1, 1, 1])
    /// CSS hue-rotate(180deg): after inverting, keeps photos from turning into negatives.
    public static let hue180 = ColorMat(m: [-0.574, 1.430, 0.144, 0.426, 0.430, 0.144, 0.426, 1.430, -0.856], b: [0, 0, 0])

    public static func scale(_ s: Double, bias: Double = 0) -> ColorMat {
        ColorMat(m: [s, 0, 0, 0, s, 0, 0, 0, s], b: [bias, bias, bias])
    }
    public static func diag(_ r: Double, _ g: Double, _ bl: Double) -> ColorMat {
        ColorMat(m: [r, 0, 0, 0, g, 0, 0, 0, bl], b: [0, 0, 0])
    }
    public static func contrast(_ c: Double) -> ColorMat { scale(c, bias: 0.5 * (1 - c)) }
    public static func warm(_ w: Double) -> ColorMat { diag(1, 1 - 0.20 * w, 1 - 0.52 * w) }

    /// Apply `self` first, then `n`.
    public func then(_ n: ColorMat) -> ColorMat {
        var r = [Double](repeating: 0, count: 9)
        var rb = [Double](repeating: 0, count: 3)
        for i in 0..<3 {
            for j in 0..<3 { r[i * 3 + j] = (0..<3).reduce(0) { $0 + n.m[i * 3 + $1] * m[$1 * 3 + j] } }
            rb[i] = (0..<3).reduce(0) { $0 + n.m[i * 3 + $1] * b[$1] } + n.b[i]
        }
        return ColorMat(m: r, b: rb)
    }

    public func apply(_ c: (Double, Double, Double)) -> (Double, Double, Double) {
        let v = [c.0, c.1, c.2]
        let o = (0..<3).map { i in min(1, max(0, (0..<3).reduce(0) { $0 + m[i * 3 + $1] * v[$1] } + b[i])) }
        return (o[0], o[1], o[2])
    }
}

public enum Theme: String, CaseIterable, Identifiable {
    case original, dark, black, sepia
    public var id: String { rawValue }
    public var title: String {
        switch self { case .original: "Original"; case .dark: "Dark"; case .black: "Black"; case .sepia: "Sepia" }
    }
    public var isDark: Bool { self == .dark || self == .black }

    public var base: ColorMat {
        switch self {
        case .original: return .identity
        case .dark: return ColorMat.invert.then(.hue180).then(.scale(0.86, bias: 0.10))   // soft charcoal, easy on the eyes
        case .black: return ColorMat.invert.then(.hue180).then(.scale(0.90))              // true black, for OLED
        case .sepia:
            let t = [0.96, 0.915, 0.80], l = [0.2126, 0.7152, 0.0722]
            var m = [Double](repeating: 0, count: 9)
            for i in 0..<3 { for j in 0..<3 { m[i * 3 + j] = t[i] * ((i == j ? 0.35 : 0) + 0.65 * l[j]) } }
            return ColorMat(m: m, b: [0, 0, 0])
        }
    }
    /// Colour of the area around the pages as it exists BEFORE the theme filter (the filter turns it into the right shade).
    public var gap: (Double, Double, Double) {
        switch self {
        case .original: return (0.88, 0.88, 0.90)
        case .dark: return (0.93, 0.93, 0.93)
        case .black: return (0.93, 0.93, 0.93)
        case .sepia: return (0.88, 0.84, 0.74)
        }
    }
    public var swatchPaper: (Double, Double, Double) { base.apply((1, 1, 1)) }
    public var swatchInk: (Double, Double, Double) { base.apply((0.08, 0.08, 0.08)) }
}

/// Final colour matrix for a look: theme, then contrast, night shift (warmth) and dim.
public func lookMatrix(theme: Theme, warmth: Double, dim: Double, contrast: Double) -> ColorMat {
    theme.base.then(ColorMat.contrast(contrast).then(.warm(warmth)).then(.scale(1 - dim)))
}
