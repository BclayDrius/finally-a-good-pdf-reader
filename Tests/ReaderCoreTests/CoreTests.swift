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
    func testReflowKeepsHeadingsApartFromBody() {
        let raw = "C H A P T E R 1\nLight and colour\nThe simplest change is the theme. A dark theme swaps bright paper for a soft charcoal\nand the black ink for off-white, which is much easier on the eyes in a dark room at night."
        let out = Reflow.reflow(raw)
        let lines = out.components(separatedBy: "\n")
        XCTAssertEqual(lines.first, "C H A P T E R 1")
        XCTAssertEqual(lines.dropFirst().first, "Light and colour")
        XCTAssertTrue(lines.last?.hasPrefix("The simplest change") == true)
    }
    func testEntryProgress() {
        var e = Entry(path: "/a.pdf", bookmark: nil, title: "A", pageCount: 101)
        e.page = 50
        near(e.progress, 0.5)
    }
}

final class FormatTests: XCTestCase {
    func testV2RoundTripKeepsPinsAndNamedMarks() throws {
        var e = Entry(path: "/a/b.pdf", bookmark: nil, title: "B", pageCount: 10)
        e.page = 4; e.pinned = true
        e.marks = [Mark(page: 2, title: "Intro", note: "check", color: .orange), Mark(page: 2, title: "Second on same page")]
        let data = try XCTUnwrap(LibraryFormat.encode([e]))
        let back = LibraryFormat.decode(data)
        XCTAssertEqual(back.count, 1)
        XCTAssertTrue(back[0].pinned)
        XCTAssertEqual(back[0].marks.count, 2)
        XCTAssertEqual(back[0].marks[0].color, .orange)
        XCTAssertEqual(back[0].marks[0].note, "check")
    }
    func testDecodesHandWrittenJSONFromAnotherPlatform() {
        let json = """
        {"version":2,"entries":[{"path":"C:\\\\Docs\\\\a.pdf","title":"A","pageCount":5,"page":3,"opened":"2026-12-02T01:50:00Z",
         "pinned":true,"marks":[{"id":"11111111-1111-1111-1111-111111111111","page":1,"title":"T","note":"","color":"blue","date":"2026-12-02T01:50:00Z"}]}]}
        """
        let r = LibraryFormat.decode(Data(json.utf8))
        XCTAssertEqual(r.count, 1)
        XCTAssertEqual(r.first?.page, 3)
        XCTAssertEqual(r.first?.marks.first?.color, .blue)
    }
}
