import SwiftUI
import ReaderCore

@main
struct FinallyPDFApp: App {
    @NSApplicationDelegateAdaptor(AppDelegate.self) private var delegate
    @State private var model = AppModel.shared

    var body: some Scene {
        Window("Finally a good PDF reader", id: "main") {
            ContentView()
                .environment(model)
                .frame(minWidth: 720, minHeight: 520)
        }
        .defaultSize(width: 1200, height: 860)
        .commands { Menus(model: model) }
    }
}

@MainActor
final class AppDelegate: NSObject, NSApplicationDelegate {
    func application(_ application: NSApplication, open urls: [URL]) {
        if let u = urls.first { AppModel.shared.open(u) }
    }
    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { true }
    func applicationWillTerminate(_ notification: Notification) { AppModel.shared.flush() }
    func applicationDidResignActive(_ notification: Notification) { AppModel.shared.flush() }
}

struct Menus: Commands {
    let model: AppModel

    var body: some Commands {
        CommandGroup(replacing: .newItem) {
            Button("Open…") { model.openPanel() }.keyboardShortcut("o")
            Button("Library") { model.toggleLibrary() }.keyboardShortcut("l")
            Button("Pin to Library") { model.togglePin() }.keyboardShortcut("p", modifiers: [.command, .shift]).disabled(model.doc == nil)
            Menu("Open Recent") {
                let r = model.recents
                ForEach(r) { e in Button(e.title) { if let u = model.library.url(for: e) { model.open(u) } } }
                if r.isEmpty { Text("No recent PDFs") }
            }
            Divider()
            Button("Close PDF") { model.closeDocument() }.keyboardShortcut("w", modifiers: [.command, .shift]).disabled(model.doc == nil)
        }
        CommandMenu("Read") {
            Button("Page / Reader view") { model.toggleMode() }.keyboardShortcut("r")
            Button("Show or Hide Controls") { model.panelOpen.toggle() }.keyboardShortcut("s", modifiers: [.command, .option])
            Divider()
            Button("Bookmark This Page") { model.toggleMark() }.keyboardShortcut("d")
            Button("New Named Bookmark") { model.tab = .marks; model.panelOpen = true; _ = model.addMark() }.keyboardShortcut("d", modifiers: [.command, .option])
            Button("Next Bookmark") { model.nextMark(1) }.keyboardShortcut("]", modifiers: [.command, .option])
            Button("Previous Bookmark") { model.nextMark(-1) }.keyboardShortcut("[", modifiers: [.command, .option])
            Divider()
            Button("Back to Where I Was") { model.goBack() }.keyboardShortcut("[").disabled(model.back.isEmpty)
            Button("Forward") { model.goForward() }.keyboardShortcut("]").disabled(model.forward.isEmpty)
            Divider()
            Button("Immersive Full Screen") { model.toggleFullScreen() }.keyboardShortcut("f", modifiers: [.command, .shift])
            Button("Exit Full Screen") { model.toggleFullScreen() }.keyboardShortcut(.escape, modifiers: []).disabled(!model.fullScreen)
            Menu("Page Bar") {
                ForEach(NavPos.allCases) { p in Button(p.title) { model.navPos = p } }
            }
            Divider()
            Button("Find…") { model.focusSearch() }.keyboardShortcut("f")
            Button("Next Match") { model.stepHit(1) }.keyboardShortcut("g")
            Button("Previous Match") { model.stepHit(-1) }.keyboardShortcut("g", modifiers: [.command, .shift])
            Divider()
            Button("Bigger") { model.bigger() }.keyboardShortcut("+")
            Button("Smaller") { model.smaller() }.keyboardShortcut("-")
            Button("Fit Width") { model.fitWidth() }.keyboardShortcut("0")
            Divider()
            ForEach(Array(Theme.allCases.enumerated()), id: \.element) { i, t in
                Button(t.title) { model.look.theme = t }.keyboardShortcut(KeyEquivalent(Character("\(i + 1)")), modifiers: [.command, .control])
            }
            Button("Toggle Dark") { model.look.theme = model.look.theme.isDark ? .original : .dark }.keyboardShortcut("d", modifiers: [.command, .shift])
        }
    }
}
