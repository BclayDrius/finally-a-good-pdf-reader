import Foundation

public struct Mark: Codable, Identifiable, Hashable {
    public var id = UUID()
    public var page: Int          // 0-based
    public var title: String
    public var date = Date()
    public init(page: Int, title: String) { self.page = page; self.title = title }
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
    public var marks: [Mark] = []
    public var id: String { path }
    public var progress: Double { pageCount > 1 ? Double(page) / Double(pageCount - 1) : 0 }

    public init(path: String, bookmark: Data?, title: String, pageCount: Int) {
        self.path = path; self.bookmark = bookmark; self.title = title; self.pageCount = pageCount
    }
}
