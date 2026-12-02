import SwiftUI
import ReaderCore
import PDFKit

/// Hosts a view and runs ONE Core Image colour-matrix filter on its layer (GPU). Used by Page and Reader modes.
class FilterHost: NSView {
    private var applied: ColorMat?
    private var didApply = false

    override init(frame: NSRect) {
        super.init(frame: frame)
        wantsLayer = true
        layerUsesCoreImageFilters = true
    }
    required init?(coder: NSCoder) { fatalError() }

    func setLook(_ m: ColorMat) {
        guard !didApply || m != applied else { return }
        didApply = true; applied = m
        // Core Image works in linear light; wrap the matrix in sRGB curves so themes behave like CSS filters.
        if m == .identity { layer?.filters = nil; return }
        let to = CIFilter(name: "CILinearToSRGBToneCurve"), back = CIFilter(name: "CISRGBToneCurveToLinear")
        layer?.filters = [to, m.ciFilter(), back].compactMap { $0 }
    }
}

struct PDFContainer: NSViewRepresentable {
    let model: AppModel

    func makeCoordinator() -> Coordinator { Coordinator(model) }

    func makeNSView(context: Context) -> PDFHost {
        let host = PDFHost()
        context.coordinator.attach(host)
        return host
    }

    func updateNSView(_ host: PDFHost, context: Context) { context.coordinator.sync() }

    final class PDFHost: FilterHost {
        let pdf = PDFView()
        override init(frame: NSRect) {
            super.init(frame: frame)
            pdf.frame = bounds
            pdf.autoresizingMask = [.width, .height]
            pdf.autoScales = true
            pdf.displayDirection = .vertical
            pdf.displaysPageBreaks = true
            pdf.pageBreakMargins = NSEdgeInsets(top: 12, left: 0, bottom: 12, right: 0)
            pdf.interpolationQuality = .high
            addSubview(pdf)
        }
        required init?(coder: NSCoder) { fatalError() }
        override func viewDidMoveToWindow() { window?.makeFirstResponder(pdf) }
    }

    @MainActor
    final class Coordinator: NSObject {
        let model: AppModel
        weak var host: PDFHost?
        var token: UUID?
        var layout: PageLayout?
        var shadows: Bool?
        var gapApplied: Theme?
        var saveWork: DispatchWorkItem?
        var obs: [NSObjectProtocol] = []

        init(_ m: AppModel) { model = m }

        func attach(_ h: PDFHost) {
            host = h
            model.pdfView = h.pdf
            let nc = NotificationCenter.default
            obs.append(nc.addObserver(forName: .PDFViewPageChanged, object: h.pdf, queue: .main) { [weak self] _ in
                MainActor.assumeIsolated { self?.pageChanged() }
            })
            obs.append(nc.addObserver(forName: .PDFViewScaleChanged, object: h.pdf, queue: .main) { [weak self] _ in
                MainActor.assumeIsolated {
                    guard let s = self, let p = s.host?.pdf else { return }
                    s.model.zoom = Double(p.scaleFactor); s.model.fit = p.autoScales; s.scheduleSave()
                }
            })
            if let sv = scrollView(in: h.pdf) {
                sv.scrollerStyle = .overlay
                sv.autohidesScrollers = true
            }
            if let clip = scrollView(in: h.pdf)?.contentView {
                clip.postsBoundsChangedNotifications = true
                obs.append(nc.addObserver(forName: NSView.boundsDidChangeNotification, object: clip, queue: .main) { [weak self] _ in
                    MainActor.assumeIsolated { self?.scheduleSave() }
                })
            }
        }

        func scrollView(in v: NSView) -> NSScrollView? {
            if let s = v as? NSScrollView { return s }
            for c in v.subviews { if let s = scrollView(in: c) { return s } }
            return nil
        }

        func pageChanged() {
            guard let p = host?.pdf, let cur = p.currentPage, let d = model.doc else { return }
            let i = d.index(for: cur)
            if i != model.pageIndex { model.pageIndex = i }
            scheduleSave()
        }

        func scheduleSave() {
            saveWork?.cancel()
            let w = DispatchWorkItem { [weak self] in MainActor.assumeIsolated { self?.model.captureLocation(); self?.model.noteSettled() } }
            saveWork = w
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.7, execute: w)
        }

        func sync() {
            guard let host else { return }
            let pdf = host.pdf
            let look = model.look
            host.setLook(look.matrix)
            let g = look.theme.gap
            if gapApplied != look.theme { gapApplied = look.theme; pdf.backgroundColor = NSColor(srgbRed: g.0, green: g.1, blue: g.2, alpha: 1) }
            let wantShadows = !look.isDark
            if shadows != wantShadows { shadows = wantShadows; pdf.pageShadowsEnabled = wantShadows }

            if token != model.docToken {
                token = model.docToken
                layout = nil
                pdf.document = model.doc
                applyLayout(keepPage: false)
                attempt(0)
            } else {
                applyLayout(keepPage: true)
            }
        }

        func applyLayout(keepPage: Bool) {
            let want = model.layout
            guard layout != want, let pdf = host?.pdf else { return }
            let page = pdf.currentPage
            layout = want
            switch want {
            case .scroll: pdf.displayMode = .singlePageContinuous; pdf.displaysAsBook = false
            case .twoUp: pdf.displayMode = .twoUpContinuous; pdf.displaysAsBook = true
            case .single: pdf.displayMode = .singlePage; pdf.displaysAsBook = false
            }
            if keepPage, let page { pdf.go(to: page) }
        }

        /// Jump to the saved spot once the view has a real size.
        func attempt(_ n: Int) {
            DispatchQueue.main.asyncAfter(deadline: .now() + (n == 0 ? 0.02 : 0.05)) { [weak self] in
                MainActor.assumeIsolated {
                    guard let self, let pdf = self.host?.pdf, let d = self.model.doc, let r = self.model.pending else { return }
                    if pdf.bounds.width < 10 && n < 20 { self.attempt(n + 1); return }
                    self.model.pending = nil
                    if r.fit || r.scale == nil { pdf.autoScales = true }
                    else if let s = r.scale { pdf.autoScales = false; pdf.scaleFactor = CGFloat(s) }
                    if let pg = d.page(at: r.page) {
                        if let x = r.x, let y = r.y { pdf.go(to: PDFDestination(page: pg, at: NSPoint(x: x, y: y))) }
                        else { pdf.go(to: pg) }
                    }
                    self.model.pageIndex = r.page
                    self.model.fit = pdf.autoScales
                    self.model.zoom = Double(pdf.scaleFactor)
                    self.host?.window?.makeFirstResponder(pdf)
                }
            }
        }
    }
}
