import Foundation
import Testing
@testable import RebuzzleCore

private typealias JSON = [String: Any]

/// One real response from the sample file, which a web test generates. `change` edits its `progression`.
private func sampleData(_ name: String, change: (inout JSON) throws -> Void = { _ in }) throws -> Data {
    let url = try #require(Bundle.module.url(forResource: "journey-progress", withExtension: "json"))
    let samples = try #require(JSONSerialization.jsonObject(with: Data(contentsOf: url)) as? JSON)
    var response = try #require(samples[name] as? JSON)
    var progression = try #require(response["progression"] as? JSON)
    try change(&progression)
    response["progression"] = progression
    return try JSONSerialization.data(withJSONObject: response)
}

private func decode(_ data: Data) throws -> JourneyProgressSnapshot {
    try JSONDecoder().decode(JourneyProgressSnapshot.self, from: data)
}

private func progression(_ name: String, change: (inout JSON) throws -> Void = { _ in }) throws -> ProgressionSnapshot {
    try #require(decode(sampleData(name, change: change)).progression)
}

/// `newRank` with another medal as its hero, beside the Clean Sweep it already has.
private func moment(tier: Tier, id: String = "swapped", name: String = "Century Club") throws -> HeroMoment {
    let progression = try progression("newRank") { progression in
        var fresh = try #require(progression["fresh"] as? JSON)
        let medal: JSON = ["id": id, "name": name, "tier": tier.rawValue, "detail": "You did it.", "target": 100, "xp": 100, "earnedAt": "2026-10-25T17:10:00.000Z"]
        fresh["medals"] = try [medal] + #require(fresh["medals"] as? [JSON])
        fresh["hero"] = ["kind": "medal", "id": id]
        progression["fresh"] = fresh
    }
    return try #require(HeroMoment(progression))
}

private func withoutNulls(_ value: Any) -> Any {
    switch value {
    case let object as JSON: object.filter { !($0.value is NSNull) }.mapValues(withoutNulls)
    case let list as [Any]: list.map(withoutNulls)
    default: value
    }
}

private let sampleNames = ["firstDay", "newRank", "firstLook"]

@Test(arguments: sampleNames) func everySampleFieldIsRead(name: String) throws {
    let data = try sampleData(name)
    let response = try #require(JSONSerialization.jsonObject(with: data) as? JSON)
    let snapshot = try decode(data)
    #expect(snapshot.summary?.totalXP == snapshot.progression?.xp.total)

    let encoded = try JSONSerialization.jsonObject(with: JSONEncoder().encode(#require(snapshot.progression)))
    #expect(try withoutNulls(#require(response["progression"])) as? NSDictionary == encoded as? NSDictionary)
}

@Test(arguments: sampleNames) func sampleSurvivesTheSavedCache(name: String) throws {
    let snapshot = try decode(sampleData(name))
    #expect(try decode(JSONEncoder().encode(snapshot)) == snapshot)
}

@Test func firstDaySampleOpensOnANewRank() throws {
    let first = try progression("firstDay")

    #expect(first.xp.level == 2)
    #expect(first.rank.name == "Clue catcher")
    #expect(first.rank.next?.emblem == Emblem(points: 3, steps: [1]))
    #expect(first.ranks.count == 14)
    #expect(first.today?.lines.first == XPLine(id: "solved", label: "Solved", xp: 100))
    #expect(first.fresh.levels == .init(from: 1, to: 2))
    #expect(first.fresh.hero == .rank)
    #expect(first.welcome == nil)
    #expect(first.hasNews)
}

@Test func firstLookSampleWelcomesAnOlderPlayer() throws {
    let returning = try progression("firstLook")

    #expect(returning.today == nil)
    #expect(returning.welcome?.medals == 32)
    #expect(returning.counts == .init(earned: 28, total: 53))
    #expect(returning.retired.map(\.name) == ["Social Butterfly"])
    #expect(returning.impossible.first { $0.id == "perfect_seven" }?.best == 1)
    #expect(returning.ladders.first { $0.id == "solves" }?.best == nil)
    #expect(HeroMoment(returning) == nil)
    #expect(returning.hasNews)
}

@Test func aMissingProgressionKeepsTheRestOfTheJourney() throws {
    var response = try #require(JSONSerialization.jsonObject(with: sampleData("newRank")) as? JSON)
    for value in [nil, NSNull(), "later", [String: Any]()] as [Any?] {
        response["progression"] = value
        let snapshot = try decode(JSONSerialization.data(withJSONObject: response))
        #expect(snapshot.progression == nil)
        #expect(snapshot.summary?.level == 18)
        #expect(snapshot.recentEntries.count == 30)
        #expect(try decode(JSONEncoder().encode(snapshot)) == snapshot)
    }
}

@Test func anUnreadableProgressionKeepsTheRestOfTheJourney() throws {
    let changes: [(inout JSON) throws -> Void] = [
        { $0["version"] = 2 },
        { $0["version"] = nil },
        { $0["xp"] = "lots" },
        { $0["evaluatedAt"] = nil },
        { $0["next"] = [["id": "month_streak", "tier": "platinum"]] },
        { $0["fresh"] = ["medals": [Any](), "hero": ["kind": "parade"]] }
    ]
    for change in changes {
        let snapshot = try decode(sampleData("newRank", change: change))
        #expect(snapshot.progression == nil)
        #expect(snapshot.summary?.level == 18)
    }
}

@Test func theSavedCopyGoesQuietButKeepsEverythingElse() throws {
    for name in sampleNames {
        let snapshot = try decode(sampleData(name))
        let quiet = snapshot.withoutNews()
        let before = try #require(snapshot.progression)
        let after = try #require(quiet.progression)

        #expect(after.fresh == .init(medals: [], levels: nil, rank: nil, hero: nil))
        #expect(after.welcome == nil)
        #expect(!after.hasNews)
        #expect(HeroMoment(after) == nil)
        #expect(quiet.summary == snapshot.summary)
        #expect(after.today == before.today)
        #expect(after.ladders == before.ladders)
        #expect(try decode(JSONEncoder().encode(quiet)) == quiet)
    }
}

@Test func todayBelongsOnlyToItsOwnPuzzleDate() throws {
    let played = try progression("newRank")
    #expect(played.today(for: "2026-10-25")?.xp == 250)
    #expect(played.today(for: "2026-10-26") == nil)
    #expect(played.today(for: "2026-10-24") == nil)
    #expect(try progression("firstLook").today(for: "2026-10-25") == nil)
}

@Test(arguments: [
    (0, 300, "0 of 300 XP"),
    (149, 300, "149 of 300 XP"),
    (150, 300, "150 XP to level 19"),
    (299, 300, "1 XP to level 19"),
    (62, 125, "62 of 125 XP"),
    (63, 125, "62 XP to level 19"),
    (1000, 2500, "1,000 of 2,500 XP")
]) func levelLineSaysWhatIsDoneThenWhatIsLeft(into: Int, cost: Int, line: String) {
    #expect(LevelProgress(total: 0, level: 18, intoLevel: into, forLevel: cost).line == line)
}

@Test(arguments: [
    (0, 100, "0 of 100"),
    (49, 100, "49 of 100"),
    (50, 100, "50 to go"),
    (99, 100, "1 to go"),
    (1, 3, "1 of 3"),
    (2, 3, "1 to go"),
    (0, 1, "0 of 1"),
    (27, 1000, "27 of 1,000"),
    (1000, 2100, "1,000 of 2,100"),
    (1000, 2000, "1,000 to go"),
    (102, 80, "80 of 80")
]) func goalLineSaysWhatIsDoneThenWhatIsLeft(value: Int, target: Int, line: String) {
    #expect(Goal.line(value, of: target) == line)
}

@Test func sampleLinesFollowTheRules() throws {
    let newRank = try progression("newRank")
    #expect(newRank.xp.line == "50 of 300 XP")
    #expect(newRank.next.map(\.line) == ["3 to go", "6 to go", "1 to go"])
    #expect(try progression("firstDay").xp.line == "50 XP to level 3")
}

@Test func theLevelLineSaysWhereAPlayerCameFromUntilTheyHaveSeenIt() throws {
    #expect(try progression("newRank").levelLine == "Up from level 17")
    #expect(try progression("newRank").withoutNews().levelLine == progression("newRank").xp.line)
}

@Test func theRankLineNamesTheNextRankOrSaysItIsTheLast() throws {
    #expect(try progression("newRank").rank.nextLine == "Word alchemist is next, at level 27.")
    let last = try progression("newRank") { progression in
        var rank = try #require(progression["rank"] as? JSON)
        rank["next"] = NSNull()
        progression["rank"] = rank
    }
    #expect(last.rank.nextLine == "That’s the last rank. Levels keep going.")
}

@Test func theWelcomeLineCountsMedalsAndStaysAwayFromNone() {
    #expect(ProgressionSnapshot.Welcome(medals: 33).line == "Your past puzzles count. They’ve already earned you 33 medals.")
    #expect(ProgressionSnapshot.Welcome(medals: 1).line == "Your past puzzles count. They’ve already earned you 1 medal.")
    #expect(ProgressionSnapshot.Welcome(medals: 0).line == nil)
}

@Test func laddersKeepTheServersOrderUnderEachHeading() throws {
    let progression = try progression("newRank")
    #expect(Set(progression.groups.map(\.name)).count == progression.groups.count)
    #expect(progression.groups.first?.name == progression.ladders.first?.group)
    #expect(progression.groups.flatMap(\.ladders) == progression.ladders)
}

@Test func aMedalButtonSaysItsNameTierAndProgress() throws {
    let solves = try #require(progression("newRank").ladders.first { $0.id == "solves" })
    let labels = solves.medals.map(solves.label)
    #expect(labels.contains("Puzzle Solver, silver medal, earned"))
    #expect(labels.contains("Half Century, silver medal, 27 of 50"))
}

@Test func aMedalWithItsOwnCountUsesIt() throws {
    let rate = try #require(progression("firstLook").ladders.first { $0.id == "solve-rate" })
    #expect(rate.medals.map(rate.progress(on:)) == [42, 85, 85, 102])
    #expect(rate.next?.line == "10 to go")
    #expect(rate.label(for: rate.medals[3]) == "Near Perfect Record, diamond medal, 102 of 180")
}

@Test func theExtrasLineNamesWhatTheMedalCountLeavesOut() throws {
    #expect(try progression("firstDay").extraMedalsLine == nil)
    #expect(try progression("newRank").extraMedalsLine == "Plus 2 hidden ones.")
    let lucky = try progression("newRank") { progression in
        var hidden = try #require(progression["hidden"] as? JSON)
        hidden["medals"] = try Array(#require(hidden["medals"] as? [JSON]).prefix(1))
        progression["hidden"] = hidden
        progression["marks"] = 2
    }
    #expect(lucky.extraMedalsLine == "Plus 1 hidden one and 2 nearly impossible ones.")
}

@Test func theMedalXPLineComesFromTheMedals() throws {
    #expect(try progression("newRank").medalXPLine
        == "Medals add 25 to 250 XP more. The nearly impossible ones add none, so nobody needs them to rank up.")
    #expect(try progression("newRank") { $0["ladders"] = [Any]() }.medalXPLine == nil)
}

@Test func anEarnedDateFollowsTheReader() throws {
    let utc = try #require(TimeZone(identifier: "UTC"))
    #expect(earnedLine("2026-10-03T17:10:00.000Z", locale: Locale(identifier: "en_GB"), timeZone: utc) == "Earned 3 Oct 2026")
    #expect(earnedLine("2026-10-03T17:10:00Z", locale: Locale(identifier: "en_US"), timeZone: utc) == "Earned Oct 3, 2026")
    #expect(earnedLine("yesterday") == nil)
}

@Test func aFractionStaysBetweenNothingAndAll() {
    #expect([fraction(0, of: 5), fraction(1, of: 4), fraction(9, of: 5), fraction(1, of: 0)] == [0, 0.25, 1, 0])
}

@Test func tierNamesReadAsText() {
    #expect([Tier.bronze, .silver, .gold, .diamond, .hidden, .impossible].map(\.title) == [
        "Bronze medal", "Silver medal", "Gold medal", "Diamond medal", "Hidden medal", "Nearly impossible"
    ])
}

@Test func aRankMomentListsEveryFreshMedalAndHasNoLadder() throws {
    let moment = try #require(HeroMoment(progression("newRank")))

    #expect(moment.buttonTitle == "See your new rank")
    #expect(moment.alsoNew.map(\.name) == ["Clean Sweep"])
    #expect(moment.next == nil)
    #expect(moment.shareText == "I just reached Code cracker on Rebuzzle. That’s level 18.")
    #expect([moment.kind, moment.name, moment.reason] == ["New rank", "Code cracker", "You reached level 18."])
    #expect(moment.nextRankLine == "Next rank: Word alchemist, at level 27.")
    #expect(moment.xpLine == nil)
}

@Test func noRankIsDrawnAsASixPointedStar() throws {
    let emblems = try progression("newRank").ranks.map(\.emblem)
    #expect(emblems.map(\.points) == Array(1...14))
    #expect(emblems[5].steps == [1, 3])
    #expect(!emblems.contains { $0.points == 6 && $0.steps.contains(2) })
}

@Test func theLastRankHasNothingAfterIt() throws {
    let progression = try progression("newRank") { progression in
        var rank = try #require(progression["rank"] as? JSON)
        rank["next"] = NSNull()
        progression["rank"] = rank
    }
    #expect(try #require(HeroMoment(progression)).nextRankLine == "That’s the last rank. Levels keep going.")
}

@Test func aMissedDayIsNotCelebrated() throws {
    let missed = try progression("newRank") { progression in
        var today = try #require(progression["today"] as? JSON)
        today["solved"] = false
        progression["today"] = today
    }
    #expect(try !#require(HeroMoment(missed)).celebrates)
    #expect(try #require(HeroMoment(progression("newRank"))).celebrates)
}

@Test func aMedalMomentOffersTheNextMedalOnItsLadder() throws {
    let progression = try progression("newRank") { progression in
        var fresh = try #require(progression["fresh"] as? JSON)
        fresh["hero"] = ["kind": "medal", "id": "full_weeks_4"]
        progression["fresh"] = fresh
    }
    let moment = try #require(HeroMoment(progression))

    #expect(moment.buttonTitle == "See your gold medal")
    #expect(moment.alsoNew.isEmpty)
    #expect(moment.next?.id == "full_weeks_12")
    #expect(moment.next?.ladderId == "full-weeks")
    #expect(moment.next?.line == "4 of 12")
    #expect([moment.kind, moment.name, moment.reason] == ["Gold medal", "Clean Sweep", "You finished every puzzle in 4 different weeks."])
    #expect(moment.xpLine == "+100 XP")
    #expect(moment.nextRankLine == nil)
}

@Test func aFinishedLadderHasNoNextMedal() throws {
    let ladder = try #require(progression("firstLook").ladders.first { $0.id == "streak" })
    #expect(ladder.next == nil)
}

@Test func everyKindOfMedalHasItsOwnButtonAndShareText() throws {
    let expected: [(Tier, String, String)] = [
        (.gold, "See your gold medal", "I just earned Century Club, a gold medal on Rebuzzle."),
        (.diamond, "See your diamond medal", "I just earned Century Club, a diamond medal on Rebuzzle."),
        (.hidden, "See what you found", "I just earned Century Club, a hidden medal on Rebuzzle."),
        (.impossible, "See what you just did", "I just earned Century Club on Rebuzzle. It’s nearly impossible.")
    ]
    for (tier, button, share) in expected {
        let moment = try moment(tier: tier)
        #expect(moment.buttonTitle == button)
        #expect(moment.shareText == share)
        #expect(moment.alsoNew.map(\.name) == ["Clean Sweep"])
        #expect(moment.next == nil)
    }
}

@Test func aHeroThatIsNotInTheNewsIsIgnored() throws {
    for hero in [["kind": "medal", "id": "unknown"], ["kind": "rank"]] {
        let progression = try progression("newRank") { progression in
            var fresh = try #require(progression["fresh"] as? JSON)
            fresh["hero"] = hero
            fresh["rank"] = NSNull()
            progression["fresh"] = fresh
        }
        #expect(HeroMoment(progression) == nil)
    }
}
