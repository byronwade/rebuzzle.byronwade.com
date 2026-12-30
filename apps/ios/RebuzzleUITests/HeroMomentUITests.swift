import XCTest

@MainActor final class HeroMomentUITests: XCTestCase {
    private var app: XCUIApplication!

    override func setUp() async throws { continueAfterFailure = false }
    override func tearDown() async throws { app?.terminate() }

    func testANewRankOpensFromTheResultAndComesBackToIt() {
        finishPuzzle()
        let open = openButton()
        XCTAssertEqual(open.label, "See your new rank")
        XCTAssertFalse(app.staticTexts["heroName"].exists, "The moment never opens by itself.")
        open.tap()

        XCTAssertTrue(app.staticTexts["heroName"].waitForExistence(timeout: 5))
        for text in ["New rank", "Code cracker", "You reached level 18.", "50 of 300 XP",
                     "Next rank: Word alchemist, at level 27.", "Also new"] {
            XCTAssertTrue(app.staticTexts[text].exists, text)
        }
        XCTAssertTrue(row(containing: "Clean Sweep").exists)
        XCTAssertTrue(app.buttons["heroShare"].isHittable)
        capture("New rank")
        close()

        XCTAssertTrue(open.isHittable, "Continue lands back on the result.")
        XCTAssertEqual(open.label, "See it again")
        open.tap()
        XCTAssertTrue(app.staticTexts["Code cracker"].waitForExistence(timeout: 5))
    }

    func testEachRareMedalHasItsOwnMoment() {
        let moments = [
            ("gold", "See your gold medal", ["Gold medal", "Century Club", "You solved 100 daily puzzles.", "+100 XP"], "Next: Puzzle Enthusiast"),
            ("diamond", "See your diamond medal", ["Diamond medal", "A Year of Answers", "+250 XP"], "Next: Puzzle Master"),
            ("hidden", "See what you found", ["Hidden medal", "Countdown", "+50 XP"], nil),
            ("impossible", "See what you just did", ["Nearly impossible", "The Perfect Seven"], nil)
        ]
        for (kind, button, texts, next) in moments {
            finishPuzzle(["--ui-progress-hero", kind])
            let open = openButton()
            XCTAssertEqual(open.label, button)
            open.tap()
            XCTAssertTrue(app.staticTexts["heroName"].waitForExistence(timeout: 5))
            for text in texts { XCTAssertTrue(app.staticTexts[text].exists, text) }
            if let next { XCTAssertTrue(row(containing: next).exists, next) }
            // The result keeps its own "Next" row underneath.
            let goals = app.staticTexts.matching(NSPredicate(format: "label CONTAINS %@", "Next: ")).allElementsBoundByIndex
            XCTAssertEqual(goals.contains(where: \.isHittable), next != nil)
            if kind == "impossible" { XCTAssertFalse(app.staticTexts["+0 XP"].exists, "It adds none, so it says nothing.") }
            capture(texts[0])
            close()
            app.terminate()
        }
    }

    func testTheMomentWorksAtTheLargestTextSize() {
        finishPuzzle(["-UIPreferredContentSizeCategoryName", "UICTContentSizeCategoryAccessibilityXXXL"])
        let open = openButton()
        open.tap()
        let name = app.staticTexts["heroName"]
        XCTAssertTrue(name.waitForExistence(timeout: 5))
        XCTAssertGreaterThanOrEqual(name.frame.minX, 0)
        XCTAssertLessThanOrEqual(name.frame.maxX, app.frame.maxX)
        for button in ["heroShare", "heroContinue"] {
            XCTAssertTrue(app.buttons[button].isHittable, button)
            XCTAssertGreaterThanOrEqual(app.buttons[button].frame.height, 44)
        }
        capture("New rank, largest text")
        let last = row(containing: "Clean Sweep")
        for _ in 0..<6 where last.frame.maxY > app.buttons["heroShare"].frame.minY { app.swipeUp() }
        XCTAssertLessThanOrEqual(last.frame.maxY, app.buttons["heroShare"].frame.minY, "Everything scrolls clear of the buttons.")
        capture("New rank, largest text, scrolled")
        close()
        XCTAssertTrue(open.isHittable, "Continue lands back on the result.")
    }

    func testAnOlderServerGetsNoXPNumberAndNothingToOpen() {
        finishPuzzle(sample: nil)
        XCTAssertTrue(app.staticTexts["Today’s puzzle is in your Journey."].waitForExistence(timeout: 5))
        XCTAssertFalse(row(containing: "XP").exists, "Only the server says how much XP a puzzle earned.")
        XCTAssertFalse(app.buttons["openHeroMoment"].exists)
    }

    func testPracticeEarnsNothingAndLeavesTodayAlone() {
        finishPuzzle()
        scroll(to: app.staticTexts["earnedXP"])
        scroll(to: app.buttons["resultPractice"])
        app.buttons["resultPractice"].tap()
        let sample = app.buttons["archiveFreeSample"]
        XCTAssertTrue(sample.waitForExistence(timeout: 5))
        sample.tap()
        XCTAssertTrue(app.navigationBars["Practice"].waitForExistence(timeout: 5))
        let field = app.textFields["practiceAnswerField"]
        XCTAssertTrue(field.waitForExistence(timeout: 5))
        XCTAssertTrue(field.isHittable, "The pinned answer needs no scrolling.")
        field.tap()
        let typing = XCTNSPredicateExpectation(predicate: NSPredicate(format: "hasKeyboardFocus == true"), object: field)
        XCTAssertEqual(XCTWaiter.wait(for: [typing], timeout: 10), .completed, "One tap should focus the practice answer.")
        field.typeText("lighthouse")
        app.buttons["checkPracticeAnswer"].tap()

        XCTAssertTrue(app.staticTexts["practiceSolutionAnswer"].waitForExistence(timeout: 5))
        XCTAssertFalse(app.staticTexts["rewardLevel"].exists)
        XCTAssertFalse(row(containing: "XP").exists)
        XCTAssertFalse(app.buttons["openHeroMoment"].exists)
        capture("Practice, solved")

        app.navigationBars["Practice"].buttons.firstMatch.tap()
        XCTAssertTrue(app.navigationBars["Puzzle archive"].waitForExistence(timeout: 5))
        app.navigationBars["Puzzle archive"].buttons.firstMatch.tap()
        XCTAssertTrue(app.staticTexts["earnedXP"].waitForExistence(timeout: 5))
        XCTAssertEqual(app.staticTexts["earnedXP"].label, "+250 XP")
    }

    func testTheResultShowsWhatTheServerSaysWasEarned() {
        finishPuzzle()
        scroll(to: app.staticTexts["earnedXP"])
        XCTAssertEqual(app.staticTexts["rewardLevel"].label, "Level 18")
        XCTAssertEqual(app.staticTexts["earnedXP"].label, "+250 XP")
        XCTAssertTrue(app.staticTexts["Up from level 17"].exists)
        XCTAssertEqual(app.staticTexts["earnedLines"].label, "Solved, 100 XP. First guess, 25 XP. No hints, 25 XP. Clean Sweep, 100 XP")
        XCTAssertTrue(row(containing: "Next: Month Master").exists)
        capture("Result")
    }

    func testAFailedRewardCanBeTriedAgain() {
        finishPuzzle(["--ui-progress-fails-once"])
        let retry = app.buttons["retryRewards"]
        scroll(to: retry)
        XCTAssertTrue(app.staticTexts["Your XP is saved, but it didn’t load."].exists)
        XCTAssertFalse(app.staticTexts["earnedXP"].exists)
        capture("Result that did not load")
        retry.tap()
        XCTAssertTrue(app.staticTexts["earnedXP"].waitForExistence(timeout: 5))
        XCTAssertFalse(retry.exists)
    }

    func testAFailedRefreshKeepsTheSavedJourney() {
        finishPuzzle(["--ui-progress-fails-once"])
        XCTAssertTrue(app.buttons["retryRewards"].waitForExistence(timeout: 5))
        selectTab("Journey")
        let retry = app.buttons["retryJourneySync"]
        XCTAssertTrue(retry.waitForExistence(timeout: 5))
        XCTAssertTrue(app.staticTexts["This is your last saved Journey."].exists)
        XCTAssertEqual(app.staticTexts["journeyXP"].label, "0 XP earned", "The last good numbers stay on screen.")
        capture("Journey that did not refresh")
        retry.tap()
        XCTAssertTrue(app.staticTexts["rankName"].waitForExistence(timeout: 5))
        XCTAssertFalse(retry.exists)
    }

    func testEveryMedalShowsItsRuleInOneTap() {
        openJourney()
        XCTAssertEqual(app.staticTexts["rankName"].label, "Code cracker")
        capture("Journey")
        scroll(to: app.buttons["openMedals"])
        app.buttons["openMedals"].tap()
        XCTAssertTrue(app.staticTexts["medalCount"].waitForExistence(timeout: 5))
        XCTAssertEqual(app.staticTexts["medalCount"].label, "17 of 53 medals")
        XCTAssertTrue(app.staticTexts["Plus 2 hidden ones."].exists)

        let next = app.buttons["medal-half_century"]
        XCTAssertTrue(next.isSelected, "The next one explains itself without a tap.")
        XCTAssertEqual(next.label, "Half Century, silver medal, 27 of 50")
        XCTAssertGreaterThanOrEqual(next.frame.width, 44)
        XCTAssertGreaterThanOrEqual(next.frame.height, 44)
        XCTAssertTrue(app.staticTexts["Silver medal. Solve 50 daily puzzles."].exists)

        let below = app.staticTexts["Solved in a row"].frame
        app.buttons["medal-century_club"].tap()
        XCTAssertTrue(app.staticTexts["Gold medal. Solve 100 daily puzzles."].waitForExistence(timeout: 5))
        XCTAssertFalse(app.staticTexts["Silver medal. Solve 50 daily puzzles."].exists)
        XCTAssertTrue(app.buttons["medal-century_club"].isSelected)
        XCTAssertEqual(app.staticTexts["Solved in a row"].frame, below, "Picking a medal moves nothing.")
        capture("Medals")

        selectTab("Play")
        XCTAssertTrue(app.staticTexts["You found it."].waitForExistence(timeout: 5))
        selectTab("Journey")
        XCTAssertTrue(app.staticTexts["medalCount"].waitForExistence(timeout: 5), "The tab comes back where it was.")
        app.navigationBars.buttons.firstMatch.tap()
        XCTAssertTrue(app.staticTexts["rankName"].waitForExistence(timeout: 5))
        scroll(to: app.buttons["openRanks"])
        app.buttons["openRanks"].tap()
        let current = app.descendants(matching: .any)["currentRank"].firstMatch
        XCTAssertTrue(current.waitForExistence(timeout: 5))
        XCTAssertTrue(current.label.contains("Code cracker") && current.label.contains("You’re here"), current.label)
        capture("Ranks")
        selectTab("You")
        XCTAssertTrue(app.staticTexts["Code cracker · Level 18"].waitForExistence(timeout: 5))
    }

    func testTheWelcomeLeadsToTheMedalsAndIsSaidOnce() {
        finishPuzzle(sample: "firstLook")
        let medals = app.buttons["welcomeMedals"]
        scroll(to: medals)
        XCTAssertFalse(app.staticTexts["earnedXP"].exists, "The server has no XP for today, so none is shown.")
        medals.tap()
        XCTAssertTrue(app.staticTexts["medalCount"].waitForExistence(timeout: 5))
        app.navigationBars.buttons.firstMatch.tap()
        XCTAssertTrue(medals.waitForExistence(timeout: 5), "Back lands on the result, which keeps what it showed.")

        // Coming back to the app asks the server again.
        XCUIDevice.shared.press(.home)
        app.activate()
        XCTAssertTrue(medals.waitForNonExistence(timeout: 15), "Seen on the result, so the server drops it.")
        XCTAssertTrue(app.staticTexts["You found it."].exists)
    }

    func testTheWelcomeOnTheJourneyIsSaidOnceToo() {
        openJourney(sample: "firstLook")
        XCTAssertTrue(row(containing: "They’ve already earned you 32 medals.").isHittable)
        let top = app.staticTexts["rankName"].coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.5))
        top.press(forDuration: 0.1, thenDragTo: top.withOffset(CGVector(dx: 0, dy: 450)))
        XCTAssertTrue(row(containing: "Your past puzzles count.").waitForNonExistence(timeout: 10), "Seen here, so a refresh drops it.")
    }

    func testAClosestMedalOpensItsOwnGroup() {
        openJourney()
        let goal = app.buttons.matching(NSPredicate(format: "label CONTAINS %@", "Month Master")).firstMatch
        scroll(to: goal)
        goal.tap()
        let medal = app.buttons["medal-month_streak"]
        XCTAssertTrue(medal.waitForExistence(timeout: 5))
        XCTAssertTrue(medal.isHittable, "It opens at the medal, without a scroll.")
        XCTAssertTrue(medal.isSelected)
        capture("Medals from a goal")
    }

    func testANewPlayerSeesTheWholeSet() {
        openJourney(sample: "firstDay")
        scroll(to: app.buttons["openMedals"])
        app.buttons["openMedals"].tap()
        XCTAssertEqual(app.staticTexts["medalCount"].label, "2 of 53 medals")
        XCTAssertTrue(app.buttons["medal-century_club"].exists)
    }

    func testTheSpecialMedalsHaveTheirOwnPlaces() {
        openJourney(sample: "firstLook")
        scroll(to: app.buttons["openMedals"])
        app.buttons["openMedals"].tap()
        XCTAssertTrue(app.staticTexts["medalCount"].waitForExistence(timeout: 5))
        for text in ["4 of 11 found", "Weekend Warrior", "Not found yet: A date with a puzzle.",
                     "They sit outside your medal count", "0 of 7 · Best 1",
                     "Medals you can no longer earn", "Social Butterfly"] {
            // The list is lazy, so a row only exists once it is near.
            let element = app.descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS %@", text)).firstMatch
            for _ in 0..<30 where !element.exists { app.swipeUp() }
            XCTAssertTrue(element.exists, text)
        }
        capture("Medals, the end of the list")
    }

    func testMedalsWorkAtTheLargestTextSize() {
        openJourney(["-UIPreferredContentSizeCategoryName", "UICTContentSizeCategoryAccessibilityXXXL"])
        capture("Journey, largest text")
        scroll(to: app.buttons["openMedals"])
        app.buttons["openMedals"].tap()
        let medal = app.buttons["medal-century_club"]
        scroll(to: medal)
        medal.tap()
        let rule = app.staticTexts["Gold medal. Solve 100 daily puzzles."]
        XCTAssertTrue(rule.waitForExistence(timeout: 5))
        scroll(to: rule)
        XCTAssertGreaterThanOrEqual(rule.frame.minX, 0)
        XCTAssertLessThanOrEqual(rule.frame.maxX, app.frame.maxX)
        capture("Medals, largest text")
    }

    private func openJourney(_ extraArguments: [String] = [], sample: String = "newRank") {
        finishPuzzle(extraArguments, sample: sample)
        selectTab("Journey")
        XCTAssertTrue(app.staticTexts["rankName"].waitForExistence(timeout: 10))
    }

    private func selectTab(_ name: String) {
        app.buttons["gameTab.\(name)"].tap()
    }

    private func scroll(to element: XCUIElement) {
        let bar = app.descendants(matching: .any)["gameNavigation"].firstMatch
        for _ in 0..<30 {
            if element.exists, element.isHittable, element.frame.maxY <= bar.frame.minY { break }
            app.swipeUp(velocity: .slow)
        }
        XCTAssertTrue(element.isHittable)
    }

    private func finishPuzzle(_ extraArguments: [String] = [], sample: String? = "newRank") {
        app = XCUIApplication()
        app.launchArguments = ["--ui-fixture", "--ui-returning-player", "-AppleLanguages", "(en)", "-AppleLocale", "en_US"] +
            (sample.map { ["--ui-progress-sample", $0] } ?? []) + extraArguments
        app.launch()
        let field = app.descendants(matching: .any)["answerField"].firstMatch
        XCTAssertTrue(field.waitForExistence(timeout: 15))
        for _ in 0..<5 where !field.isHittable { app.swipeUp() }
        field.tap()
        if !app.keyboards.firstMatch.waitForExistence(timeout: 2) { field.tap() }
        field.typeText("lighthouse")
        let check = app.buttons["checkAnswer"]
        XCTAssertTrue(check.waitForExistence(timeout: 5))
        let enabled = XCTNSPredicateExpectation(predicate: NSPredicate(format: "isEnabled == true"), object: check)
        XCTAssertEqual(XCTWaiter.wait(for: [enabled], timeout: 15), .completed)
        check.tap()
        XCTAssertTrue(app.staticTexts["You found it."].waitForExistence(timeout: 15))
    }

    private func openButton() -> XCUIElement {
        let button = app.buttons["openHeroMoment"]
        scroll(to: button)
        return button
    }

    private func close() {
        app.buttons["heroContinue"].tap()
        XCTAssertTrue(app.staticTexts["heroName"].waitForNonExistence(timeout: 5))
    }

    private func row(containing text: String) -> XCUIElement {
        app.staticTexts.matching(NSPredicate(format: "label CONTAINS %@", text)).firstMatch
    }

    private func capture(_ name: String) {
        let attachment = XCTAttachment(screenshot: app.screenshot())
        attachment.name = name
        attachment.lifetime = .keepAlways
        add(attachment)
    }
}
