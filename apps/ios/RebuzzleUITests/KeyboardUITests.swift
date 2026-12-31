import XCTest

/// Nothing the player types into may end up behind the keyboard, at normal and at the largest text.
@MainActor final class KeyboardUITests: XCTestCase {
    private var app: XCUIApplication!

    override func tearDown() async throws { app?.terminate() }

    func testTheAnswerBarRidesOnTheKeyboardAndThePuzzleStaysPut() {
        launch()
        let puzzle = app.buttons["studyPuzzle"]
        let resting = puzzle.frame
        let marks = app.descendants(matching: .any)["dailyGuessProgress"].firstMatch
        XCTAssertTrue(marks.waitForExistence(timeout: 5))
        let restingMarks = marks.frame
        XCTAssertLessThanOrEqual(answer.frame.maxY + 8, tabs.frame.minY, "The answer box rests above the tabs")

        answer.tap()
        assertClear(answer, "The answer box")
        XCTAssertLessThan(keyboardTop - answer.frame.maxY, 24, "The bar sits right on the keyboard")
        XCTAssertTrue(check.isHittable)
        XCTAssertLessThanOrEqual(check.frame.maxY, keyboardTop)
        XCTAssertEqual(puzzle.frame, resting, "Opening the keyboard must not move the puzzle")
        XCTAssertEqual(marks.frame, restingMarks, "Typing should not move the clue or turn counter")
        // Leave room for the last line of the counter, the card edge and the dock's fade.
        XCTAssertLessThanOrEqual(marks.frame.maxY + 32, answer.frame.minY, "All turns must remain legible above the answer")
        // With a full-height phone keyboard the first hint should clear the fade, too.
        // Shorter viewports can scroll to it without shifting the board on focus.
        if app.frame.width < 600 && keyboardTop >= 560 {
            let hint = app.buttons["askEveForNudge"]
            XCTAssertTrue(hint.isHittable)
            XCTAssertLessThanOrEqual(hint.frame.maxY + 24, answer.frame.minY, "The hint key clears the answer bar and its fade")
        }
        capture("Keyboard — daily answer")

        answer.typeText("sun")
        app.buttons["dismissAnswerKeyboard"].tap()
        XCTAssertTrue(app.keyboards.firstMatch.waitForNonExistence(timeout: 5))
        XCTAssertEqual(puzzle.frame, resting)
        XCTAssertTrue(app.buttons["gameTab.Journey"].isHittable)
        XCTAssertEqual(answer.value as? String, "sun")
    }

    func testAnEmptyAnswerKeepsTheKeyboardAndSaysWhatIsMissing() {
        launch()
        answer.tap()
        answer.typeText("\n")
        let message = app.staticTexts["Write your answer first, then check it."].firstMatch
        XCTAssertTrue(message.waitForExistence(timeout: 5))
        assertClear(answer, "The answer box")
        XCTAssertLessThanOrEqual(message.frame.maxY, answer.frame.minY)
        XCTAssertGreaterThanOrEqual(message.frame.minY, header.frame.maxY)
        capture("Keyboard — nothing typed yet")
    }

    func testTheLatestReactionStaysInViewWhileTypingTheNextGuess() {
        launch()
        answer.tap()
        answer.typeText("sunshine\n")
        let reaction = app.staticTexts["A fresh angle might help."]
        XCTAssertTrue(reaction.waitForExistence(timeout: 5))
        XCTAssertTrue(app.keyboards.firstMatch.waitForNonExistence(timeout: 5))
        answer.tap()
        assertClear(answer, "The answer box")
        XCTAssertGreaterThanOrEqual(reaction.frame.minY, header.frame.maxY)
        XCTAssertLessThanOrEqual(reaction.frame.maxY, answer.frame.minY)
        capture("Keyboard — second guess")

        // Back at the puzzle, that is what stays.
        app.buttons["dismissAnswerKeyboard"].tap()
        XCTAssertTrue(app.keyboards.firstMatch.waitForNonExistence(timeout: 5))
        let puzzle = app.buttons["studyPuzzle"]
        // The bottom few points of Study can be hittable behind the sticky header.
        // Exercise an actual scroll and require the entire button to be visible.
        app.swipeDown()
        for _ in 0..<4 where puzzle.frame.minY < header.frame.maxY { app.swipeDown() }
        let looking = settledFrame(puzzle)
        XCTAssertGreaterThanOrEqual(looking.minY, header.frame.maxY)
        XCTAssertTrue(puzzle.isHittable)
        answer.tap()
        assertClear(answer, "The answer box")
        XCTAssertEqual(puzzle.frame, looking, "A page the player scrolled stays where it is")
    }

    func testTheAnswerBarStaysClearAtTheLargestText() {
        launch(largeText: true)
        answer.tap()
        assertClear(answer, "The answer box")
        XCTAssertTrue(check.isHittable)
        XCTAssertTrue(app.frame.contains(check.frame))
        capture("Keyboard — daily answer, largest text")
    }

    func testPracticeAnswerRidesOnTheKeyboard() {
        launch()
        app.buttons["gameTab.You"].tap()
        let plus = app.buttons["Rebuzzle Plus"]
        for _ in 0..<8 where !plus.isHittable { app.swipeUp() }
        plus.tap()
        let sample = app.buttons["openFreeArchiveSample"]
        XCTAssertTrue(sample.waitForExistence(timeout: 5))
        sample.tap()
        let archive = app.buttons["archiveFreeSample"]
        XCTAssertTrue(archive.waitForExistence(timeout: 5))
        archive.tap()

        let field = app.textFields["practiceAnswerField"]
        XCTAssertTrue(field.waitForExistence(timeout: 5))
        XCTAssertTrue(field.isHittable, "The answer box is there without scrolling")
        field.tap()
        if !app.keyboards.firstMatch.waitForExistence(timeout: 2) { field.tap() }
        assertClear(field, "The practice answer box")
        XCTAssertTrue(app.buttons["checkPracticeAnswer"].isHittable)
        capture("Keyboard — practice")
        field.typeText("not it\n")
        let feedback = app.staticTexts["practiceFeedback.1"]
        XCTAssertTrue(feedback.waitForExistence(timeout: 5))
        XCTAssertLessThanOrEqual(feedback.frame.maxY, field.frame.minY, "The reaction shows above the bar")
        XCTAssertGreaterThan(feedback.frame.minY, 0)
        field.tap()
        assertClear(field, "The second practice answer")
        XCTAssertLessThanOrEqual(feedback.frame.maxY, field.frame.minY)
        XCTAssertGreaterThanOrEqual(feedback.frame.minY, app.navigationBars.firstMatch.frame.maxY)
    }

    func testAccountFieldsStayAboveTheKeyboard() { checkAccountFields(largeText: false) }
    func testAccountFieldsStayAboveTheKeyboardAtTheLargestText() { checkAccountFields(largeText: true) }

    func testThoughtStaysAboveTheKeyboardWithItsDoneKey() {
        launch()
        let open = app.buttons["saveDailyThought"]
        for _ in 0..<5 where !open.isHittable { app.swipeUp() }
        open.tap()
        let editor = app.textViews["dailyThoughtEditor"]
        XCTAssertTrue(editor.waitForExistence(timeout: 5))
        editor.tap()
        editor.typeText("The sun is above the flower")
        let done = app.buttons["dismissDailyThoughtKeyboard"]
        XCTAssertTrue(done.waitForExistence(timeout: 5))
        XCTAssertLessThanOrEqual(done.frame.maxY, keyboardTop)
        XCTAssertLessThanOrEqual(editor.frame.maxY, done.frame.minY, "The whole text box stays above its Done key")
        capture("Keyboard — private thought")
        done.tap()
        XCTAssertTrue(app.keyboards.firstMatch.waitForNonExistence(timeout: 5))
        XCTAssertFalse(done.exists)
    }

    /// Of everything the system slides up: the keys with the strip above them, or its password offer.
    private var keyboardTop: CGFloat {
        let panel = app.descendants(matching: .any)["inputView"].firstMatch
        return (panel.exists ? panel : app.keyboards.firstMatch).frame.minY
    }
    private var answer: XCUIElement { app.textFields["answerField"] }
    private var check: XCUIElement { app.buttons["checkAnswer"] }
    private var tabs: XCUIElement { app.descendants(matching: .any)["gameNavigation"].firstMatch }
    private var header: XCUIElement { app.descendants(matching: .any)["gameHeader.Rebuzzle"].firstMatch }

    private func launch(largeText: Bool = false) {
        continueAfterFailure = false
        app = XCUIApplication()
        app.launchArguments = ["--ui-fixture", "--ui-returning-player", "-AppleLanguages", "(en)", "-AppleLocale", "en_US"]
        if largeText {
            app.launchArguments += ["-UIPreferredContentSizeCategoryName", "UICTContentSizeCategoryAccessibilityXXXL"]
        }
        app.launch()
        XCTAssertTrue(check.waitForExistence(timeout: 15))
        let enabled = XCTNSPredicateExpectation(predicate: NSPredicate(format: "isEnabled == true"), object: check)
        XCTAssertEqual(XCTWaiter.wait(for: [enabled], timeout: 15), .completed, "The daily session is ready")
    }

    private func checkAccountFields(largeText: Bool) {
        launch(largeText: largeText)
        app.buttons["gameTab.You"].tap()
        for (link, screen, names) in [
            ("Save this journey with an account", "Create account", ["upgradeUsername", "upgradeEmail", "upgradePassword"]),
            ("Sign in to an existing account", "Sign in", ["signInEmail", "signInPassword"]),
        ] {
            let button = app.buttons[link]
            for _ in 0..<8 where !button.isHittable { app.swipeUp() }
            button.tap()
            let bar = app.navigationBars[screen]
            XCTAssertTrue(bar.waitForExistence(timeout: 5))
            let fields = names.map { app.descendants(matching: .any)[$0].firstMatch }
            for _ in 0..<8 where !fields[0].isHittable { app.swipeUp() }
            fields[0].tap()
            for (index, field) in fields.enumerated() {
                assertClear(field, names[index], below: bar.frame.maxY)
                capture("Keyboard — \(names[index])\(largeText ? ", largest text" : "")")
                // The return key moves to the next field.
                if index + 1 < fields.count { field.typeText("\n") }
            }
            bar.buttons.firstMatch.tap()
            XCTAssertTrue(bar.waitForNonExistence(timeout: 5))
        }
    }

    private func assertClear(_ field: XCUIElement, _ name: String, below top: CGFloat = 0) {
        let typing = XCTNSPredicateExpectation(predicate: NSPredicate(format: "hasKeyboardFocus == true"), object: field)
        XCTAssertEqual(XCTWaiter.wait(for: [typing], timeout: 5), .completed, "\(name) has the keyboard")
        XCTAssertTrue(app.descendants(matching: .any)["inputView"].firstMatch.waitForExistence(timeout: 5)
                      || app.keyboards.firstMatch.exists, "\(name) opens the keyboard")
        let box = settledFrame(field)
        XCTAssertLessThanOrEqual(box.maxY + 8, keyboardTop, "\(name) must stay above the keyboard")
        XCTAssertGreaterThanOrEqual(box.minY, top, "\(name) must stay below the top bar")
    }

    private func settledFrame(_ element: XCUIElement) -> CGRect {
        var last = CGRect.null
        for _ in 0..<20 {
            let frame = element.frame
            if frame == last { break }
            last = frame
        }
        return last
    }

    private func capture(_ name: String) {
        let attachment = XCTAttachment(screenshot: app.screenshot())
        attachment.name = name
        attachment.lifetime = .keepAlways
        add(attachment)
    }
}
