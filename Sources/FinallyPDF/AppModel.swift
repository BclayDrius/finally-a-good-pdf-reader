import SwiftUI
import ReaderCore
import PDFKit
import UniformTypeIdentifiers

enum ReadMode: String { case page, reader }
enum LibraryTab: String, CaseIterable, Identifiable {
    case recent, pinned, all
    var id: String { rawValue }
    var title: String { switch self { case .recent: "Recent"; case .pinned: "Pinned"; case .all: "All PDFs" } }
}
enum PageLayout: String, CaseIterable, Identifiable {
    case scroll, twoUp, single
    var id: String { rawValue }
    var title: String { switch self { case .scroll: "Scroll"; case .twoUp: "Two pages"; case .single: "Single" } }
    var icon: String { switch self { case .scroll: "rectangle.grid.1x2"; case .twoUp: "book"; case .single: "rectangle.portrait" } }
}
enum PanelTab: String, CaseIterable, Identifiable {
    case look, text, find, marks
    var id: String { rawValue }
    var icon: String { switch self { case .look: "circle.lefthalf.filled"; case .text: "textformat.size"; case .find: "magnifyingglass"; case .marks: "bookmark" } }
    var title: String { switch self { case .look: "Look"; case .text: "Text"; case .find: "Find"; case .marks: "Marks" } }
}

/// A place in the document you can come back to.
struct Position: Equatable {
    var page: Int
    var x: Double? = nil
    var y: Double? = nil
    var frac = 0.0
}

enum NavPos: String, CaseIterable, Identifiable {
    case bottom, top, left, right, hidden
    var id: String { rawValue }
    var isVertical: Bool { self == .left || self == .right }
    var title: String { switch self { case .bottom: "Bottom"; case .top: "Top"; case .left: "Left"; case .right: "Right"; case .hidden: "Hidden" } }
    var icon: String {
        switch self {
        case .bottom: "rectangle.bottomthird.inset.filled"; case .top: "rectangle.topthird.inset.filled"
        case .left: "rectangle.leftthird.inset.filled"; case .right: "rectangle.rightthird.inset.filled"; case .hidden: "eye.slash"
        }
    }
}

struct Restore {
    var page: Int
    var x: Double?
    var y: Double?
    var scale: Double?
    var fit: Bool
    var frac: Double
}

struct SearchState {
    var query = ""
    var hits: [(page: Int, range: NSRange)] = []
    var index = 0
    var running = false
    var searched = false
}

@MainActor @Observable
final class AppModel {
    static let shared = AppModel()

    let look = Look()
    @ObservationIgnored let library = Library()

    // document
    var doc: PDFDocument?
    var docToken = UUID()
    var url: URL?
    var title = ""
    var pageCount = 0
    var pageIndex = 0
    var mode: ReadMode = .page
    var marks: [Mark] = []
    var zoom = 1.0
    var fit = true
    var search = SearchState()
    var recentsVersion = 0
    var showLibrary = false
    var pinned = false
    var libraryTab: LibraryTab { didSet { UserDefaults.standard.set(libraryTab.rawValue, forKey: "libraryTab") } }
    @ObservationIgnored let index = PDFIndex()

    // chrome
    var panelOpen: Bool { didSet { UserDefaults.standard.set(panelOpen, forKey: "panelOpen") } }
    var tab: PanelTab { didSet { UserDefaults.standard.set(tab.rawValue, forKey: "tab") } }
    var layout: PageLayout { didSet { UserDefaults.standard.set(layout.rawValue, forKey: "layout") } }
    var focusFind = 0
    var navPos: NavPos { didSet { UserDefaults.standard.set(navPos.rawValue, forKey: "navPos") } }
    var fullScreen = false
    var back: [Position] = []
    var forward: [Position] = []
    @ObservationIgnored var settled: Position?
    @ObservationIgnored private var panelBeforeFS = true

    // live views (set by the representables)
    @ObservationIgnored weak var pdfView: PDFView?
    @ObservationIgnored weak var readerHost: ReaderHost?
    @ObservationIgnored var pending: Restore?
    @ObservationIgnored var readerStore: ReaderStore?
    @ObservationIgnored var password: String?
    @ObservationIgnored private var searchToken = 0

    init() {
        let d = UserDefaults.standard
        panelOpen = d.object(forKey: "panelOpen") as? Bool ?? true
        layout = PageLayout(rawValue: d.string(forKey: "layout") ?? "") ?? .scroll
        navPos = NavPos(rawValue: d.string(forKey: "navPos") ?? "") ?? .bottom
        tab = PanelTab(rawValue: d.string(forKey: "tab") ?? "") ?? .look
        libraryTab = LibraryTab(rawValue: d.string(forKey: "libraryTab") ?? "") ?? .recent
        // Resume the last document, at the last position.
        if let path = d.string(forKey: "lastPath"), let e = library.entry(path), let u = library.url(for: e) { open(u, silently: true) }
    }

    // MARK: Opening / closing

    func openPanel() {
        let p = NSOpenPanel()
        p.allowedContentTypes = [.pdf]
        p.allowsMultipleSelection = false
        p.title = "Open a PDF"
        if p.runModal() == .OK, let u = p.url { open(u) }
    }

    /// Opens a PDF. The file is read OFF the main thread, so the window never freezes (e.g. behind macOS's one-time
    /// "allow access to Documents" prompt, or on a slow network drive).
    func open(_ url: URL, page: Int? = nil, silently: Bool = false) {
        let url = url.standardizedFileURL
        Task.detached(priority: .userInitiated) { [weak self] in
            let d = PDFDocument(url: url)
            await MainActor.run { self?.finishOpen(d, url: url, page: page, silently: silently) }
        }
    }

    private func finishOpen(_ d: PDFDocument?, url: URL, page: Int?, silently: Bool) {
        guard let d else {
            if !silently { alert("Couldn’t open this file", "It doesn’t look like a valid PDF.") }
            return
        }
        var pw: String?
        if d.isLocked {
            guard let p = askPassword(url.lastPathComponent), d.unlock(withPassword: p) else {
                if !silently { alert("Wrong password", "The PDF stayed locked.") }
                return
            }
            pw = p
        }
        captureLocation(); library.writeNow()
        let path = url.path
        var e = library.entry(path) ?? Entry(path: path, bookmark: nil, title: url.deletingPathExtension().lastPathComponent, pageCount: d.pageCount)
        e.bookmark = try? url.bookmarkData()
        e.pageCount = d.pageCount
        e.opened = Date()
        e.page = min(max(0, e.page), max(0, d.pageCount - 1))
        if UserDefaults.standard.bool(forKey: "forceReader") { e.reader = true }
        if let page { e.page = min(max(0, page), max(0, d.pageCount - 1)); e.x = nil; e.y = nil; e.frac = 0 }
        library.set(e)

        password = pw
        back = []; forward = []; settled = nil
        readerStore = nil
        search = SearchState()
        doc = d; docToken = UUID(); self.url = url
        title = e.title; pageCount = d.pageCount; pageIndex = e.page
        marks = e.marks; pinned = e.pinned; showLibrary = false
        fit = e.fit; zoom = e.scale ?? 1
        pending = Restore(page: e.page, x: e.x, y: e.y, scale: e.scale, fit: e.fit, frac: e.frac)
        mode = e.reader ? .reader : .page
        UserDefaults.standard.set(path, forKey: "lastPath")
        NSDocumentController.shared.noteNewRecentDocumentURL(url)
        recentsVersion += 1
        if mode == .reader { ensureReaderStore() }
    }

    func closeDocument() {
        captureLocation(); library.writeNow()
        doc = nil; url = nil; pdfView = nil; readerHost = nil; readerStore = nil; showLibrary = false; pinned = false
        UserDefaults.standard.removeObject(forKey: "lastPath")
        recentsVersion += 1
    }

    private func askPassword(_ name: String) -> String? {
        let a = NSAlert()
        a.messageText = "“\(name)” is password protected"
        a.informativeText = "Enter the password to read it."
        let f = NSSecureTextField(frame: NSRect(x: 0, y: 0, width: 240, height: 24))
        a.accessoryView = f
        a.addButton(withTitle: "Unlock"); a.addButton(withTitle: "Cancel")
        a.window.initialFirstResponder = f
        return a.runModal() == .alertFirstButtonReturn ? f.stringValue : nil
    }
    private func alert(_ t: String, _ m: String) {
        let a = NSAlert(); a.messageText = t; a.informativeText = m; a.runModal()
    }

    // MARK: Position (saved automatically, debounced)

    /// Snapshot the exact reading position into the library.
    func captureLocation() {
        guard let path = url?.path, var e = library.entry(path) else { return }
        e.page = pageIndex
        e.reader = mode == .reader
        e.marks = marks
        if mode == .page, let v = pdfView, let dest = v.currentDestination, let p = dest.page, let d = doc {
            e.page = d.index(for: p); e.x = dest.point.x; e.y = dest.point.y
            e.fit = v.autoScales; e.scale = Double(v.scaleFactor)
        } else if mode == .reader, let h = readerHost {
            let (pg, f) = h.currentPosition()
            e.page = pg; e.frac = f
        }
        library.set(e)
    }

    func flush() { captureLocation(); library.writeNow() }

    // MARK: Navigation

    func setMode(_ m: ReadMode) {
        guard m != mode, doc != nil else { return }
        captureLocation()
        let p = pageIndex, f = library.entry(url?.path ?? "")?.frac ?? 0
        pending = Restore(page: p, x: nil, y: nil, scale: nil, fit: fit, frac: m == .reader ? 0 : f)
        if m == .reader { ensureReaderStore() }
        mode = m
    }
    func toggleMode() { setMode(mode == .page ? .reader : .page) }

    func goTo(_ p: Int, record: Bool = true) {
        guard let d = doc else { return }
        let p = min(max(0, p), d.pageCount - 1)
        if record && p != pageIndex { recordJump() }
        if mode == .page { if let pg = d.page(at: p) { pdfView?.go(to: pg) } }
        else { readerHost?.scroll(toPage: p, frac: 0) }
        pageIndex = p
    }
    func next() { goTo(pageIndex + (mode == .page && layout == .twoUp ? 2 : 1), record: false) }
    func prev() { goTo(pageIndex - (mode == .page && layout == .twoUp ? 2 : 1), record: false) }

    // MARK: Back / forward (undo for "I scrolled too far")

    /// Where the reader is right now (exact, not just the page).
    func here() -> Position? {
        guard doc != nil else { return nil }
        if mode == .page, let v = pdfView, let dest = v.currentDestination, let pg = dest.page, let d = doc {
            return Position(page: d.index(for: pg), x: dest.point.x, y: dest.point.y)
        }
        if mode == .reader, let h = readerHost { let (pg, f) = h.currentPosition(); return Position(page: pg, frac: f) }
        return Position(page: pageIndex)
    }

    /// Call BEFORE a programmatic jump: remembers where you were.
    func recordJump() {
        guard let p = here() else { return }
        if back.last?.page != p.page { back.append(p); if back.count > 40 { back.removeFirst() } }
        forward = []
        settled = nil
    }

    /// Called ~0.7 s after scrolling stops. If you ended up 2+ pages from where you last rested, the old spot becomes a way back.
    func noteSettled() {
        guard pending == nil, let p = here() else { return }
        if let s = settled, abs(p.page - s.page) >= 2 {
            if back.last?.page != s.page { back.append(s); if back.count > 40 { back.removeFirst() } }
            forward = []
        }
        settled = p
    }

    private func move(to t: Position) {
        guard let d = doc else { return }
        if mode == .page {
            guard let pg = d.page(at: t.page) else { return }
            if let x = t.x, let y = t.y { pdfView?.go(to: PDFDestination(page: pg, at: NSPoint(x: x, y: y))) } else { pdfView?.go(to: pg) }
        } else { readerHost?.scroll(toPage: t.page, frac: t.frac) }
        pageIndex = t.page
    }

    func goBack() {
        guard let t = back.popLast() else { return }
        if let cur = here() { forward.append(cur) }
        move(to: t); settled = nil
    }
    func goForward() {
        guard let t = forward.popLast() else { return }
        if let cur = here() { back.append(cur) }
        move(to: t); settled = nil
    }

    // MARK: Full screen

    func toggleFullScreen() {
        (NSApp.keyWindow ?? NSApp.mainWindow ?? NSApp.windows.first { $0.isVisible })?.toggleFullScreen(nil)
    }
    func fullScreenChanged(_ on: Bool) {
        guard on != fullScreen else { return }
        fullScreen = on
        if on { panelBeforeFS = panelOpen; panelOpen = false } else { panelOpen = panelBeforeFS }
    }

    // MARK: Zoom / font size (one set of shortcuts, context-aware)

    func bigger() {
        if mode == .reader { look.fontSize = min(48, look.fontSize + 1) } else { fit = false; pdfView?.zoomIn(nil) }
    }
    func smaller() {
        if mode == .reader { look.fontSize = max(10, look.fontSize - 1) } else { fit = false; pdfView?.zoomOut(nil) }
    }
    func fitWidth() {
        if mode == .page { pdfView?.autoScales = true; fit = true }
    }

    // MARK: Bookmarks (several per document, even several per page; named, coloured, with notes)

    var isMarked: Bool { marks.contains { $0.page == pageIndex } }

    private func snippet(_ page: Int) -> String {
        var t = (doc?.page(at: page)?.string ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        t = t.replacingOccurrences(of: "\n", with: " ")
        if t.count > 70 { t = String(t.prefix(70)) + "…" }
        return t.isEmpty ? "Page \(page + 1)" : t
    }

    /// Quick toggle (toolbar star, ⌘D): add one if the page has none, otherwise clear the page's bookmarks.
    func toggleMark() {
        guard doc != nil else { return }
        if isMarked { marks.removeAll { $0.page == pageIndex } } else { marks.append(Mark(page: pageIndex, title: snippet(pageIndex))) }
        marks.sort { $0.page < $1.page }
        captureLocation()
    }

    /// Always adds another bookmark here (so one page can hold several, each with its own name).
    @discardableResult func addMark() -> UUID? {
        guard doc != nil else { return nil }
        let mk = Mark(page: pageIndex, title: snippet(pageIndex))
        marks.append(mk); marks.sort { $0.page < $1.page }
        captureLocation()
        return mk.id
    }
    func updateMark(_ id: UUID, _ change: (inout Mark) -> Void) {
        guard let i = marks.firstIndex(where: { $0.id == id }) else { return }
        change(&marks[i]); captureLocation()
    }
    func removeMark(_ m: Mark) { marks.removeAll { $0.id == m.id }; captureLocation() }
    func nextMark(_ dir: Int) {
        let target = dir > 0 ? marks.first { $0.page > pageIndex } : marks.last { $0.page < pageIndex }
        if let t = target { goTo(t.page) }
    }

    // MARK: Library (pinned files, all PDFs)

    func openLibrary() { captureLocation(); library.writeNow(); showLibrary = true }
    func closeLibrary() {
        guard doc != nil else { return }
        if let e = library.entry(url?.path ?? "") { pending = Restore(page: e.page, x: e.x, y: e.y, scale: e.scale, fit: e.fit, frac: e.frac) }
        showLibrary = false
    }
    func toggleLibrary() { if showLibrary && doc != nil { closeLibrary() } else { openLibrary() } }

    func togglePin() {
        guard let path = url?.path, var e = library.entry(path) else { return }
        e.pinned.toggle(); pinned = e.pinned; library.set(e); recentsVersion += 1
    }
    func setPinned(_ path: String, _ on: Bool) {
        if var e = library.entry(path) { e.pinned = on; library.set(e); if path == url?.path { pinned = on } }
        recentsVersion += 1
    }
    /// Pin a file found by the system-wide search (creates its library entry if it is new).
    func pinFound(_ f: FoundPDF) {
        if library.entry(f.path) == nil {
            let u = URL(fileURLWithPath: f.path)
            let pages = PDFDocument(url: u)?.pageCount ?? 0
            var e = Entry(path: f.path, bookmark: try? u.bookmarkData(), title: u.deletingPathExtension().lastPathComponent, pageCount: pages)
            e.opened = .distantPast
            library.set(e)
        }
        setPinned(f.path, true)
    }

    // MARK: Reader text

    func ensureReaderStore() {
        guard readerStore == nil, let url, doc != nil else { return }
        let store = ReaderStore()
        readerStore = store
        let pw = password
        Task.detached(priority: .userInitiated) {
            guard let d = PDFDocument(url: url) else { return }
            if d.isLocked, let pw { _ = d.unlock(withPassword: pw) }
            var buf: [String] = []
            var sent = 0
            for i in 0..<d.pageCount {
                buf.append(Reflow.reflow(d.page(at: i)?.string ?? ""))
                if buf.count >= (sent == 0 ? 4 : 30) {
                    let chunk = buf; buf = []; sent += chunk.count
                    await MainActor.run { store.append(chunk) }
                }
            }
            let rest = buf
            await MainActor.run { if !rest.isEmpty { store.append(rest) }; store.done = true; store.onAppend?([]) }
        }
    }

    // MARK: Search (runs on a private copy of the document, never blocks the UI)

    func runSearch() {
        let q = search.query.trimmingCharacters(in: .whitespacesAndNewlines)
        guard q.count >= 2, let url else { clearSearch(); return }
        searchToken += 1
        let token = searchToken
        search.running = true
        if mode == .reader {
            let ranges = readerHost?.findAll(q) ?? []
            search.hits = ranges.map { (0, $0) }; search.index = 0; search.running = false; search.searched = true
            if let r = ranges.first { recordJump(); readerHost?.reveal(r) }
            return
        }
        let pw = password
        Task.detached(priority: .userInitiated) { [weak self] in
            guard let d = PDFDocument(url: url) else { return }
            if d.isLocked, let pw { _ = d.unlock(withPassword: pw) }
            var out: [(Int, NSRange)] = []
            outer: for i in 0..<d.pageCount {
                guard let s = d.page(at: i)?.string as NSString? else { continue }
                var from = 0
                while from < s.length {
                    let r = s.range(of: q, options: [.caseInsensitive, .diacriticInsensitive], range: NSRange(location: from, length: s.length - from))
                    if r.location == NSNotFound { break }
                    out.append((i, r)); from = r.location + max(1, r.length)
                    if out.count >= 1000 { break outer }
                }
            }
            let hits = out
            await MainActor.run {
                guard let self, token == self.searchToken else { return }
                self.search.hits = hits.map { (page: $0.0, range: $0.1) }
                self.search.index = 0; self.search.running = false; self.search.searched = true
                if !hits.isEmpty { self.recordJump() }
                self.showHit()
            }
        }
    }

    func clearSearch() {
        searchToken += 1
        search.hits = []; search.index = 0; search.running = false; search.searched = false
        pdfView?.highlightedSelections = nil; pdfView?.clearSelection()
    }

    func stepHit(_ dir: Int) {
        guard !search.hits.isEmpty else { return }
        search.index = (search.index + dir + search.hits.count) % search.hits.count
        showHit()
    }

    private func showHit() {
        guard search.index < search.hits.count else { return }
        let h = search.hits[search.index]
        if mode == .reader { readerHost?.reveal(h.range); return }
        guard let d = doc, let v = pdfView else { return }
        let sels: [PDFSelection] = search.hits.prefix(400).compactMap { d.page(at: $0.page)?.selection(for: $0.range) }
        sels.forEach { $0.color = NSColor.systemYellow.withAlphaComponent(0.6) }
        v.highlightedSelections = sels
        if let cur = d.page(at: h.page)?.selection(for: h.range) {
            cur.color = NSColor.systemOrange
            v.setCurrentSelection(cur, animate: true)
            v.go(to: cur)
        }
    }

    func focusSearch() { panelOpen = true; tab = .find; focusFind += 1 }

    var recents: [Entry] { _ = recentsVersion; return library.recent(24) }
    var pinnedEntries: [Entry] { _ = recentsVersion; return library.pinned }
}
