import XCTest

final class KeyboardTests: XCTestCase {
    let app = XCUIApplication()
    struct Observation: Decodable {
        let query, mark, version: String
        let inputs, starts, ends: Int
        let focus, onScreen: Bool
        let resultDepth: Double
    }

    // Read through accessibility so the test never writes the DOM or synthesizes composition events.
    // On a busy runner, the accessibility label can lag behind WebKit's painted text.
    // Wait for the expected value and event count without repeating the keystroke.
    func waitFor(_ values: [String], mark: String? = nil, focused: Bool? = nil, after: Int = -1,
                 timeout: TimeInterval = 30) throws -> Observation {
        let report = app.staticTexts["observation"]
        let end = Date().addingTimeInterval(timeout)
        var last = ""
        while Date() < end {
            if report.exists {
                last = report.label
                if let seen = try? JSONDecoder().decode(Observation.self, from: Data(last.utf8)),
                   values.contains(seen.query), seen.inputs > after, focused == nil || seen.focus == focused,
                   mark == nil || seen.mark == mark {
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
            if self.testRun?.failureCount != 0 {
                try self.save("ios-final")
                print(self.app.keyboards.debugDescription.prefix(5000))
            }
        }
        app.launchEnvironment["DEMO_URL"] = "__DEMO_URL__"
        app.launchArguments = ["-AppleLanguages", "(ko)", "-AppleLocale", "ko_KR"]
        app.launch()
        var seen = try waitFor(["ㅎㄱ"], mark: "한글")
        XCTAssertEqual(seen.version, "__EXPECTED_VERSION__")
        let field = app.webViews.searchFields.firstMatch
        let control = field.waitForExistence(timeout: 4) ? field : app.webViews.textFields.firstMatch
        let keyboard = app.keyboards.firstMatch
        // Wait for the first web view paint on a cold Simulator. A tap during startup can
        // miss the field. Never retry after the keyboard opens or after entering text.
        XCTAssertTrue(control.waitForExistence(timeout: 10))
        for _ in 0..<3 {
            control.coordinate(withNormalizedOffset: CGVector(dx: 0.6, dy: 0.5)).tap()
            if keyboard.waitForExistence(timeout: 12) { break }
            if try waitFor(["ㅎㄱ"]).focus {
                XCTAssertTrue(keyboard.waitForExistence(timeout: 30))
                break
            }
        }
        XCTAssertTrue(keyboard.exists)
        seen = try waitFor(["ㅎㄱ"], mark: "한글", focused: true)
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
        // WebKit can expose the new value before the simulator has painted the new frame.
        Thread.sleep(forTimeInterval: 2)
        seen = try waitFor(["한글 교실"], mark: "한글 교실")
        try save("ios-phrase")
        // visualViewport overstated the visible area on iOS 26 and understated it on iOS 18.
        // Use the native field as the anchor. Reserve 80 points above the first row of keys
        // for the accessory bar and its gap on these iPhones. Keep the web reading in the log.
        let webFrame = app.webViews.firstMatch.frame
        let fieldFrame = control.frame
        let safeBottom = min(Double(webFrame.maxY), Double(keyboard.frame.minY) - 80)
        let resultBottom = Double(fieldFrame.minY) + seen.resultDepth
        print("Keyboard geometry", fieldFrame.minY, resultBottom, safeBottom, "web reading", seen.onScreen)
        XCTAssertTrue(seen.focus && control.isHittable)
        XCTAssertTrue(webFrame.contains(fieldFrame))
        XCTAssertGreaterThan(seen.resultDepth, Double(fieldFrame.height))
        XCTAssertLessThanOrEqual(resultBottom, safeBottom, "First result under the keyboard toolbar")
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
