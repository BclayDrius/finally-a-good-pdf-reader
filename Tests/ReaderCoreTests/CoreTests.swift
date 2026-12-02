import XCTest
@testable import ReaderCore

final class CoreTests: XCTestCase {
    func near(_ a: Double, _ b: Double, _ e: Double = 0.01) { XCTAssertEqual(a, b, accuracy: e) }

    func testIdentityLookIsNeutral() {
        XCTAssertEqual(lookMatrix(theme: .original, warmth: 0, dim: 0, contrast: 1), .identity)
    }
    func testDarkMakesPaperCharcoalAndInkLight() {
        let t = Theme.dark
        near(t.base.apply((1, 1, 1)).0, 0.10)          // white page -> soft charcoal
        XCTAssertGreaterThan(t.base.apply((0, 0, 0)).0, 0.9)  // black text -> near white
    }
    func testBlackThemeIsTrueBlack() {
        let p = Theme.black.base.apply((1, 1, 1))
        near(p.0, 0); near(p.1, 0); near(p.2, 0)
    }
    func testNightShiftOnlyReducesBlueAndGreen() {
        let m = lookMatrix(theme: .original, warmth: 1, dim: 0, contrast: 1)
        let w = m.apply((1, 1, 1))
        near(w.0, 1); XCTAssertLessThan(w.1, 1); XCTAssertLessThan(w.2, w.1)
    }
    func testThenAppliesLeftToRight() {
        let m = ColorMat.invert.then(.scale(0.5))
        near(m.apply((1, 1, 1)).0, 0)
        near(m.apply((0, 0, 0)).0, 0.5)
    }
    func testReflowJoinsWrappedLinesAndDehyphenates() {
        let raw = "This is a long line of text that wraps around the\nedge of the page and keeps going with a hyphen-\nated word inside it.\n\nNext paragraph."
        let out = Reflow.reflow(raw)
        XCTAssertTrue(out.contains("hyphenated"))
        XCTAssertFalse(out.contains("around the\nedge"))
        XCTAssertTrue(out.contains("\nNext paragraph."))
    }
    func testEntryProgress() {
        var e = Entry(path: "/a.pdf", bookmark: nil, title: "A", pageCount: 101)
        e.page = 50
        near(e.progress, 0.5)
    }
}
