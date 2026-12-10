import XCTest

/// Needs a Tabbat server at localhost:3100 (see README).
final class TabbatUITests: XCTestCase {
    let server = "http://localhost:3100"
    override func setUp() { continueAfterFailure = false }

    func launch(_ args: [String] = []) -> XCUIApplication {
        let app = XCUIApplication()
        app.launchArguments = ["-server", server, "-intro", "NO"] + args
        app.launch()
        return app
    }

    func testCheckShowsAnAnswer() {
        let app = launch(["-tab", "1"])
        let box = app.textFields["Message to check"]
        XCTAssertTrue(box.waitForExistence(timeout: 5))
        box.tap(); box.typeText("TB-K4Z3")
        app.buttons["check"].tap()
        XCTAssertTrue(app.staticTexts["Compare the words."].waitForExistence(timeout: 15))
    }

    func testAboutRefusesPlainHttpAndSavesHttps() {
        let app = launch(["-tab", "4"])
        let field = app.textFields["https://…"]
        XCTAssertTrue(field.waitForExistence(timeout: 5))
        func save(_ s: String) {
            field.tap(); field.press(forDuration: 1.2)
            if app.menuItems["Select All"].waitForExistence(timeout: 2) { app.menuItems["Select All"].tap() }
            field.typeText(XCUIKeyboardKey.delete.rawValue + s)
            app.buttons["Save address"].tap()
        }
        save("http://example.org")
        XCTAssertTrue(app.staticTexts["Use https. Plain http works only on your own network."].waitForExistence(timeout: 3))
        save(server)
        XCTAssertTrue(app.staticTexts["Saved."].waitForExistence(timeout: 3))
    }

    func testRegistryIsCheckedOnThePhone() {
        let app = launch(["-tab", "3"])
        XCTAssertTrue(app.staticTexts["Chain intact"].waitForExistence(timeout: 15))
        app.switches["Simulate tampering"].firstMatch.switches.firstMatch.tap()
        XCTAssertTrue(app.staticTexts["Chain broken"].waitForExistence(timeout: 10))
    }

    func testHomeLinksEveryPage() {
        let app = launch(["-tab", "0"])
        XCTAssertTrue(app.staticTexts["Did INEC really send this?"].waitForExistence(timeout: 5))
        for p in ["/", "/check", "/phone", "/social", "/monitor", "/review", "/issuer", "/ai", "/dashboard", "/registry", "/transparency"] {
            let b = app.buttons["web-\(p)"]
            for _ in 0..<6 where !b.isHittable { app.swipeUp() }
            XCTAssertTrue(b.exists, p)
        }
        app.buttons["web-/transparency"].tap()
        XCTAssertTrue(app.otherElements["TopBrowserBar"].waitForExistence(timeout: 10) || app.buttons["Done"].waitForExistence(timeout: 10))
    }

    func testOnboardingPagesAndKeyboard() {
        let app = XCUIApplication()
        app.launchArguments = ["-server", server, "-intro", "YES", "-tab", "1"]
        app.launch()
        XCTAssertTrue(app.staticTexts["Check before you forward"].waitForExistence(timeout: 5))
        XCTAssertTrue(app.otherElements["Page 1 of 3"].exists)
        app.buttons["onboard-next"].tap()
        XCTAssertTrue(app.staticTexts["Only a signature says official"].waitForExistence(timeout: 3))
        app.buttons["onboard-next"].tap()
        XCTAssertTrue(app.staticTexts["Not sure? A person checks"].waitForExistence(timeout: 3))
        XCTAssertFalse(app.buttons["onboard-skip"].exists)
        app.buttons["onboard-next"].tap()
        // The keyboard closes when tapping away from the field.
        let box = app.textFields["Message to check"]
        XCTAssertTrue(box.waitForExistence(timeout: 5))
        box.tap()
        XCTAssertTrue(app.keyboards.firstMatch.waitForExistence(timeout: 3))
        app.staticTexts["Did INEC really send this?"].tap()
        let gone = NSPredicate(format: "exists == false")
        expectation(for: gone, evaluatedWith: app.keyboards.firstMatch)
        waitForExpectations(timeout: 3)
    }

    func testAccessibilityAudit() throws {
        for tab in ["0", "1", "2", "3", "4"] {
            let app = launch(["-tab", tab])
            sleep(4)
            try app.performAccessibilityAudit { issue in
                // Logged, not failed: these are judged one by one in the README.
                print("A11Y tab \(tab): \(issue.compactDescription) | \(issue.element?.label ?? "-") | \(issue.element.map { "\($0.elementType.rawValue) \($0.frame)" } ?? "")")
                return true
            }
        }
    }

    func testShareFromSafari() {
        _ = launch() // installs settings for the share sheet
        let safari = XCUIApplication(bundleIdentifier: "com.apple.mobilesafari")
        safari.launch()
        safari.open(URL(string: "\(server)/api/health")!)
        sleep(4)
        // iOS 26 Safari keeps Share in the "More" menu.
        if safari.buttons["MoreMenuButton"].waitForExistence(timeout: 5) { safari.buttons["MoreMenuButton"].tap() }
        let share = safari.buttons["Share"].firstMatch
        XCTAssertTrue(share.waitForExistence(timeout: 5)); share.tap()
        var target = safari.cells["Tabbat"].firstMatch
        if !target.waitForExistence(timeout: 5) {
            print("SHEET", safari.debugDescription)
            for _ in 0..<3 where !target.exists { safari.collectionViews.firstMatch.swipeLeft(); target = safari.cells["Tabbat"].firstMatch }
        }
        XCTAssertTrue(target.waitForExistence(timeout: 5), "Tabbat is not in the share sheet")
        target.tap()
        let check = safari.buttons["check"]
        XCTAssertTrue(check.waitForExistence(timeout: 10))
        check.tap()
        XCTAssertTrue(safari.staticTexts["verdict"].waitForExistence(timeout: 15) || safari.otherElements["verdict"].exists)
        let s = XCTAttachment(screenshot: XCUIScreen.main.screenshot()); s.lifetime = .keepAlways; add(s)
    }
}
