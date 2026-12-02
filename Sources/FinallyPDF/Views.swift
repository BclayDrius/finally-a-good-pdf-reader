import SwiftUI
import ReaderCore
import PDFKit

// MARK: - Root

struct ContentView: View {
    @Environment(AppModel.self) private var m
    @State private var dropping = false

    var body: some View {
        ZStack {
            m.look.backdrop.ignoresSafeArea()
            if m.doc != nil {
                ZStack(alignment: .trailing) {
                    Group {
                        if m.mode == .page { PDFContainer(model: m) } else { ReaderContainer(model: m) }
                    }
                    .id(m.mode)
                    .padding(.trailing, m.panelOpen ? 328 : 0)
                    .transaction { $0.animation = nil }

                    if m.panelOpen {
                        ControlPanel()
                            .padding(.trailing, 14).padding(.vertical, 10)
                            .frame(maxHeight: .infinity, alignment: .top)
                            .transition(.move(edge: .trailing).combined(with: .opacity))
                    }
                }
                .overlay(alignment: .bottom) {
                    PageBar().padding(.bottom, 16).padding(.trailing, m.panelOpen ? 328 : 0)
                }
            } else {
                WelcomeView()
            }
        }
        .animation(.smooth(duration: 0.25), value: m.panelOpen)
        .navigationTitle(m.title.isEmpty ? "Finally a good PDF reader" : m.title)
        .toolbar {
            ToolbarItemGroup(placement: .primaryAction) {
                if m.doc != nil {
                    Button { m.toggleMark() } label: { Label("Bookmark this page", systemImage: m.isMarked ? "bookmark.fill" : "bookmark") }
                        .help("Bookmark this page (⌘D)")
                    Button { m.panelOpen.toggle() } label: { Label("Controls", systemImage: "sidebar.trailing") }
                        .help("Show or hide controls (⌥⌘S)")
                }
                Button { m.openPanel() } label: { Label("Open", systemImage: "folder") }
                    .help("Open a PDF (⌘O)")
            }
        }
        .preferredColorScheme(m.look.isDark ? .dark : .light)
        .tint(Color(red: 0.10, green: 0.58, blue: 0.60))
        .overlay { if dropping { RoundedRectangle(cornerRadius: 24).strokeBorder(.tint, lineWidth: 3).padding(8).allowsHitTesting(false) } }
        .dropDestination(for: URL.self, action: { urls, _ in
            guard let u = urls.first(where: { $0.pathExtension.lowercased() == "pdf" }) else { return false }
            m.open(u); return true
        }, isTargeted: { dropping = $0 })
    }
}

// MARK: - Page bar (floating glass, bottom)

struct PageBar: View {
    @Environment(AppModel.self) private var m
    @State private var typed = ""
    @FocusState private var editing: Bool

    var body: some View {
        HStack(spacing: 8) {
            Button { m.prev() } label: { Image(systemName: "chevron.left") }
                .buttonStyle(.plain).frame(width: 28, height: 28).contentShape(Rectangle())
            Slider(value: Binding(get: { Double(m.pageIndex) }, set: { m.goTo(Int($0.rounded())) }),
                   in: 0...Double(max(1, m.pageCount - 1)))
                .frame(width: 190)
                .controlSize(.small)
            HStack(spacing: 3) {
                TextField("", text: $typed)
                    .textFieldStyle(.plain).multilineTextAlignment(.trailing)
                    .frame(width: 38).monospacedDigit().focused($editing)
                    .onSubmit { if let n = Int(typed) { m.goTo(n - 1) }; typed = "\(m.pageIndex + 1)"; editing = false }
                Text("/ \(m.pageCount)").foregroundStyle(.secondary).monospacedDigit()
            }
            .font(.system(size: 13, weight: .medium))
            Button { m.next() } label: { Image(systemName: "chevron.right") }
                .buttonStyle(.plain).frame(width: 28, height: 28).contentShape(Rectangle())
        }
        .padding(.horizontal, 12).padding(.vertical, 6)
        .glassEffect(.regular, in: Capsule())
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
                HStack(spacing: 8) {
                    ForEach(Theme.allCases) { t in
                        Button { look.theme = t } label: {
                            VStack(spacing: 6) {
                                Text("Aa").font(.system(size: 17, weight: .semibold, design: .serif))
                                    .foregroundStyle(rgb(t.swatchInk))
                                    .frame(width: 54, height: 54)
                                    .background(rgb(t.swatchPaper), in: Circle())
                                    .overlay(Circle().strokeBorder(.primary.opacity(0.18), lineWidth: 1))
                                    .overlay(Circle().strokeBorder(.tint, lineWidth: 3).padding(-3).opacity(look.theme == t ? 1 : 0))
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
                    Button { if m.mode != .page { m.setMode(.page) }; m.smaller() } label: { Image(systemName: "minus") }
                    Button { if m.mode != .page { m.setMode(.page) }; m.fitWidth() } label: { Text("Fit").font(.system(size: 12, weight: .medium)) }
                    Button { if m.mode != .page { m.setMode(.page) }; m.bigger() } label: { Image(systemName: "plus") }
                }
                .buttonStyle(.glass).controlSize(.small)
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

struct MarksTab: View {
    @Environment(AppModel.self) private var m

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            Button { m.toggleMark() } label: {
                Label(m.isMarked ? "Remove bookmark from page \(m.pageIndex + 1)" : "Bookmark page \(m.pageIndex + 1)",
                      systemImage: m.isMarked ? "bookmark.slash" : "bookmark.fill")
                    .frame(maxWidth: .infinity)
            }
            .buttonStyle(.glassProminent).controlSize(.large)

            if m.marks.isEmpty {
                Text("Your bookmarks show up here. The app also remembers where you stopped, so you can just close it.")
                    .font(.system(size: 12)).foregroundStyle(.secondary)
            } else {
                SectionLabel(text: "Bookmarks", trailing: "\(m.marks.count)")
                VStack(spacing: 4) {
                    ForEach(m.marks) { mk in
                        HStack(spacing: 10) {
                            Button { m.goTo(mk.page) } label: {
                                VStack(alignment: .leading, spacing: 2) {
                                    Text("Page \(mk.page + 1)").font(.system(size: 13, weight: .semibold))
                                    if !mk.title.isEmpty { Text(mk.title).font(.system(size: 11)).foregroundStyle(.secondary).lineLimit(2) }
                                }
                                .frame(maxWidth: .infinity, alignment: .leading).contentShape(Rectangle())
                            }.buttonStyle(.plain)
                            Button { m.removeMark(mk) } label: { Image(systemName: "xmark") .font(.system(size: 10, weight: .bold)) }
                                .buttonStyle(.plain).foregroundStyle(.secondary)
                        }
                        .padding(.horizontal, 12).padding(.vertical, 8)
                        .background(mk.page == m.pageIndex ? AnyShapeStyle(.tint.opacity(0.2)) : AnyShapeStyle(.primary.opacity(0.06)), in: RoundedRectangle(cornerRadius: 14))
                    }
                }
            }
        }
    }
}

// MARK: - Welcome

struct WelcomeView: View {
    @Environment(AppModel.self) private var m

    var body: some View {
        ScrollView {
            VStack(spacing: 28) {
                VStack(spacing: 14) {
                    Image(nsImage: NSApp.applicationIconImage).resizable().frame(width: 96, height: 96)
                    Text("Finally a good PDF reader").font(.system(size: 30, weight: .semibold, design: .serif))
                    Text("Drop a PDF here, or open one.").foregroundStyle(.secondary)
                    Button { m.openPanel() } label: { Label("Open PDF…", systemImage: "folder").padding(.horizontal, 10) }
                        .buttonStyle(.glassProminent).controlSize(.large)
                }
                .padding(.top, 50)

                let recents = m.recents
                if !recents.isEmpty {
                    VStack(alignment: .leading, spacing: 12) {
                        Text("Continue reading").font(.system(size: 15, weight: .semibold))
                        LazyVGrid(columns: [GridItem(.adaptive(minimum: 150, maximum: 190), spacing: 16)], spacing: 16) {
                            ForEach(recents) { e in RecentCard(entry: e) }
                        }
                    }
                    .frame(maxWidth: 760)
                }
            }
            .padding(30).frame(maxWidth: .infinity)
        }
    }
}

struct RecentCard: View {
    @Environment(AppModel.self) private var m
    let entry: Entry
    @State private var image: NSImage?

    var body: some View {
        Button { if let u = m.library.url(for: entry) { m.open(u) } } label: {
            VStack(alignment: .leading, spacing: 8) {
                ZStack {
                    if let image { Image(nsImage: image).resizable().scaledToFill() } else { Color.primary.opacity(0.06) }
                }
                .frame(height: 170).frame(maxWidth: .infinity).clipShape(RoundedRectangle(cornerRadius: 12))
                VStack(alignment: .leading, spacing: 4) {
                    Text(entry.title).font(.system(size: 12, weight: .semibold)).lineLimit(2).multilineTextAlignment(.leading)
                    Text("Page \(entry.page + 1) of \(entry.pageCount)").font(.system(size: 11)).foregroundStyle(.secondary)
                    ProgressView(value: entry.progress).controlSize(.mini)
                }
                .padding(.horizontal, 4)
            }
            .padding(8)
            .glassEffect(.regular.interactive(), in: .rect(cornerRadius: 22))
        }
        .buttonStyle(.plain)
        .contextMenu {
            Button("Remove from list") { m.library.remove(entry.path); m.recentsVersion += 1 }
        }
        .task { if let u = m.library.url(for: entry) { image = Thumbs.image(for: entry, url: u) } }
    }
}
