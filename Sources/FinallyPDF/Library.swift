import Foundation
import AppKit
import PDFKit
import ReaderCore

@MainActor
final class Library {
    private(set) var entries: [String: Entry] = [:]
    private var saveTask: Task<Void, Never>?

    static let dir: URL = {
        let u = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
            .appendingPathComponent("FinallyPDF", isDirectory: true)
        try? FileManager.default.createDirectory(at: u, withIntermediateDirectories: true)
        return u
    }()
    private static var file: URL { dir.appendingPathComponent("library.json") }

    init() {
        if let data = try? Data(contentsOf: Self.file) {
            entries = Dictionary(LibraryFormat.decode(data).map { (Self.key($0.path), $0) }, uniquingKeysWith: { a, b in a.opened >= b.opened ? a : b })
        }
    }

    /// One key per real file: /tmp and /private/tmp, or any symlinked path, must be the same document.
    nonisolated static func key(_ path: String) -> String { URL(fileURLWithPath: path).resolvingSymlinksInPath().path }

    func entry(_ path: String) -> Entry? { entries[Self.key(path)] }

    func set(_ e: Entry) { entries[Self.key(e.path)] = e; scheduleSave() }

    func remove(_ path: String) { entries[Self.key(path)] = nil; scheduleSave() }

    /// URL for an entry, following the file if it was moved (bookmark data).
    func url(for e: Entry) -> URL? {
        if FileManager.default.fileExists(atPath: e.path) { return URL(fileURLWithPath: e.path) }
        guard let b = e.bookmark else { return nil }
        var stale = false
        guard let u = try? URL(resolvingBookmarkData: b, options: [], relativeTo: nil, bookmarkDataIsStale: &stale),
              FileManager.default.fileExists(atPath: u.path) else { return nil }
        var moved = e
        moved.path = u.path
        entries[Self.key(e.path)] = nil
        entries[Self.key(moved.path)] = moved
        scheduleSave()
        return u
    }

    func recent(_ n: Int) -> [Entry] {
        entries.values.filter { url(for: $0) != nil }.sorted { $0.opened > $1.opened }.prefix(n).map { $0 }
    }
    var pinned: [Entry] {
        entries.values.filter { $0.pinned && url(for: $0) != nil }.sorted { $0.title.localizedCaseInsensitiveCompare($1.title) == .orderedAscending }
    }

    func scheduleSave() {
        saveTask?.cancel()
        saveTask = Task { [weak self] in
            try? await Task.sleep(for: .milliseconds(900))
            if !Task.isCancelled { self?.writeNow() }
        }
    }

    func writeNow() {
        saveTask?.cancel()
        guard let data = LibraryFormat.encode(Array(entries.values)) else { return }
        try? data.write(to: Self.file, options: .atomic)
    }
}

// MARK: - Thumbnails for the recents grid (disk-cached, generated lazily)

@MainActor
enum Thumbs {
    private static var mem: [String: NSImage] = [:]
    private static let dir: URL = {
        let u = FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask)[0]
            .appendingPathComponent("FinallyPDF/thumbs", isDirectory: true)
        try? FileManager.default.createDirectory(at: u, withIntermediateDirectories: true)
        return u
    }()

    static func image(for e: Entry, url: URL) -> NSImage? {
        if let i = mem[e.path] { return i }
        let name = String(e.path.utf8.reduce(UInt64(5381)) { ($0 &* 33) &+ UInt64($1) }, radix: 16) + ".png"
        let f = dir.appendingPathComponent(name)
        if let i = NSImage(contentsOf: f) { mem[e.path] = i; return i }
        guard let page = PDFDocument(url: url)?.page(at: 0) else { return nil }
        let img = page.thumbnail(of: CGSize(width: 220, height: 300), for: .mediaBox)
        if let tiff = img.tiffRepresentation, let rep = NSBitmapImageRep(data: tiff),
           let png = rep.representation(using: .png, properties: [:]) { try? png.write(to: f) }
        mem[e.path] = img
        return img
    }
}
