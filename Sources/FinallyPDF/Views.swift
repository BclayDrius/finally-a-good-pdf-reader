import SwiftUI
import ReaderCore
import PDFKit

// MARK: - Root

struct ContentView: View {
    @Environment(AppModel.self) private var m
    @State private var dropping = false
    @State private var size = CGSize.zero
    @State private var reveal = false

    private var barThickness: CGFloat { m.navPos.isVertical ? 60 : 40 }
    private var barAlignment: Alignment {
        switch m.navPos { case .top: .top; case .left: .leading; case .right: .trailing; default: .bottom }
    }

    /// The document itself, plus the floating "back" pill.
    private var reading: some View {
        ZStack(alignment: .bottom) {
            Group {
                if m.mode == .page { PDFContainer(model: m) } else { ReaderContainer(model: m) }
            }
            .id(m.mode)
            .transaction { $0.animation = nil }

            BackPill().padding(.bottom, 16)
        }
    }

    @ViewBuilder private var document: some View {
        if m.fullScreen || m.navPos == .hidden {
            // Immersive: nothing reserved. The page bar slides in only when the pointer goes to its edge.
            reading.overlay(alignment: barAlignment) {
                if m.navPos != .hidden {
                    NavBar(vertical: m.navPos.isVertical)
                        .frame(width: m.navPos.isVertical ? barThickness : nil, height: m.navPos.isVertical ? nil : barThickness)
                        .opacity(reveal || !m.fullScreen ? 1 : 0)
                        .allowsHitTesting(reveal || !m.fullScreen)
                        .animation(.easeOut(duration: 0.18), value: reveal)
                }
            }
        } else {
            HStack(spacing: 0) {
                if m.navPos == .left { NavBar(vertical: true).frame(width: barThickness) }
                VStack(spacing: 0) {
                    if m.navPos == .top { NavBar(vertical: false).frame(height: barThickness) }
                    reading
                    if m.navPos == .bottom { NavBar(vertical: false).frame(height: barThickness) }
                }
                if m.navPos == .right { NavBar(vertical: true).frame(width: barThickness) }
            }
        }
    }

    var body: some View {
        ZStack {
            m.look.backdrop.ignoresSafeArea()
            AmbientGlow(dark: m.look.isDark).ignoresSafeArea().allowsHitTesting(false)
            if m.doc != nil && !m.showLibrary {
                ZStack(alignment: .trailing) {
                    document.padding(.trailing, m.panelOpen ? 328 : 0)

                    if m.panelOpen {
                        ControlPanel()
                            .padding(.trailing, 14).padding(.vertical, 10)
                            .frame(maxHeight: .infinity, alignment: .top)
                            .transition(.move(edge: .trailing).combined(with: .opacity))
                    }
                }
            } else {
                LibraryView()
            }
        }
        .ignoresSafeArea(.container, edges: m.fullScreen ? .all : [])
        .animation(.smooth(duration: 0.25), value: m.panelOpen)
        .animation(.smooth(duration: 0.22), value: m.back.isEmpty)
        .navigationTitle(m.showLibrary || m.doc == nil ? "Library" : (m.title.isEmpty ? "Finally a good PDF reader" : m.title))
        .toolbar(m.fullScreen ? .hidden : .automatic, for: .windowToolbar)
        .toolbar {
            ToolbarItemGroup(placement: .primaryAction) {
                if m.doc != nil && !m.showLibrary {
                    Button { m.togglePin() } label: { Label(m.pinned ? "Unpin" : "Pin to library", systemImage: m.pinned ? "pin.fill" : "pin") }
                        .help(m.pinned ? "Unpin from your library" : "Pin this PDF to your library")
                    Button { m.toggleMark() } label: { Label("Bookmark this page", systemImage: m.isMarked ? "bookmark.fill" : "bookmark") }
                        .help("Bookmark this page (⌘D)")
                    Button { m.panelOpen.toggle() } label: { Label("Controls", systemImage: "sidebar.trailing") }
                        .help("Show or hide controls (⌥⌘S)")
                    Button { m.toggleFullScreen() } label: { Label("Full screen", systemImage: "arrow.up.left.and.arrow.down.right") }
                        .help("Immersive full screen (⇧⌘F)")
                }
                Button { m.toggleLibrary() } label: { Label("Library", systemImage: "books.vertical") }
                    .help("Your library: recent, pinned and all PDFs (⌘L)")
                Button { m.openPanel() } label: { Label("Open", systemImage: "folder") }
                    .help("Open a PDF (⌘O)")
            }
        }
        .preferredColorScheme(m.look.isDark ? .dark : .light)
        .tint(Color(red: 0.10, green: 0.58, blue: 0.60))
        .onGeometryChange(for: CGSize.self, of: { $0.size }) { size = $0 }
        .onContinuousHover { phase in
            guard m.fullScreen, case .active(let p) = phase else { if case .ended = phase { reveal = false }; return }
            let edge: CGFloat = 70
            let near: Bool
            switch m.navPos {
            case .bottom: near = p.y > size.height - edge
            case .top: near = p.y < edge
            case .left: near = p.x < edge
            case .right: near = p.x > size.width - edge - (m.panelOpen ? 328 : 0) && p.x < size.width - (m.panelOpen ? 328 : 0)
            case .hidden: near = false
            }
            if near != reveal { reveal = near }
        }
        .onReceive(NotificationCenter.default.publisher(for: NSWindow.didEnterFullScreenNotification)) { _ in m.fullScreenChanged(true) }
        .onReceive(NotificationCenter.default.publisher(for: NSWindow.didExitFullScreenNotification)) { _ in m.fullScreenChanged(false); reveal = false }
        .overlay { if dropping { RoundedRectangle(cornerRadius: 24).strokeBorder(.tint, lineWidth: 3).padding(8).allowsHitTesting(false) } }
        .dropDestination(for: URL.self, action: { urls, _ in
            guard let u = urls.first(where: { $0.pathExtension.lowercased() == "pdf" }) else { return false }
            m.open(u); return true
        }, isTargeted: { dropping = $0 })
    }
}

/// Two soft colour pools (the app's teal and lime) so the glass has something to refract. Pure gradients: no blur, no cost.
struct AmbientGlow: View {
    let dark: Bool
    var body: some View {
        ZStack {
            RadialGradient(colors: [Color(red: 0.10, green: 0.58, blue: 0.60).opacity(dark ? 0.30 : 0.30), .clear],
                           center: UnitPoint(x: 0.97, y: 0.06), startRadius: 0, endRadius: 520)
            RadialGradient(colors: [Color(red: 0.78, green: 0.94, blue: 0.38).opacity(dark ? 0.16 : 0.38), .clear],
                           center: UnitPoint(x: 0.92, y: 0.98), startRadius: 0, endRadius: 560)
        }
    }
}

// MARK: - Go back (undo for "I scrolled too far")

struct BackPill: View {
    @Environment(AppModel.self) private var m

    var body: some View {
        if let b = m.back.last {
            HStack(spacing: 10) {
                Button { m.goBack() } label: {
                    Label("Back to page \(b.page + 1)", systemImage: "arrow.uturn.backward").font(.system(size: 13, weight: .semibold))
                }
                .buttonStyle(.plain).help("Return to where you were (⌘[)")
                if m.forward.last != nil {
                    Button { m.goForward() } label: { Image(systemName: "arrow.uturn.forward") }
                        .buttonStyle(.plain).help("Go forward again (⌘])")
                }
                Button { m.back.removeAll(); m.forward.removeAll() } label: { Image(systemName: "xmark").font(.system(size: 10, weight: .bold)) }
                    .buttonStyle(.plain).foregroundStyle(.secondary).help("Dismiss")
            }
            .padding(.horizontal, 16).padding(.vertical, 10)
            .glassEffect(.regular.interactive(), in: Capsule())
            .transition(.move(edge: .bottom).combined(with: .opacity))
        } else if m.forward.last != nil {
            Button { m.goForward() } label: { Label("Forward", systemImage: "arrow.uturn.forward").font(.system(size: 13, weight: .semibold)) }
                .buttonStyle(.plain)
                .padding(.horizontal, 16).padding(.vertical, 10)
                .glassEffect(.regular.interactive(), in: Capsule())
                .transition(.move(edge: .bottom).combined(with: .opacity))
        }
    }
}

// MARK: - Page bar (a normal docked bar; put it where you like)

struct NavBar: View {
    @Environment(AppModel.self) private var m
    let vertical: Bool
    @State private var typed = ""
    @FocusState private var editing: Bool

    private var pageBinding: Binding<Double> {
        Binding(get: { Double(m.pageIndex) }, set: { m.goTo(Int($0.rounded()), record: false) })
    }
    private var range: ClosedRange<Double> { 0...Double(max(1, m.pageCount - 1)) }
    private var percent: Int { m.pageCount > 1 ? Int((Double(m.pageIndex) / Double(m.pageCount - 1) * 100).rounded()) : 0 }

    private var field: some View {
        TextField("", text: $typed)
            .textFieldStyle(.plain).multilineTextAlignment(vertical ? .center : .trailing)
            .frame(width: vertical ? 40 : 40).monospacedDigit().focused($editing)
            .font(.system(size: 13, weight: .semibold))
            .onSubmit { if let n = Int(typed) { m.goTo(n - 1) }; typed = "\(m.pageIndex + 1)"; editing = false }
    }

    private func step(_ icon: String, _ action: @escaping () -> Void) -> some View {
        Button(action: action) { Image(systemName: icon).font(.system(size: 12, weight: .semibold)).frame(width: 28, height: 28).contentShape(Rectangle()) }
            .buttonStyle(.plain)
    }

    var body: some View {
        @Bindable var m = m
        Group {
            if vertical {
                VStack(spacing: 8) {
                    step("chevron.up") { m.prev() }
                    field
                    Text("of \(m.pageCount)").font(.system(size: 10)).foregroundStyle(.secondary).monospacedDigit()
                    GeometryReader { g in
                        Slider(value: pageBinding, in: range, onEditingChanged: { if $0 { m.recordJump() } })
                            .controlSize(.small)
                            .frame(width: max(40, g.size.height))
                            .rotationEffect(.degrees(90))
                            .frame(width: g.size.width, height: g.size.height)
                    }
                    Text("\(percent)%").font(.system(size: 10)).foregroundStyle(.secondary).monospacedDigit()
                    step("chevron.down") { m.next() }
                }
                .padding(.vertical, 8)
            } else {
                HStack(spacing: 10) {
                    step("chevron.left") { m.prev() }
                    HStack(spacing: 4) { field; Text("of \(m.pageCount)").foregroundStyle(.secondary).monospacedDigit().font(.system(size: 13)) }
                    Slider(value: pageBinding, in: range, onEditingChanged: { if $0 { m.recordJump() } }).controlSize(.small)
                    Text("\(percent)%").font(.system(size: 12)).foregroundStyle(.secondary).monospacedDigit().frame(width: 38, alignment: .trailing)
                    step("chevron.right") { m.next() }
                }
                .padding(.horizontal, 14)
            }
        }
        .background(.bar)
        .overlay(alignment: m.navPos == .bottom ? .top : m.navPos == .top ? .bottom : m.navPos == .left ? .trailing : .leading) {
            Rectangle().fill(.separator).frame(width: vertical ? 1 : nil, height: vertical ? nil : 1)
        }
        .contextMenu {
            Picker("Page bar position", selection: $m.navPos) {
                ForEach(NavPos.allCases) { p in Label(p.title, systemImage: p.icon).tag(p) }
            }
        }
        .onAppear { typed = "\(m.pageIndex + 1)" }
        .onChange(of: m.pageIndex) { if !editing { typed = "\(m.pageIndex + 1)" } }
    }
}

// MARK: - Control panel (floating glass, side)

struct ControlPanel: View {
    @Environment(AppModel.self) private var m
    @State private var contentH: CGFloat = 400

    var body: some View {
        VStack(spacing: 14) {
            Picker("", selection: Binding(get: { m.mode }, set: { m.setMode($0) })) {
                Label("Page", systemImage: "doc.richtext").tag(ReadMode.page)
                Label("Reader", systemImage: "textformat").tag(ReadMode.reader)
            }
            .pickerStyle(.segmented).labelsHidden().controlSize(.large)

            HStack(spacing: 4) {
                ForEach(PanelTab.allCases) { t in
                    Button { m.tab = t } label: {
                        Image(systemName: t.icon).font(.system(size: 14, weight: .medium))
                            .frame(maxWidth: .infinity).frame(height: 30)
                            .background(m.tab == t ? AnyShapeStyle(.tint.opacity(0.22)) : AnyShapeStyle(.clear), in: Capsule())
                            .foregroundStyle(m.tab == t ? AnyShapeStyle(.tint) : AnyShapeStyle(.secondary))
                            .contentShape(Capsule())
                    }
                    .buttonStyle(.plain).help(t.title)
                }
            }

            ScrollView {
                Group {
                    switch m.tab {
                    case .look: LookTab()
                    case .text: TextTab()
                    case .find: FindTab()
                    case .marks: MarksTab()
                    }
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                .onGeometryChange(for: CGFloat.self, of: { $0.size.height }) { contentH = $0 }
            }
            .scrollIndicators(.hidden)
            .frame(maxHeight: contentH)
        }
        .padding(16)
        .frame(width: 300)
        .glassEffect(.regular, in: .rect(cornerRadius: 30))
    }
}

struct SectionLabel: View {
    let text: String
    var trailing: String? = nil
    var body: some View {
        HStack {
            Text(text.uppercased()).font(.system(size: 11, weight: .semibold)).tracking(0.6).foregroundStyle(.secondary)
            Spacer()
            if let t = trailing { Text(t).font(.system(size: 11)).monospacedDigit().foregroundStyle(.secondary) }
        }
    }
}

struct Chip: View {
    let selected: Bool
    let action: () -> Void
    @ViewBuilder let label: () -> any View
    var body: some View {
        Button(action: action) {
            AnyView(label())
                .padding(.horizontal, 12).padding(.vertical, 7)
                .background(selected ? AnyShapeStyle(.tint) : AnyShapeStyle(.primary.opacity(0.08)), in: Capsule())
                .foregroundStyle(selected ? AnyShapeStyle(.white) : AnyShapeStyle(.primary))
                .contentShape(Capsule())
        }
        .buttonStyle(.plain)
    }
}

// MARK: Look

struct LookTab: View {
    @Environment(AppModel.self) private var m

    var body: some View {
        @Bindable var look = m.look
        VStack(alignment: .leading, spacing: 18) {
            VStack(alignment: .leading, spacing: 10) {
                SectionLabel(text: "Theme")
                HStack(spacing: 4) {
                    ForEach(Theme.allCases) { t in
                        Button { look.theme = t } label: {
                            VStack(spacing: 6) {
                                // Fixed 58 pt frame: the selection ring lives INSIDE it, so nothing can be clipped or drift.
                                ZStack {
                                    Circle().strokeBorder(.tint, lineWidth: 3).opacity(look.theme == t ? 1 : 0)
                                    Text("Aa").font(.system(size: 17, weight: .semibold, design: .serif))
                                        .foregroundStyle(rgb(t.swatchInk))
                                        .frame(width: 48, height: 48)
                                        .background(rgb(t.swatchPaper), in: Circle())
                                        .overlay(Circle().strokeBorder(.primary.opacity(0.18), lineWidth: 1))
                                }
                                .frame(width: 58, height: 58)
                                Text(t.title).font(.system(size: 11)).foregroundStyle(look.theme == t ? .primary : .secondary)
                            }
                        }
                        .buttonStyle(.plain)
                    }
                }
            }

            VStack(alignment: .leading, spacing: 6) {
                SectionLabel(text: "Night shift", trailing: look.warmth == 0 ? "Off" : "\(Int(look.warmth * 100))%")
                HStack(spacing: 8) {
                    Image(systemName: "sun.max").foregroundStyle(.secondary)
                    Slider(value: $look.warmth, in: 0...1).tint(.orange)
                    Image(systemName: "moon.stars").foregroundStyle(.orange)
                }
            }

            VStack(alignment: .leading, spacing: 6) {
                SectionLabel(text: "Brightness", trailing: "\(Int((1 - look.dim) * 100))%")
                HStack(spacing: 8) {
                    Image(systemName: "sun.min").foregroundStyle(.secondary)
                    Slider(value: Binding(get: { 1 - look.dim }, set: { look.dim = 1 - $0 }), in: 0.3...1)
                    Image(systemName: "sun.max.fill").foregroundStyle(.secondary)
                }
            }

            VStack(alignment: .leading, spacing: 6) {
                SectionLabel(text: "Contrast", trailing: "\(Int(look.contrast * 100))%")
                HStack(spacing: 8) {
                    Image(systemName: "circle.lefthalf.filled").foregroundStyle(.secondary)
                    Slider(value: $look.contrast, in: 0.7...1.4)
                    Image(systemName: "circle.lefthalf.filled.inverse").foregroundStyle(.secondary)
                }
            }

            VStack(alignment: .leading, spacing: 8) {
                SectionLabel(text: "Page bar")
                HStack(spacing: 6) {
                    ForEach(NavPos.allCases) { p in
                        Chip(selected: m.navPos == p) { m.navPos = p } label: { Image(systemName: p.icon).font(.system(size: 13)) }
                            .help(p.title)
                    }
                }
            }

            Button("Reset look") { look.theme = .original; look.warmth = 0; look.dim = 0; look.contrast = 1 }
                .buttonStyle(.plain).font(.system(size: 12)).foregroundStyle(.secondary)
        }
    }
}

// MARK: Text

struct FlowLayout: Layout {
    var spacing: CGFloat = 6
    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
        let w = proposal.width ?? 280
        var x: CGFloat = 0, y: CGFloat = 0, rowH: CGFloat = 0
        for s in subviews {
            let sz = s.sizeThatFits(.unspecified)
            if x + sz.width > w, x > 0 { x = 0; y += rowH + spacing; rowH = 0 }
            x += sz.width + spacing; rowH = max(rowH, sz.height)
        }
        return CGSize(width: w, height: y + rowH)
    }
    func placeSubviews(in b: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
        var x = b.minX, y = b.minY, rowH: CGFloat = 0
        for s in subviews {
            let sz = s.sizeThatFits(.unspecified)
            if x + sz.width > b.maxX, x > b.minX { x = b.minX; y += rowH + spacing; rowH = 0 }
            s.place(at: CGPoint(x: x, y: y), proposal: .unspecified)
            x += sz.width + spacing; rowH = max(rowH, sz.height)
        }
    }
}

struct TextTab: View {
    @Environment(AppModel.self) private var m

    /// Touching any text control switches to Reader, so every click does something visible.
    private func reader<T>(_ get: @escaping () -> T, _ set: @escaping (T) -> Void) -> Binding<T> {
        Binding(get: get, set: { set($0); if m.mode != .reader { m.setMode(.reader) } })
    }

    var body: some View {
        let look = m.look
        VStack(alignment: .leading, spacing: 18) {
            VStack(alignment: .leading, spacing: 8) {
                SectionLabel(text: "Font")
                FlowLayout {
                    ForEach(ReaderFont.all) { f in
                        Chip(selected: look.fontID == f.id && m.mode == .reader) {
                            look.fontID = f.id; if m.mode != .reader { m.setMode(.reader) }
                        } label: { Text(f.label).font(Font(f.ns(14))) }
                    }
                }
            }

            VStack(alignment: .leading, spacing: 6) {
                SectionLabel(text: "Size", trailing: "\(Int(look.fontSize)) pt")
                HStack(spacing: 8) {
                    Text("A").font(.system(size: 12))
                    Slider(value: reader({ look.fontSize }, { look.fontSize = $0.rounded() }), in: 12...44)
                    Text("A").font(.system(size: 22))
                }
            }

            VStack(alignment: .leading, spacing: 6) {
                SectionLabel(text: "Line spacing", trailing: String(format: "%.2f", look.lineSpacing))
                Slider(value: reader({ look.lineSpacing }, { look.lineSpacing = $0 }), in: 1.0...2.1)
            }

            VStack(alignment: .leading, spacing: 6) {
                SectionLabel(text: "Column width", trailing: "\(Int(look.textWidth))")
                Slider(value: reader({ look.textWidth }, { look.textWidth = $0.rounded() }), in: 420...1100)
            }

            HStack(spacing: 6) {
                Chip(selected: !look.justify && m.mode == .reader) { look.justify = false; if m.mode != .reader { m.setMode(.reader) } } label: {
                    Label("Left", systemImage: "text.alignleft").font(.system(size: 12))
                }
                Chip(selected: look.justify && m.mode == .reader) { look.justify = true; if m.mode != .reader { m.setMode(.reader) } } label: {
                    Label("Justified", systemImage: "text.justify").font(.system(size: 12))
                }
            }

            Divider().opacity(0.5)

            VStack(alignment: .leading, spacing: 8) {
                SectionLabel(text: "Page view", trailing: m.mode == .page ? (m.fit ? "Fit" : "\(Int(m.zoom * 100))%") : nil)
                HStack(spacing: 6) {
                    ForEach(PageLayout.allCases) { l in
                        Chip(selected: m.layout == l) { m.layout = l; if m.mode != .page { m.setMode(.page) } } label: {
                            Image(systemName: l.icon).font(.system(size: 13))
                        }.help(l.title)
                    }
                    Spacer(minLength: 0)
                    Chip(selected: false) { if m.mode != .page { m.setMode(.page) }; m.smaller() } label: { Image(systemName: "minus").font(.system(size: 12, weight: .semibold)) }
                    Chip(selected: m.mode == .page && m.fit) { if m.mode != .page { m.setMode(.page) }; m.fitWidth() } label: { Text("Fit").font(.system(size: 12, weight: .semibold)) }
                    Chip(selected: false) { if m.mode != .page { m.setMode(.page) }; m.bigger() } label: { Image(systemName: "plus").font(.system(size: 12, weight: .semibold)) }
                }
            }
        }
    }
}

// MARK: Find

struct FindTab: View {
    @Environment(AppModel.self) private var m
    @FocusState private var focused: Bool

    var body: some View {
        @Bindable var m = m
        VStack(alignment: .leading, spacing: 12) {
            HStack(spacing: 8) {
                Image(systemName: "magnifyingglass").foregroundStyle(.secondary)
                TextField("Search in this PDF", text: $m.search.query)
                    .textFieldStyle(.plain).focused($focused)
                    .onSubmit { if m.search.searched && !m.search.hits.isEmpty && !m.search.running { m.stepHit(1) } else { m.runSearch() } }
                if !m.search.query.isEmpty {
                    Button { m.search.query = ""; m.clearSearch() } label: { Image(systemName: "xmark.circle.fill") }
                        .buttonStyle(.plain).foregroundStyle(.secondary)
                }
            }
            .padding(.horizontal, 12).padding(.vertical, 9)
            .background(.primary.opacity(0.08), in: Capsule())

            if m.search.running {
                HStack(spacing: 8) { ProgressView().controlSize(.small); Text("Searching…").foregroundStyle(.secondary) }.font(.system(size: 12))
            } else if m.search.searched {
                if m.search.hits.isEmpty {
                    Text("No results").font(.system(size: 12)).foregroundStyle(.secondary)
                } else {
                    HStack {
                        Text("\(m.search.index + 1) of \(m.search.hits.count)\(m.search.hits.count >= 1000 ? "+" : "")")
                            .font(.system(size: 12)).monospacedDigit().foregroundStyle(.secondary)
                        Spacer()
                        Button { m.stepHit(-1) } label: { Image(systemName: "chevron.up") }
                        Button { m.stepHit(1) } label: { Image(systemName: "chevron.down") }
                    }
                    .buttonStyle(.glass).controlSize(.small)
                }
            } else {
                Text("Press Return to search. Press Return again for the next match.")
                    .font(.system(size: 12)).foregroundStyle(.secondary)
            }
        }
        .onChange(of: m.focusFind) { focused = true }
        .onAppear { if m.focusFind > 0 { focused = true } }
    }
}

// MARK: Marks

extension MarkColor {
    var color: Color {
        switch self {
        case .red: .red; case .orange: .orange; case .yellow: .yellow
        case .green: .green; case .blue: .blue; case .purple: .purple
        }
    }
}

struct MarkRow: View {
    @Environment(AppModel.self) private var m
    let mark: Mark
    @FocusState private var focused: Bool

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            HStack(spacing: 8) {
                Menu {
                    Button("No colour") { m.updateMark(mark.id) { $0.color = nil } }
                    ForEach(MarkColor.allCases) { c in
                        Button { m.updateMark(mark.id) { $0.color = c } } label: { Label(c.rawValue.capitalized, systemImage: "circle.fill") }
                            .tint(c.color)
                    }
                } label: {
                    Image(systemName: mark.color == nil ? "bookmark" : "bookmark.fill")
                        .font(.system(size: 14))
                        .foregroundStyle(mark.color?.color ?? Color.secondary)
                        .frame(width: 20, height: 20)
                }
                .menuStyle(.button).buttonStyle(.plain).menuIndicator(.hidden).fixedSize()
                .help("Colour")

                TextField("Name", text: Binding(get: { mark.title }, set: { v in m.updateMark(mark.id) { $0.title = v } }))
                    .textFieldStyle(.plain).font(.system(size: 13, weight: .semibold)).focused($focused)

                Button { m.goTo(mark.page) } label: {
                    Text("p. \(mark.page + 1)").font(.system(size: 11, weight: .medium)).monospacedDigit()
                        .padding(.horizontal, 8).padding(.vertical, 3)
                        .background(.primary.opacity(0.1), in: Capsule())
                }.buttonStyle(.plain).help("Go to page \(mark.page + 1)")

                Button { m.removeMark(mark) } label: { Image(systemName: "xmark").font(.system(size: 10, weight: .bold)) }
                    .buttonStyle(.plain).foregroundStyle(.secondary).help("Delete bookmark")
            }
            TextField("Add a note…", text: Binding(get: { mark.note }, set: { v in m.updateMark(mark.id) { $0.note = v } }), axis: .vertical)
                .textFieldStyle(.plain).font(.system(size: 11)).foregroundStyle(.secondary).lineLimit(1...3)
                .padding(.leading, 28)
        }
        .padding(.horizontal, 12).padding(.vertical, 9)
        .background(mark.page == m.pageIndex ? AnyShapeStyle(.tint.opacity(0.18)) : AnyShapeStyle(.primary.opacity(0.06)), in: RoundedRectangle(cornerRadius: 14))
    }
}

struct MarksTab: View {
    @Environment(AppModel.self) private var m

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            Button { _ = m.addMark() } label: {
                Label("New bookmark on page \(m.pageIndex + 1)", systemImage: "bookmark.fill").frame(maxWidth: .infinity)
            }
            .buttonStyle(.glassProminent).controlSize(.large)

            if m.marks.isEmpty {
                Text("Add as many bookmarks as you like, even several on one page. Name them, colour them, add a note. The app also remembers where you stopped, so you can just close it.")
                    .font(.system(size: 12)).foregroundStyle(.secondary)
            } else {
                SectionLabel(text: "Bookmarks", trailing: "\(m.marks.count)")
                VStack(spacing: 6) { ForEach(m.marks) { MarkRow(mark: $0) } }
            }
        }
    }
}

// MARK: - Library

struct LibraryView: View {
    @Environment(AppModel.self) private var m
    @State private var query = ""

    var body: some View {
        @Bindable var m = m
        VStack(spacing: 0) {
            HStack(spacing: 14) {
                Image(nsImage: NSApp.applicationIconImage).resizable().frame(width: 48, height: 48)
                VStack(alignment: .leading, spacing: 2) {
                    Text("Library").font(.system(size: 24, weight: .semibold, design: .serif))
                    Text("Recent, pinned and every PDF on this Mac. Drop a PDF anywhere to open it.").font(.system(size: 12)).foregroundStyle(.secondary)
                }
                Spacer()
                if m.doc != nil {
                    Button { m.closeLibrary() } label: { Label("Back to reading", systemImage: "book") }.buttonStyle(.glass)
                }
                Button { m.openPanel() } label: { Label("Open PDF…", systemImage: "folder") }.buttonStyle(.glassProminent)
            }
            .padding(.horizontal, 28).padding(.top, 22).padding(.bottom, 14)

            HStack(spacing: 12) {
                Picker("", selection: $m.libraryTab) {
                    ForEach(LibraryTab.allCases) { Text($0.title).tag($0) }
                }
                .pickerStyle(.segmented).labelsHidden().fixedSize()
                HStack(spacing: 8) {
                    Image(systemName: "magnifyingglass").foregroundStyle(.secondary)
                    TextField("Filter", text: $query).textFieldStyle(.plain)
                    if !query.isEmpty { Button { query = "" } label: { Image(systemName: "xmark.circle.fill") }.buttonStyle(.plain).foregroundStyle(.secondary) }
                }
                .padding(.horizontal, 12).padding(.vertical, 7).background(.primary.opacity(0.08), in: Capsule()).frame(maxWidth: 260)
                Spacer()
            }
            .padding(.horizontal, 28).padding(.bottom, 12)

            Group {
                switch m.libraryTab {
                case .recent: RecentGrid(query: query)
                case .pinned: PinnedList(query: query)
                case .all: AllPDFs(query: query)
                }
            }
        }
    }
}

struct EmptyHint: View {
    let icon: String, title: String, text: String
    var body: some View {
        VStack(spacing: 10) {
            Image(systemName: icon).font(.system(size: 34, weight: .light)).foregroundStyle(.secondary)
            Text(title).font(.system(size: 16, weight: .semibold))
            Text(text).font(.system(size: 13)).foregroundStyle(.secondary).multilineTextAlignment(.center).frame(maxWidth: 380)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity).padding(40)
    }
}

struct ProgressBar: View {
    let value: Double
    var body: some View {
        GeometryReader { g in
            ZStack(alignment: .leading) {
                Capsule().fill(.primary.opacity(0.12))
                Capsule().fill(.tint).frame(width: max(value > 0 ? 4 : 0, g.size.width * value))
            }
        }
        .frame(height: 4)
    }
}

struct RecentGrid: View {
    @Environment(AppModel.self) private var m
    let query: String

    var body: some View {
        let items = m.recents.filter { query.isEmpty || $0.title.localizedCaseInsensitiveContains(query) }
        if items.isEmpty {
            EmptyHint(icon: "clock", title: query.isEmpty ? "Nothing here yet" : "No matches",
                      text: query.isEmpty ? "Open a PDF or drop one on this window. It will show up here, and the app will remember where you stopped." : "Try another word.")
        } else {
            ScrollView {
                LazyVGrid(columns: [GridItem(.adaptive(minimum: 168, maximum: 168), spacing: 18, alignment: .top)], alignment: .leading, spacing: 18) {
                    ForEach(items) { e in RecentCard(entry: e) }
                }
                .padding(.horizontal, 28).padding(.bottom, 28)
            }
        }
    }
}

struct RecentCard: View {
    @Environment(AppModel.self) private var m
    let entry: Entry
    @State private var image: NSImage?
    @State private var hover = false

    var body: some View {
        Button { if let u = m.library.url(for: entry) { m.open(u) } } label: {
            VStack(alignment: .leading, spacing: 10) {
                ZStack(alignment: .topTrailing) {
                    ZStack {
                        if let image { Image(nsImage: image).resizable().scaledToFill() } else { Color.primary.opacity(0.06) }
                    }
                    .frame(width: 152, height: 196).clipShape(RoundedRectangle(cornerRadius: 12))
                    if entry.pinned || hover {
                        Image(systemName: entry.pinned ? "pin.fill" : "pin").font(.system(size: 11, weight: .semibold))
                            .padding(7).background(.regularMaterial, in: Circle()).padding(6)
                            .foregroundStyle(entry.pinned ? AnyShapeStyle(.tint) : AnyShapeStyle(.secondary))
                    }
                }
                VStack(alignment: .leading, spacing: 4) {
                    Text(entry.title).font(.system(size: 12, weight: .semibold)).lineLimit(2).multilineTextAlignment(.leading)
                        .frame(height: 32, alignment: .topLeading)
                    Text("Page \(entry.page + 1) of \(entry.pageCount)").font(.system(size: 11)).foregroundStyle(.secondary)
                    ProgressBar(value: entry.progress)
                }
                .frame(width: 152, alignment: .leading)
            }
            .padding(8)
            .glassEffect(.regular.interactive(), in: .rect(cornerRadius: 22))
        }
        .buttonStyle(.plain)
        .onHover { hover = $0 }
        .contextMenu {
            Button(entry.pinned ? "Unpin" : "Pin to library") { m.setPinned(entry.path, !entry.pinned) }
            Button("Show in Finder") { NSWorkspace.shared.activateFileViewerSelecting([URL(fileURLWithPath: entry.path)]) }
            Divider()
            Button("Remove from list") { m.library.remove(entry.path); m.recentsVersion += 1 }
        }
        .task { if let u = m.library.url(for: entry) { image = Thumbs.image(for: entry, url: u) } }
    }
}

struct PinnedList: View {
    @Environment(AppModel.self) private var m
    let query: String

    var body: some View {
        let items = m.pinnedEntries.filter { query.isEmpty || $0.title.localizedCaseInsensitiveContains(query) }
        if items.isEmpty {
            EmptyHint(icon: "pin", title: query.isEmpty ? "Pin the PDFs you keep coming back to" : "No matches",
                      text: query.isEmpty ? "Pin a PDF with the pin button while reading, or from the All PDFs tab. Each pinned PDF keeps its own bookmarks, listed here." : "Try another word.")
        } else {
            ScrollView {
                LazyVStack(spacing: 12) { ForEach(items) { e in PinnedRow(entry: e) } }
                    .padding(.horizontal, 28).padding(.bottom, 28)
            }
        }
    }
}

struct PinnedRow: View {
    @Environment(AppModel.self) private var m
    let entry: Entry
    @State private var image: NSImage?

    var body: some View {
        HStack(alignment: .top, spacing: 16) {
            Button { if let u = m.library.url(for: entry) { m.open(u) } } label: {
                ZStack {
                    if let image { Image(nsImage: image).resizable().scaledToFill() } else { Color.primary.opacity(0.06) }
                }
                .frame(width: 72, height: 96).clipShape(RoundedRectangle(cornerRadius: 10))
            }.buttonStyle(.plain)

            VStack(alignment: .leading, spacing: 6) {
                HStack {
                    Text(entry.title).font(.system(size: 14, weight: .semibold)).lineLimit(1)
                    Spacer()
                    Button { m.setPinned(entry.path, false) } label: { Image(systemName: "pin.slash") }
                        .buttonStyle(.plain).foregroundStyle(.secondary).help("Unpin")
                }
                Text("Page \(entry.page + 1) of \(entry.pageCount)").font(.system(size: 11)).foregroundStyle(.secondary)
                ProgressBar(value: entry.progress).frame(maxWidth: 260)
                if entry.marks.isEmpty {
                    Text("No bookmarks yet").font(.system(size: 11)).foregroundStyle(.tertiary).padding(.top, 2)
                } else {
                    FlowLayout(spacing: 6) {
                        ForEach(entry.marks.prefix(8)) { mk in
                            Button { if let u = m.library.url(for: entry) { m.open(u, page: mk.page) } } label: {
                                HStack(spacing: 5) {
                                    Image(systemName: "bookmark.fill").font(.system(size: 9)).foregroundStyle(mk.color?.color ?? Color.secondary)
                                    Text(mk.title.isEmpty ? "Page \(mk.page + 1)" : mk.title).lineLimit(1)
                                    Text("p. \(mk.page + 1)").foregroundStyle(.secondary).monospacedDigit()
                                }
                                .font(.system(size: 11)).padding(.horizontal, 10).padding(.vertical, 5)
                                .background(.primary.opacity(0.08), in: Capsule())
                            }.buttonStyle(.plain)
                        }
                        if entry.marks.count > 8 { Text("+\(entry.marks.count - 8) more").font(.system(size: 11)).foregroundStyle(.secondary) }
                    }
                    .padding(.top, 2)
                }
            }
        }
        .padding(14)
        .glassEffect(.regular, in: .rect(cornerRadius: 22))
        .task { if let u = m.library.url(for: entry) { image = Thumbs.image(for: entry, url: u) } }
    }
}

struct AllPDFs: View {
    @Environment(AppModel.self) private var m
    let query: String

    var body: some View {
        @Bindable var idx = m.index
        if !idx.enabled {
            VStack(spacing: 16) {
                Image(systemName: "magnifyingglass.circle").font(.system(size: 44, weight: .light)).foregroundStyle(.tint)
                Text("Find every PDF on this Mac").font(.system(size: 18, weight: .semibold))
                Text("This asks Spotlight, the search index your Mac already keeps, for PDF files in your home folder and connected drives. It runs on your Mac and nothing is uploaded or stored anywhere else. Turn it off any time.")
                    .font(.system(size: 13)).foregroundStyle(.secondary).multilineTextAlignment(.center).frame(maxWidth: 440)
                Button { idx.enabled = true } label: { Label("Find all my PDFs", systemImage: "magnifyingglass").padding(.horizontal, 8) }
                    .buttonStyle(.glassProminent).controlSize(.large)
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity).padding(40)
        } else {
            let items = idx.items.filter { query.isEmpty || $0.name.localizedCaseInsensitiveContains(query) || $0.folder.localizedCaseInsensitiveContains(query) }
            VStack(spacing: 0) {
                HStack(spacing: 10) {
                    if idx.scanning { ProgressView().controlSize(.small) }
                    Text(idx.scanning && idx.items.isEmpty ? "Searching…" : "\(items.count) PDF\(items.count == 1 ? "" : "s")\(query.isEmpty ? "" : " matching")")
                        .font(.system(size: 12)).foregroundStyle(.secondary)
                    Spacer()
                    Button("Rescan") { idx.rescan() }.buttonStyle(.plain).font(.system(size: 12)).foregroundStyle(.secondary)
                    Button("Turn off") { idx.enabled = false }.buttonStyle(.plain).font(.system(size: 12)).foregroundStyle(.secondary)
                }
                .padding(.horizontal, 30).padding(.bottom, 8)
                ScrollView {
                    LazyVStack(spacing: 2) { ForEach(items) { f in FoundRow(item: f) } }
                        .padding(.horizontal, 22).padding(.bottom, 24)
                }
            }
        }
    }
}

struct FoundRow: View {
    @Environment(AppModel.self) private var m
    let item: FoundPDF
    @State private var hover = false

    private static let rel: RelativeDateTimeFormatter = { let f = RelativeDateTimeFormatter(); f.unitsStyle = .short; return f }()

    var body: some View {
        let pinned = m.library.entry(item.path)?.pinned ?? false
        HStack(spacing: 12) {
            Image(systemName: "doc.richtext").font(.system(size: 18)).foregroundStyle(.tint).frame(width: 26)
            VStack(alignment: .leading, spacing: 2) {
                Text(item.name).font(.system(size: 13, weight: .medium)).lineLimit(1)
                Text(item.folder).font(.system(size: 11)).foregroundStyle(.secondary).lineLimit(1).truncationMode(.head)
            }
            Spacer(minLength: 12)
            Text(ByteCountFormatter.string(fromByteCount: item.size, countStyle: .file)).font(.system(size: 11)).foregroundStyle(.secondary).monospacedDigit()
            Text(Self.rel.localizedString(for: item.modified, relativeTo: Date())).font(.system(size: 11)).foregroundStyle(.secondary).frame(width: 78, alignment: .trailing)
            Button { if pinned { m.setPinned(item.path, false) } else { m.pinFound(item) } } label: { Image(systemName: pinned ? "pin.fill" : "pin") }
                .buttonStyle(.plain).foregroundStyle(pinned ? AnyShapeStyle(.tint) : AnyShapeStyle(.secondary)).opacity(pinned || hover ? 1 : 0.35)
                .help(pinned ? "Unpin" : "Pin to library")
        }
        .padding(.horizontal, 12).padding(.vertical, 8)
        .background(hover ? AnyShapeStyle(.primary.opacity(0.07)) : AnyShapeStyle(.clear), in: RoundedRectangle(cornerRadius: 12))
        .contentShape(Rectangle())
        .onHover { hover = $0 }
        .onTapGesture { m.open(URL(fileURLWithPath: item.path)) }
        .contextMenu { Button("Show in Finder") { NSWorkspace.shared.activateFileViewerSelecting([URL(fileURLWithPath: item.path)]) } }
    }
}
