import Foundation
import SwiftUI

struct FoundPDF: Identifiable, Hashable {
    let path: String
    let name: String
    let size: Int64
    let modified: Date
    var id: String { path }
    var folder: String { (URL(fileURLWithPath: path).deletingLastPathComponent().path as NSString).abbreviatingWithTildeInPath }
}

/// Opt-in, system-wide PDF finder. Uses Spotlight's index (nothing is crawled by the app, nothing leaves the Mac).
@MainActor @Observable
final class PDFIndex {
    var enabled: Bool { didSet { UserDefaults.standard.set(enabled, forKey: "indexEnabled"); enabled ? start() : stop() } }
    var items: [FoundPDF] = []
    var scanning = false

    @ObservationIgnored private var query: NSMetadataQuery?
    @ObservationIgnored private var observers: [NSObjectProtocol] = []

    init() {
        enabled = UserDefaults.standard.bool(forKey: "indexEnabled")
        if enabled { start() }
    }

    func start() {
        stop(clear: false)
        let q = NSMetadataQuery()
        q.predicate = NSPredicate(format: "%K == %@", NSMetadataItemContentTypeKey, "com.adobe.pdf")
        // Home folder + connected drives. (Hidden override for testing: defaults write … indexScope <folder>)
        if let only = UserDefaults.standard.string(forKey: "indexScope") { q.searchScopes = [only] }
        else { q.searchScopes = [NSMetadataQueryUserHomeScope, "/Volumes"] }
        q.sortDescriptors = [NSSortDescriptor(key: NSMetadataItemFSContentChangeDateKey, ascending: false)]
        q.notificationBatchingInterval = 0.5
        let nc = NotificationCenter.default
        for name in [NSNotification.Name.NSMetadataQueryDidFinishGathering, .NSMetadataQueryDidUpdate] {
            observers.append(nc.addObserver(forName: name, object: q, queue: .main) { [weak self] _ in
                MainActor.assumeIsolated { self?.harvest() }
            })
        }
        observers.append(nc.addObserver(forName: .NSMetadataQueryGatheringProgress, object: q, queue: .main) { [weak self] _ in
            MainActor.assumeIsolated { self?.scanning = true }
        })
        query = q
        scanning = true
        q.start()
    }

    func stop(clear: Bool = true) {
        query?.stop(); query = nil
        observers.forEach(NotificationCenter.default.removeObserver); observers = []
        scanning = false
        if clear { items = [] }
    }

    func rescan() { if enabled { start() } }

    private static let skip = ["/Library/", "/.Trash/", "/node_modules/", ".app/", "/.git/", "/.build/", "/DerivedData/", "/Caches/", "/.cache/"]

    private func harvest() {
        guard let q = query else { return }
        q.disableUpdates()
        var out: [FoundPDF] = []
        out.reserveCapacity(q.resultCount)
        for i in 0..<q.resultCount {
            guard let it = q.result(at: i) as? NSMetadataItem, let path = it.value(forAttribute: NSMetadataItemPathKey) as? String else { continue }
            if Self.skip.contains(where: { path.contains($0) }) || path.contains("/.") { continue }
            let name = (path as NSString).lastPathComponent
            let size = (it.value(forAttribute: NSMetadataItemFSSizeKey) as? NSNumber)?.int64Value ?? 0
            let date = (it.value(forAttribute: NSMetadataItemFSContentChangeDateKey) as? Date) ?? .distantPast
            out.append(FoundPDF(path: path, name: name, size: size, modified: date))
        }
        items = out
        scanning = false
        q.enableUpdates()
    }
}
