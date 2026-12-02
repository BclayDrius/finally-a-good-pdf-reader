import SwiftUI
import AppKit
import ReaderCore

extension ColorMat {
    func ciFilter() -> CIFilter? {
        guard let f = CIFilter(name: "CIColorMatrix") else { return nil }
        f.setValue(CIVector(x: m[0], y: m[1], z: m[2], w: 0), forKey: "inputRVector")
        f.setValue(CIVector(x: m[3], y: m[4], z: m[5], w: 0), forKey: "inputGVector")
        f.setValue(CIVector(x: m[6], y: m[7], z: m[8], w: 0), forKey: "inputBVector")
        f.setValue(CIVector(x: 0, y: 0, z: 0, w: 1), forKey: "inputAVector")
        f.setValue(CIVector(x: b[0], y: b[1], z: b[2], w: 0), forKey: "inputBiasVector")
        return f
    }
}

func rgb(_ t: (Double, Double, Double)) -> Color { Color(.sRGB, red: t.0, green: t.1, blue: t.2) }

// MARK: - Fonts for Reader mode

struct ReaderFont: Identifiable, Hashable {
    let id: String
    let label: String

    func ns(_ size: CGFloat) -> NSFont {
        switch id {
        case "sf": return .systemFont(ofSize: size)
        case "ny":
            let d = NSFont.systemFont(ofSize: size).fontDescriptor.withDesign(.serif)
            return d.flatMap { NSFont(descriptor: $0, size: size) } ?? .systemFont(ofSize: size)
        case "rounded":
            let d = NSFont.systemFont(ofSize: size).fontDescriptor.withDesign(.rounded)
            return d.flatMap { NSFont(descriptor: $0, size: size) } ?? .systemFont(ofSize: size)
        case "mono": return .monospacedSystemFont(ofSize: size * 0.92, weight: .regular)
        default: return NSFont(name: id, size: size) ?? .systemFont(ofSize: size)
        }
    }

    static let all: [ReaderFont] = {
        var l = [ReaderFont(id: "ny", label: "New York"), ReaderFont(id: "sf", label: "San Francisco"),
                 ReaderFont(id: "rounded", label: "Rounded"), ReaderFont(id: "mono", label: "Mono")]
        let named: [(String, String)] = [("Georgia", "Georgia"), ("Palatino-Roman", "Palatino"), ("Charter-Roman", "Charter"),
                                         ("IowanOldStyle-Roman", "Iowan"), ("Baskerville", "Baskerville"),
                                         ("AvenirNext-Regular", "Avenir Next"), ("HelveticaNeue", "Helvetica Neue"),
                                         ("TimesNewRomanPSMT", "Times"), ("OpenDyslexic-Regular", "OpenDyslexic"),
                                         ("AtkinsonHyperlegible-Regular", "Atkinson")]
        for (ps, label) in named where NSFont(name: ps, size: 12) != nil { l.append(ReaderFont(id: ps, label: label)) }
        return l
    }()
    static func find(_ id: String) -> ReaderFont { all.first { $0.id == id } ?? all[0] }
}

// MARK: - Look (all visual settings, persisted)

@Observable
final class Look {
    private let d = UserDefaults.standard

    var theme: Theme { didSet { d.set(theme.rawValue, forKey: "theme") } }
    var warmth: Double { didSet { d.set(warmth, forKey: "warmth") } }
    var dim: Double { didSet { d.set(dim, forKey: "dim") } }
    var contrast: Double { didSet { d.set(contrast, forKey: "contrast") } }

    var fontID: String { didSet { d.set(fontID, forKey: "fontID") } }
    var fontSize: Double { didSet { d.set(fontSize, forKey: "fontSize") } }
    var lineSpacing: Double { didSet { d.set(lineSpacing, forKey: "lineSpacing") } }
    var textWidth: Double { didSet { d.set(textWidth, forKey: "textWidth") } }
    var justify: Bool { didSet { d.set(justify, forKey: "justify") } }

    init() {
        let d = UserDefaults.standard
        theme = Theme(rawValue: d.string(forKey: "theme") ?? "") ?? .original
        warmth = d.object(forKey: "warmth") as? Double ?? 0
        dim = d.object(forKey: "dim") as? Double ?? 0
        contrast = d.object(forKey: "contrast") as? Double ?? 1
        fontID = d.string(forKey: "fontID") ?? "ny"
        fontSize = d.object(forKey: "fontSize") as? Double ?? 20
        lineSpacing = d.object(forKey: "lineSpacing") as? Double ?? 1.4
        textWidth = d.object(forKey: "textWidth") as? Double ?? 680
        justify = d.object(forKey: "justify") as? Bool ?? false
    }

    var matrix: ColorMat { lookMatrix(theme: theme, warmth: warmth, dim: dim, contrast: contrast) }
    var backdrop: Color { rgb(matrix.apply(theme.gap)) }
    var font: ReaderFont { ReaderFont.find(fontID) }
    var isDark: Bool { theme.isDark }
}
