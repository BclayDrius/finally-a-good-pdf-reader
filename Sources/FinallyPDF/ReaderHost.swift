import SwiftUI
import ReaderCore
import AppKit

/// Reader mode: the PDF's text, reflowed, in the font / size / width you choose.
/// One TextKit 2 text view (lazy layout, so even 1000-page books stay instant), filtered on the GPU like Page mode.
@MainActor
final class ReaderHost: FilterHost {
    struct Style: Equatable { var font = ""; var size = 0.0; var spacing = 0.0; var justify = false }

    let scroll = NSScrollView()
    let tv = NSTextView(usingTextLayoutManager: true)
    let note = NSTextField(wrappingLabelWithString: "")
    weak var model: AppModel?
    private var token: UUID?
    private var store: ReaderStore?
    private var starts: [Int] = []
    private var markerLens: [Int] = []
    private var style = Style()
    private var lookSnapshot: (width: Double, ready: Bool) = (0, false)
    private var restore: (page: Int, frac: Double)?
    private var current = 0
    private var obs: NSObjectProtocol?
    private var saveWork: DispatchWorkItem?

    override init(frame: NSRect) {
        super.init(frame: frame)
        layer?.backgroundColor = NSColor.white.cgColor
        scroll.frame = bounds
        scroll.autoresizingMask = [.width, .height]
        scroll.drawsBackground = false
        scroll.hasVerticalScroller = true
        scroll.scrollerStyle = .overlay
        scroll.autohidesScrollers = true
        tv.isEditable = false
        tv.isSelectable = true
        tv.drawsBackground = false
        tv.isVerticallyResizable = true
        tv.isHorizontallyResizable = false
        tv.autoresizingMask = [.width]
        tv.textContainer?.widthTracksTextView = true
        tv.textContainerInset = NSSize(width: 40, height: 56)
        scroll.documentView = tv
        addSubview(scroll)

        note.alignment = .center
        note.font = .systemFont(ofSize: 15)
        note.textColor = NSColor(white: 0.35, alpha: 1)
        note.isHidden = true
        addSubview(note)

        scroll.contentView.postsBoundsChangedNotifications = true
        obs = NotificationCenter.default.addObserver(forName: NSView.boundsDidChangeNotification, object: scroll.contentView, queue: .main) { [weak self] _ in
            MainActor.assumeIsolated { self?.viewportMoved() }
        }
    }
    required init?(coder: NSCoder) { fatalError() }
    override func viewDidMoveToWindow() { window?.makeFirstResponder(tv) }

    // MARK: Layout

    override func layout() {
        super.layout()
        guard let model else { return }
        let w = bounds.width
        let col = min(CGFloat(model.look.textWidth), max(200, w - 56))
        let inset = max(20, ((w - col) / 2).rounded())
        if abs(inset - tv.textContainerInset.width) > 0.5 { tv.textContainerInset = NSSize(width: inset, height: 56) }
        note.frame = NSRect(x: 40, y: bounds.midY - 40, width: max(100, w - 80), height: 80)
        runRestore()
    }

    // MARK: Sync with the model

    func sync(_ m: AppModel) {
        model = m
        setLook(m.look.matrix)
        if token != m.docToken {
            token = m.docToken
            reset()
            if let r = m.pending { restore = (r.page, r.frac); m.pending = nil }
            store = m.readerStore
            store?.onAppend = { [weak self] chunk in self?.append(chunk) }
            if let s = store { append(s.pages, resetNote: false) }
            updateNote()
        }
        let look = m.look
        let st = Style(font: look.fontID, size: look.fontSize, spacing: look.lineSpacing, justify: look.justify)
        if st != style { restyle(st) }
        if lookSnapshot.width != look.textWidth { lookSnapshot.width = look.textWidth; needsLayout = true }
    }

    private func reset() {
        tv.textStorage?.setAttributedString(NSAttributedString())
        starts = []; markerLens = []; current = 0
        style = Style()
    }

    // MARK: Text

    private func bodyAttrs(_ s: Style) -> [NSAttributedString.Key: Any] {
        let p = NSMutableParagraphStyle()
        p.lineHeightMultiple = s.spacing
        p.paragraphSpacing = s.size * 0.75
        p.alignment = s.justify ? .justified : .natural
        p.hyphenationFactor = s.justify ? 0.9 : 0
        return [.font: ReaderFont.find(s.font).ns(CGFloat(s.size)), .paragraphStyle: p, .foregroundColor: NSColor(white: 0.09, alpha: 1)]
    }
    private func markerAttrs() -> [NSAttributedString.Key: Any] {
        let p = NSMutableParagraphStyle()
        p.alignment = .center
        p.paragraphSpacingBefore = 30
        p.paragraphSpacing = 10
        return [.font: NSFont.systemFont(ofSize: 11, weight: .semibold), .paragraphStyle: p,
                .foregroundColor: NSColor(white: 0.55, alpha: 1), .kern: 1.5]
    }

    private func append(_ chunk: [String], resetNote: Bool = true) {
        defer { if resetNote { updateNote() } }
        guard !chunk.isEmpty, let ts = tv.textStorage, let m = model else { return }
        let look = m.look
        if style == Style() { style = Style(font: look.fontID, size: look.fontSize, spacing: look.lineSpacing, justify: look.justify) }
        let body = bodyAttrs(style), mark = markerAttrs()
        ts.beginEditing()
        for text in chunk {
            let n = starts.count + 1
            starts.append(ts.length)
            let marker = "\(n)\n"
            markerLens.append((marker as NSString).length)
            ts.append(NSAttributedString(string: marker, attributes: mark))
            ts.append(NSAttributedString(string: text + "\n", attributes: body))
        }
        ts.endEditing()
        runRestore()
    }

    private func restyle(_ s: Style) {
        let anchor = currentPosition()
        style = s
        guard let ts = tv.textStorage, ts.length > 0 else { return }
        let body = bodyAttrs(s), mark = markerAttrs()
        ts.beginEditing()
        ts.setAttributes(body, range: NSRange(location: 0, length: ts.length))
        for (i, st) in starts.enumerated() { ts.setAttributes(mark, range: NSRange(location: st, length: markerLens[i])) }
        ts.endEditing()
        restore = (anchor.0, anchor.1)
        DispatchQueue.main.async { [weak self] in self?.runRestore() }
    }

    private func updateNote() {
        guard let s = store else { note.isHidden = true; return }
        if s.noText {
            note.stringValue = "This PDF has no selectable text (it’s probably a scan).\nUse Page view to read it."
            note.isHidden = false
        } else { note.isHidden = true }
    }

    // MARK: Position

    private func topOffset() -> Int? {
        guard let tlm = tv.textLayoutManager, let tcm = tv.textContentStorage else { return nil }
        let y = max(0, scroll.contentView.bounds.minY - tv.textContainerOrigin.y + 24)
        guard let f = tlm.textLayoutFragment(for: CGPoint(x: 2, y: y)) else { return nil }
        return tcm.offset(from: tcm.documentRange.location, to: f.rangeInElement.location)
    }

    private func page(forOffset o: Int) -> Int {
        var lo = 0, hi = starts.count - 1
        while lo < hi { let mid = (lo + hi + 1) / 2; if starts[mid] <= o { lo = mid } else { hi = mid - 1 } }
        return max(0, lo)
    }

    func currentPosition() -> (Int, Double) {
        guard !starts.isEmpty, let o = topOffset() else { return (current, 0) }
        let p = page(forOffset: o)
        let end = p + 1 < starts.count ? starts[p + 1] : (tv.textStorage?.length ?? 1)
        let len = max(1, end - starts[p])
        return (p, min(1, max(0, Double(o - starts[p]) / Double(len))))
    }

    private func viewportMoved() {
        guard !starts.isEmpty, restore == nil, let o = topOffset() else { return }
        let p = page(forOffset: o)
        if p != current { current = p; model?.pageIndex = p }
        saveWork?.cancel()
        let w = DispatchWorkItem { [weak self] in MainActor.assumeIsolated { self?.model?.captureLocation(); self?.model?.noteSettled() } }
        saveWork = w
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.7, execute: w)
    }

    func scroll(toPage p: Int, frac: Double) {
        guard p < starts.count else { restore = (p, frac); return }
        let end = p + 1 < starts.count ? starts[p + 1] : (tv.textStorage?.length ?? 0)
        let off = starts[p] + Int(Double(max(0, end - starts[p] - 1)) * frac)
        guard let tcm = tv.textContentStorage, let tlm = tv.textLayoutManager,
              let loc = tcm.location(tcm.documentRange.location, offsetBy: off),
              let f = tlm.textLayoutFragment(for: loc) else { return }
        let y = f.layoutFragmentFrame.minY + tv.textContainerOrigin.y
        scroll.contentView.scroll(to: NSPoint(x: 0, y: max(0, y - 8)))
        scroll.reflectScrolledClipView(scroll.contentView)
        current = p
        model?.pageIndex = p
    }

    private func runRestore() {
        guard let r = restore, bounds.width > 10 else { return }
        if r.page < starts.count {
            restore = nil
            scroll(toPage: r.page, frac: r.frac)
        } else if store?.done == true {
            restore = nil
        }
    }

    // MARK: Search

    func findAll(_ q: String) -> [NSRange] {
        let s = tv.string as NSString
        var out: [NSRange] = [], from = 0
        while from < s.length, out.count < 1000 {
            let r = s.range(of: q, options: [.caseInsensitive, .diacriticInsensitive], range: NSRange(location: from, length: s.length - from))
            if r.location == NSNotFound { break }
            out.append(r); from = r.location + max(1, r.length)
        }
        return out
    }

    func reveal(_ r: NSRange) {
        tv.setSelectedRange(r)
        tv.scrollRangeToVisible(r)
        tv.showFindIndicator(for: r)
    }
}

struct ReaderContainer: NSViewRepresentable {
    let model: AppModel
    func makeNSView(context: Context) -> ReaderHost {
        let h = ReaderHost()
        h.model = model
        model.readerHost = h
        return h
    }
    func updateNSView(_ h: ReaderHost, context: Context) {
        model.readerHost = h
        h.sync(model)
    }
}
