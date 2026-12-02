import Foundation

/// Colour tags for bookmarks (same names on every platform).
public enum MarkColor: String, Codable, CaseIterable, Identifiable {
    case red, orange, yellow, green, blue, purple
    public var id: String { rawValue }
}

public struct Mark: Codable, Identifiable, Hashable {
    public var id = UUID()
    public var page: Int            // 0-based
    public var title: String
    public var note: String = ""
    public var color: MarkColor? = nil
    public var date = Date()

    public init(page: Int, title: String, note: String = "", color: MarkColor? = nil) {
        self.page = page; self.title = title; self.note = note; self.color = color
    }

    enum CodingKeys: String, CodingKey { case id, page, title, note, color, date }
    public init(from d: Decoder) throws {
        let c = try d.container(keyedBy: CodingKeys.self)
        id = (try? c.decode(UUID.self, forKey: .id)) ?? UUID()
        page = try c.decode(Int.self, forKey: .page)
        title = (try? c.decode(String.self, forKey: .title)) ?? ""
        note = (try? c.decode(String.self, forKey: .note)) ?? ""
        color = (try? c.decodeIfPresent(MarkColor.self, forKey: .color)) ?? nil
        date = (try? c.decode(Date.self, forKey: .date)) ?? Date()
    }
}

/// Everything remembered about one PDF so we can resume exactly where the reader left off.
public struct Entry: Codable, Identifiable {
    public var path: String
    public var bookmark: Data?
    public var title: String
    public var pageCount: Int
    public var page = 0
    public var x: Double?
    public var y: Double?
    public var scale: Double?
    public var fit = true
    public var frac = 0.0          // position inside the page (Reader mode)
    public var reader = false
    public var opened = Date()
    public var pinned = false
    public var marks: [Mark] = []
    public var id: String { path }
    public var progress: Double { pageCount > 1 ? Double(page) / Double(pageCount - 1) : 0 }

    public init(path: String, bookmark: Data?, title: String, pageCount: Int) {
        self.path = path; self.bookmark = bookmark; self.title = title; self.pageCount = pageCount
    }

    enum CodingKeys: String, CodingKey { case path, bookmark, title, pageCount, page, x, y, scale, fit, frac, reader, opened, pinned, marks }
    public init(from d: Decoder) throws {
        let c = try d.container(keyedBy: CodingKeys.self)
        path = try c.decode(String.self, forKey: .path)
        bookmark = try? c.decodeIfPresent(Data.self, forKey: .bookmark)
        title = (try? c.decode(String.self, forKey: .title)) ?? URL(fileURLWithPath: path).deletingPathExtension().lastPathComponent
        pageCount = (try? c.decode(Int.self, forKey: .pageCount)) ?? 0
        page = (try? c.decode(Int.self, forKey: .page)) ?? 0
        x = try? c.decodeIfPresent(Double.self, forKey: .x)
        y = try? c.decodeIfPresent(Double.self, forKey: .y)
        scale = try? c.decodeIfPresent(Double.self, forKey: .scale)
        fit = (try? c.decode(Bool.self, forKey: .fit)) ?? true
        frac = (try? c.decode(Double.self, forKey: .frac)) ?? 0
        reader = (try? c.decode(Bool.self, forKey: .reader)) ?? false
        opened = (try? c.decode(Date.self, forKey: .opened)) ?? Date()
        pinned = (try? c.decode(Bool.self, forKey: .pinned)) ?? false
        marks = (try? c.decode([Mark].self, forKey: .marks)) ?? []
    }
}

/// On-disk format shared with the Windows app: {"version":2,"entries":[...]} with ISO-8601 dates.
public enum LibraryFormat {
    public static func encode(_ entries: [Entry]) -> Data? {
        struct File: Encodable { var version = 2; var entries: [Entry] }
        let e = JSONEncoder()
        e.dateEncodingStrategy = .iso8601
        e.outputFormatting = [.prettyPrinted, .sortedKeys]
        return try? e.encode(File(entries: entries))
    }

    public static func decode(_ data: Data) -> [Entry] {
        struct File: Decodable { var entries: [Entry] }
        let d = JSONDecoder()
        d.dateDecodingStrategy = .iso8601
        if let f = try? d.decode(File.self, from: data) { return f.entries }
        // Legacy v1: a bare array with Apple reference-date numbers.
        let legacy = JSONDecoder()
        if let list = try? legacy.decode([Entry].self, from: data) { return list }
        return []
    }
}
