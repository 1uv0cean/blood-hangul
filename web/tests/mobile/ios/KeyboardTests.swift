import XCTest

final class KeyboardTests: XCTestCase {
    let app = XCUIApplication()
    struct Observation: Decodable {
        let query, mark, version: String
        let inputs, starts, ends: Int
        let focus, onScreen: Bool
    }

    // Read through accessibility so the test never writes the DOM or synthesizes composition events.
    func waitFor(_ values: [String], mark: String? = nil, after: Int = -1,
                 timeout: TimeInterval = 5) throws -> Observation {
        let report = app.staticTexts["observation"]
        let end = Date().addingTimeInterval(timeout)
        var last = ""
        while Date() < end {
            if report.exists {
                last = report.label
                if let seen = try? JSONDecoder().decode(Observation.self, from: Data(last.utf8)),
                   values.contains(seen.query), seen.inputs > after, mark == nil || seen.mark == mark {
                    print("Observed", last)
                    return seen
                }
            }
            Thread.sleep(forTimeInterval: 0.12)
        }
        XCTFail("Expected \(values), mark \(mark ?? "any") after event \(after). Last: \(last)")
        throw NSError(domain: "Keyboard", code: 1)
    }

    func save(_ name: String) throws {
        let path = FileManager.default.temporaryDirectory.appendingPathComponent(name + ".png")
        try XCUIScreen.main.screenshot().pngRepresentation.write(to: path)
    }

    func testKoreanTwoSet() throws {
        continueAfterFailure = false
        addTeardownBlock {
            if self.testRun?.hasSucceeded != true {
                try self.save("ios-final")
                print(self.app.keyboards.debugDescription.prefix(5000))
            }
        }
        app.launchEnvironment["DEMO_URL"] = "__DEMO_URL__"
        app.launchArguments = ["-AppleLanguages", "(ko)", "-AppleLocale", "ko_KR"]
        app.launch()
        var seen = try waitFor(["ㅎㄱ"], mark: "한글", timeout: 30)
        XCTAssertEqual(seen.version, "__EXPECTED_VERSION__")
        let field = app.webViews.searchFields.firstMatch
        let control = field.waitForExistence(timeout: 4) ? field : app.webViews.textFields.firstMatch
        XCTAssertTrue(control.exists, String(app.debugDescription.prefix(3000)))
        control.coordinate(withNormalizedOffset: CGVector(dx: 0.6, dy: 0.5)).tap()
        let keyboard = app.keyboards.firstMatch
        XCTAssertTrue(keyboard.waitForExistence(timeout: 8))
        let keys = keyboard.keys
        let delete = keys["delete"]
        // The first-run QuickPath tip can cover the keyboard while all the
        // underlying keys still exist in the accessibility tree.
        let next = app.buttons.matching(NSPredicate(format: "label IN %@", ["Continue", "계속"])).firstMatch
        let hasTip = next.waitForExistence(timeout: 4)
        if hasTip && next.isHittable {
            next.tap()
        } else {
            // Portrait iPhone. The introductory button sits below the last key row.
            // If no tip is present, this is the blank space below the space bar.
            app.coordinate(withNormalizedOffset: CGVector(dx: 0.50, dy: 0.947)).tap()
        }
        XCTAssertTrue(delete.waitForExistence(timeout: 12))
        XCTAssertTrue(keys["ㅎ"].waitForExistence(timeout: 8), "Korean two-set keyboard is unavailable")
        try save("ios-keyboard")
        func tapKey(_ key: XCUIElement, count: Int = 1) {
            let frame = key.frame
            XCTAssertFalse(frame.isEmpty)
            let center = app.coordinate(withNormalizedOffset: .zero)
                .withOffset(CGVector(dx: frame.midX, dy: frame.midY))
            for _ in 0..<count { center.tap() }
        }
        for _ in 0..<2 { tapKey(delete) }
        seen = try waitFor([""], after: seen.inputs)

        func enter(_ key: String, _ expected: String, _ mark: String) throws {
            let button = keys[key]
            XCTAssertTrue(button.exists, "Missing software key " + key)
            tapKey(button)
            seen = try waitFor([expected], mark: mark, after: seen.inputs)
            XCTAssertTrue(seen.focus)
        }
        try enter("ㅎ", "ㅎ", "한")
        try enter("ㅏ", "하", "한")
        try enter("ㄴ", "한", "한")
        try enter("ㄱ", "한ㄱ", "한글")
        try enter("ㅡ", "한그", "한글")
        try enter("ㄹ", "한글", "한글")
        try save("ios-typed")
        tapKey(delete)
        seen = try waitFor(["한그", "한"], after: seen.inputs)
        if seen.query == "한" {
            try enter("ㄱ", "한ㄱ", "한글")
            try enter("ㅡ", "한그", "한글")
        }
        try enter("ㄹ", "한글", "한글")
        let space = keys["space"]
        XCTAssertTrue(space.exists)
        tapKey(space)
        seen = try waitFor(["한글 "], mark: "한글", after: seen.inputs)
        try save("ios-committed")
        try enter("ㄱ", "한글 ㄱ", "한글 교")
        try enter("ㅛ", "한글 교", "한글 교")
        try enter("ㅅ", "한글 굣", "한글 교실")
        try enter("ㅣ", "한글 교시", "한글 교실")
        try enter("ㄹ", "한글 교실", "한글 교실")
        try save("ios-phrase")
        XCTAssertTrue(seen.onScreen, "Keyboard obscured the query or first result")
        tapKey(space)
        seen = try waitFor(["한글 교실 "], mark: "한글 교실", after: seen.inputs)
        XCTAssertEqual(seen.starts, seen.ends)
        print("Korean iOS keyboard passed on", seen.version)

        // Fill the field with key taps and compose a syllable at the limit.
        let remaining = 120 - seen.query.count
        let prefix = seen.query + String(repeating: "ㅎ", count: remaining - 1)
        tapKey(keys["ㅎ"], count: remaining)
        seen = try waitFor([prefix + "ㅎ"], after: seen.inputs)
        tapKey(keys["ㅏ"])
        seen = try waitFor([prefix + "하"], after: seen.inputs)
        tapKey(keys["ㄴ"])
        seen = try waitFor([prefix + "한"], after: seen.inputs)
        tapKey(keys["ㄱ"])
        seen = try waitFor([prefix + "한ㄱ", prefix + "한"], after: seen.inputs)
        tapKey(space)
        seen = try waitFor([prefix + "한"], after: seen.inputs)
        XCTAssertEqual(seen.starts, seen.ends)
        try save("ios-limit")
        print("PASS: composed 한 at position 120 and preserved it after committing overflow")
    }
}
