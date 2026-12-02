import Foundation
import ReaderCore

/// Reflowed pages, filled progressively by a background task (the first pages are ready instantly).
@MainActor
final class ReaderStore {
    var pages: [String] = []
    var done = false
    var chars = 0
    var onAppend: (([String]) -> Void)?

    func append(_ chunk: [String]) {
        pages += chunk
        chars += chunk.reduce(0) { $0 + $1.count }
        onAppend?(chunk)
    }
    var noText: Bool { done && chars < 20 }
}
