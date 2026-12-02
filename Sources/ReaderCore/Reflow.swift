import Foundation

/// Turns the hard-wrapped text PDFKit extracts into flowing paragraphs for Reader mode.
public enum Reflow {
    public static func reflow(_ raw: String) -> String {
        let lines = raw.replacingOccurrences(of: "\r", with: "\n").components(separatedBy: "\n")
            .map { $0.trimmingCharacters(in: .whitespaces) }
        let maxLen = lines.map(\.count).max() ?? 0
        guard maxLen > 0 else { return "" }
        var out = ""
        var i = 0
        while i < lines.count {
            let line = lines[i]
            if line.isEmpty { if !out.isEmpty && !out.hasSuffix("\n") { out += "\n" }; i += 1; continue }
            out += line
            let next = i + 1 < lines.count ? lines[i + 1] : ""
            if next.isEmpty {
                out += "\n"
            } else if line.hasSuffix("-"), let f = next.first, f.isLowercase {
                out.removeLast()                                     // de-hyphenate a wrapped word
            } else if Double(line.count) < Double(maxLen) * 0.62, let l = line.last, ".!?:;\u{201D}\"".contains(l) {
                out += "\n"                                          // short line ending a sentence = paragraph end
            } else if Double(line.count) < Double(maxLen) * 0.5, let f = next.first, f.isUppercase || f.isNumber {
                out += "\n"                                          // short line, no full stop, next starts a new sentence = heading
            } else {
                out += " "
            }
            i += 1
        }
        return out.trimmingCharacters(in: .whitespacesAndNewlines)
    }
}

