import XCTest

final class KeyboardTests: XCTestCase {
    let app = XCUIApplication()
    struct Observation: Decodable {
        let query, mark, version: String
        let inputs, starts, ends: Int
        let focus: Bool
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
        if !delete.waitForExistence(timeout: 3) {
            // A new Simulator can put the first-run QuickPath tip over the keys.
            let next = app.buttons.matching(NSPredicate(format: "label IN %@", ["Continue", "계속"])).firstMatch
            if next.waitForExistence(timeout: 3) {
                next.tap()
            } else if keyboard.keys.count == 0 {
                try save("ios-tip")
                keyboard.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.88)).tap()
            }
        }
        XCTAssertTrue(delete.waitForExistence(timeout: 12), "No delete key after the keyboard opened")
        try save("ios-keyboard")
        print("Keyboard layout", keyboard.debugDescription.prefix(5000))
        for _ in 0..<2 { delete.tap() }
        seen = try waitFor([""], after: seen.inputs)

        func enter(_ key: String, _ expected: String, _ mark: String) throws {
            let button = keys[key]
            XCTAssertTrue(button.exists, "Missing software key " + key)
            button.tap()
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
        delete.tap()
        seen = try waitFor(["한그", "한"], after: seen.inputs)
        if seen.query == "한" {
            try enter("ㄱ", "한ㄱ", "한글")
            try enter("ㅡ", "한그", "한글")
        }
        try enter("ㄹ", "한글", "한글")
        let space = keys["space"]
        XCTAssertTrue(space.exists)
        space.tap()
        seen = try waitFor(["한글 "], mark: "한글", after: seen.inputs)
        XCTAssertEqual(seen.starts, seen.ends)
        try save("ios-committed")
        print("Korean iOS keyboard passed on", seen.version)
    }
}
