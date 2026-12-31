import XCTest

@MainActor final class ParityUITests: XCTestCase {
    private var app: XCUIApplication!

    override func setUp() async throws {
        continueAfterFailure = false
    }

    private func launch(extraArguments: [String] = []) {
        app = XCUIApplication()
        app.launchArguments = ["--ui-fixture", "--ui-returning-player"] + extraArguments
        app.launch()
    }

    private func reveal(_ element: XCUIElement) {
        for _ in 0..<8 where !element.isHittable {
            app.swipeUp()
        }
        XCTAssertTrue(element.isHittable)
    }

    func testFivePrimaryTabsMatchWebOrderAndDestinations() {
        launch()

        let expectedTabs = ["Play", "Journey", "Community", "Leaders", "You"]
        var previousMinX: CGFloat = -1
        for label in expectedTabs {
            let button = app.buttons["gameTab.\(label)"]
            XCTAssertTrue(button.waitForExistence(timeout: 8), "Missing tab \(label)")
            XCTAssertTrue(button.isHittable, "Tab \(label) must be hittable")
            XCTAssertGreaterThan(button.frame.minX, previousMinX, "Tabs must be ordered \(expectedTabs)")
            previousMinX = button.frame.minX
        }

        // Journey parity checks
        app.buttons["gameTab.Journey"].tap()
        XCTAssertTrue(app.buttons["openJournal"].waitForExistence(timeout: 5))
        XCTAssertTrue(app.buttons["openArchive"].waitForExistence(timeout: 5))
        let distribution = app.descendants(matching: .any)["journeyGuessDistribution"].firstMatch
        reveal(distribution)

        // Community parity checks
        app.buttons["gameTab.Community"].tap()
        XCTAssertTrue(app.staticTexts["Player puzzles."].waitForExistence(timeout: 5))
        XCTAssertTrue(app.buttons["openStudio"].exists)
        let solveBoard = app.buttons["communityPuzzle.fixture-sunflower"]
        XCTAssertTrue(solveBoard.waitForExistence(timeout: 5))
        solveBoard.tap()
        XCTAssertTrue(app.staticTexts["Golden Bloom"].waitForExistence(timeout: 5))
        XCTAssertTrue(app.staticTexts["Sign in to check answers"].exists)
        XCTAssertFalse(app.textFields["communityAnswerField"].exists)
        app.navigationBars.buttons.firstMatch.tap()

        // Leaders parity checks
        app.buttons["gameTab.Leaders"].tap()
        XCTAssertTrue(app.staticTexts["Leaderboard."].waitForExistence(timeout: 5))
        XCTAssertTrue(app.descendants(matching: .any)["leadersPodium"].firstMatch.waitForExistence(timeout: 5))
        XCTAssertTrue(app.descendants(matching: .any)["leadersOwnPlace"].firstMatch.exists)
        app.buttons["leadersBoard.streak"].tap()
        XCTAssertTrue(app.staticTexts["The longest streaks still running"].waitForExistence(timeout: 5))

        // You parity checks
        app.buttons["gameTab.You"].tap()
        XCTAssertTrue(app.buttons["Puzzle archive"].waitForExistence(timeout: 5))
        XCTAssertTrue(app.buttons["Rebuzzle Studio"].exists)
    }

    private func openMemberBoard(_ extra: [String] = []) {
        launch(extraArguments: ["--ui-member"] + extra)
        let tab = app.buttons["gameTab.Community"]
        XCTAssertTrue(tab.waitForExistence(timeout: 8))
        tab.tap()
        let board = app.buttons["communityPuzzle.fixture-sunflower"]
        XCTAssertTrue(board.waitForExistence(timeout: 5))
        board.tap()
    }

    private func reopenBoard() {
        app.navigationBars.buttons.firstMatch.tap()
        let board = app.buttons["communityPuzzle.fixture-sunflower"]
        XCTAssertTrue(board.waitForExistence(timeout: 5))
        board.tap()
        XCTAssertTrue(app.staticTexts["Golden Bloom"].waitForExistence(timeout: 5))
    }

    private func checkCommunityGuess(_ answer: String, reading hint: String? = nil) {
        let field = app.textFields["communityAnswerField"]
        let check = app.buttons["checkCommunityAnswer"]
        XCTAssertTrue(field.waitForExistence(timeout: 5))
        field.tap()
        let typing = XCTNSPredicateExpectation(predicate: NSPredicate(format: "hasKeyboardFocus == true"), object: field)
        XCTAssertEqual(XCTWaiter.wait(for: [typing], timeout: 10), .completed)
        field.typeText(answer)
        // After reopening a board, the first accessibility snapshot can still
        // contain the placeholder. Observe the single edit before submitting it.
        let typed = XCTNSPredicateExpectation(predicate: NSPredicate(format: "value ==[c] %@", answer), object: field)
        XCTAssertEqual(XCTWaiter.wait(for: [typed], timeout: 5), .completed, "The field must contain the complete guess.")
        let keyboard = app.keyboards.firstMatch
        XCTAssertTrue(keyboard.waitForExistence(timeout: 5))
        let panel = app.descendants(matching: .any)["inputView"].firstMatch
        let keyboardTop = (panel.exists ? panel : keyboard).frame.minY
        XCTAssertTrue(check.isHittable)
        XCTAssertLessThanOrEqual(max(field.frame.maxY, check.frame.maxY), keyboardTop)
        if let hint {
            let line = app.staticTexts[hint]
            XCTAssertTrue(line.exists)
            XCTAssertLessThanOrEqual(line.frame.maxY + 12, field.frame.minY, "The hint stays above the answer bar while typing.")
        }
        check.tap()
    }

    private func assertCommunityWin() {
        let answer = app.staticTexts["communitySolvedAnswer"]
        XCTAssertTrue(answer.waitForExistence(timeout: 6))
        XCTAssertEqual(answer.label, "lighthouse")
        XCTAssertTrue(app.staticTexts["SOLVED"].exists)
        XCTAssertTrue(app.staticTexts["Light + house makes lighthouse: a beacon that helps ships find their way."].exists)
        XCTAssertFalse(app.staticTexts["Out of guesses."].exists)
        XCTAssertFalse(app.textFields["communityAnswerField"].exists)
    }

    func testCommunityRestoresGuessesHintsAndCompletedBoard() {
        openMemberBoard()
        let hint = app.buttons["revealCommunityHint"]
        XCTAssertTrue(hint.waitForExistence(timeout: 5))
        reveal(hint)
        hint.tap()
        checkCommunityGuess("sun", reading: "Think of a coastal beacon.")
        XCTAssertTrue(app.staticTexts["Guess 1"].waitForExistence(timeout: 6))
        reopenBoard()
        XCTAssertTrue(app.staticTexts["Guess 1"].waitForExistence(timeout: 5))
        XCTAssertTrue(app.staticTexts["Think of a coastal beacon."].exists)
        XCTAssertFalse(hint.exists)
        checkCommunityGuess("lighthouse", reading: "Think of a coastal beacon.")
        assertCommunityWin()
        reopenBoard()
        assertCommunityWin()
        XCTAssertTrue(app.staticTexts["Guess 1"].exists)
    }

    func testCommunityRestoresExhaustedBoardWithoutOfferingAnotherGuess() {
        openMemberBoard()
        checkCommunityGuess("sun")
        XCTAssertTrue(app.staticTexts["Guess 1"].waitForExistence(timeout: 6))
        checkCommunityGuess("flower")
        XCTAssertTrue(app.staticTexts["Guess 2"].waitForExistence(timeout: 6))
        checkCommunityGuess("tree")
        XCTAssertTrue(app.staticTexts["communitySolvedAnswer"].waitForExistence(timeout: 6))
        reopenBoard()
        XCTAssertTrue(app.staticTexts["ROUND COMPLETE"].waitForExistence(timeout: 5))
        XCTAssertEqual(app.staticTexts["communitySolvedAnswer"].label, "lighthouse")
        XCTAssertTrue(app.staticTexts["Guess 3"].exists)
        XCTAssertFalse(app.textFields["communityAnswerField"].exists)
    }

    func testCommunityReconcilesBoardSolvedElsewhere() {
        openMemberBoard(["--ui-community-conflict"])
        checkCommunityGuess("sun")
        assertCommunityWin()
    }

    func testCommunityWaitsForSuccessfulRestoreBeforeTakingGuesses() {
        openMemberBoard(["--ui-community-restore-retry"])
        let retry = app.buttons["Try again"]
        XCTAssertTrue(retry.waitForExistence(timeout: 6))
        XCTAssertFalse(app.textFields["communityAnswerField"].exists)
        retry.tap()
        XCTAssertTrue(app.textFields["communityAnswerField"].waitForExistence(timeout: 5))
    }

    func testCommunityKeepsTypingWhileCheckingAGuess() {
        openMemberBoard(["--ui-delay-community-guess"])
        let field = app.textFields["communityAnswerField"]
        let check = app.buttons["checkCommunityAnswer"]
        XCTAssertTrue(field.waitForExistence(timeout: 5))
        field.tap()
        field.typeText("sun")
        check.tap()
        XCTAssertFalse(check.isEnabled)
        field.typeText("flower")
        XCTAssertFalse(check.isEnabled, "The draft must change before the reply arrives")
        XCTAssertTrue(app.staticTexts["Guess 1"].waitForExistence(timeout: 10))
        XCTAssertEqual((field.value as? String)?.lowercased(), "sunflower")
        XCTAssertTrue(check.isEnabled)
        XCTAssertTrue(app.keyboards.firstMatch.exists)
        XCTAssertLessThanOrEqual(field.frame.maxY, app.keyboards.firstMatch.frame.minY)
        check.tap()
        XCTAssertTrue(app.staticTexts["Guess 2"].waitForExistence(timeout: 10))
        XCTAssertNotEqual((field.value as? String)?.lowercased(), "sunflower")
    }

    func testMemberCanSaveDraftInNativeStudio() {
        launch(extraArguments: ["--ui-member"])

        app.buttons["gameTab.Community"].tap()
        let openStudio = app.buttons["openStudio"]
        XCTAssertTrue(openStudio.waitForExistence(timeout: 5))
        openStudio.tap()

        XCTAssertTrue(app.staticTexts["Craft a puzzle."].waitForExistence(timeout: 5))
        app.buttons["studioStep.2"].tap()

        let answerField = app.textFields["studioAnswer"]
        XCTAssertTrue(answerField.waitForExistence(timeout: 5))
        answerField.tap()
        answerField.typeText("Sunflower")

        let explanation = app.textFields["studioExplanation"]
        reveal(explanation)
        explanation.tap()
        let explanationText = "Join the sun to the flower to make one word."
        explanation.typeText(explanationText)
        let done = app.buttons["dismissStudioExplanation"]
        XCTAssertTrue(done.waitForExistence(timeout: 5))
        let keyboard = app.keyboards.firstMatch
        XCTAssertTrue(keyboard.waitForExistence(timeout: 5))
        XCTAssertLessThanOrEqual(explanation.frame.maxY, done.frame.minY)
        XCTAssertLessThanOrEqual(done.frame.maxY, keyboard.frame.minY)
        done.tap()
        XCTAssertTrue(keyboard.waitForNonExistence(timeout: 5))
        XCTAssertEqual(explanation.value as? String, explanationText)

        for _ in 0..<5 where !app.buttons["studioStep.3"].isHittable { app.swipeDown() }
        app.buttons["studioStep.3"].tap()
        let saveDraft = app.buttons["studioSaveDraft"]
        XCTAssertTrue(saveDraft.waitForExistence(timeout: 5))
        saveDraft.tap()
        XCTAssertTrue(app.staticTexts["Draft saved to your account."].waitForExistence(timeout: 5))
    }
}
