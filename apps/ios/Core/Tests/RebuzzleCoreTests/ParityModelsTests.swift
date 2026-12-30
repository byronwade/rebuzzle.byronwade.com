import XCTest
@testable import RebuzzleCore

final class ParityModelsTests: XCTestCase {
    func testRankCatalogMatchesWebLevels() {
        XCTAssertEqual(RankCatalog.all.count, 14)
        XCTAssertEqual(RankCatalog.rank(forLevel: 1).name, "Curious mind")
        XCTAssertEqual(RankCatalog.rank(forLevel: 2).name, "Clue catcher")
        XCTAssertEqual(RankCatalog.rank(forLevel: 18).name, "Code cracker")
        XCTAssertEqual(RankCatalog.rank(forLevel: 26).name, "Code cracker")
        XCTAssertEqual(RankCatalog.rank(forLevel: 27).name, "Word alchemist")
        XCTAssertEqual(RankCatalog.rank(forLevel: 365).name, "The Rebuzzler")
        XCTAssertEqual(RankCatalog.rank(forLevel: 999).name, "The Rebuzzler")
    }

    func testOwnPlaceMatchesWebRivalCopy() {
        let players = [
            LeaderboardPlayer(id: "u1", name: "aha_queen", level: 40, points: 2000, streak: 15),
            LeaderboardPlayer(id: "u2", name: "rebus_fox", level: 27, points: 1650, streak: 12),
            LeaderboardPlayer(id: "u3", name: "byron", level: 18, points: 1400, streak: 9),
        ]

        let first = OwnPlaceSummary.compute(
            board: .allTime,
            players: players,
            you: OwnStanding(id: "u1", name: "aha_queen", level: 40, points: 2000, streak: 15, rank: 1)
        )
        XCTAssertEqual(first.title, "You’re first")
        XCTAssertEqual(first.detail, "350\u{00a0}points ahead of rebus_fox.")

        let third = OwnPlaceSummary.compute(
            board: .allTime,
            players: players,
            you: OwnStanding(id: "u3", name: "byron", level: 18, points: 1400, streak: 9, rank: 3)
        )
        XCTAssertEqual(third.title, "You’re 3rd")
        XCTAssertEqual(third.detail, "250\u{00a0}points behind rebus_fox.")

        let unranked = OwnPlaceSummary.compute(
            board: .today,
            players: players,
            you: OwnStanding(id: "u9", name: "guest", level: 1, points: 0, streak: 0, rank: nil)
        )
        XCTAssertEqual(unranked.title, "Not on this list yet")
        XCTAssertEqual(unranked.detail, "Solve a daily puzzle to join it.")
    }

    func testLeaderboardResponseDecodesLegacyServerPayload() throws {
        let raw = Data(#"""
        {
          "success": true,
          "leaderboard": [
            {
              "user": { "id": "u1", "username": "byron" },
              "stats": { "level": 18, "points": 1540, "streak": 9 }
            }
          ]
        }
        """#.utf8)
        let decoded = try JSONDecoder().decode(LeaderboardResponse.self, from: raw)
        XCTAssertEqual(decoded.players.count, 1)
        XCTAssertEqual(decoded.players.first?.name, "byron")
        XCTAssertEqual(decoded.players.first?.level, 18)
        XCTAssertEqual(decoded.players.first?.points, 1540)
    }
}
