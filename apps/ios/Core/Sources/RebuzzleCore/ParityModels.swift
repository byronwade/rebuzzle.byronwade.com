import Foundation

// MARK: - Ranks Catalog (Mirrors apps/web/src/lib/progression/levels.ts)

public enum RankCatalog {
    public static let all: [Rank] = [
        Rank(index: 1, name: "Curious mind", level: 1, emblem: Emblem(points: 1, steps: [])),
        Rank(index: 2, name: "Clue catcher", level: 2, emblem: Emblem(points: 2, steps: [1])),
        Rank(index: 3, name: "Pattern finder", level: 4, emblem: Emblem(points: 3, steps: [1])),
        Rank(index: 4, name: "Connection maker", level: 7, emblem: Emblem(points: 4, steps: [1, 2])),
        Rank(index: 5, name: "Aha expert", level: 11, emblem: Emblem(points: 5, steps: [1, 2])),
        Rank(index: 6, name: "Code cracker", level: 18, emblem: Emblem(points: 6, steps: [1, 3])),
        Rank(index: 7, name: "Word alchemist", level: 27, emblem: Emblem(points: 7, steps: [3])),
        Rank(index: 8, name: "Lateral thinker", level: 40, emblem: Emblem(points: 8, steps: [3])),
        Rank(index: 9, name: "Riddle sage", level: 60, emblem: Emblem(points: 9, steps: [4])),
        Rank(index: 10, name: "Rebus master", level: 90, emblem: Emblem(points: 10, steps: [3])),
        Rank(index: 11, name: "Grand master", level: 130, emblem: Emblem(points: 11, steps: [4])),
        Rank(index: 12, name: "Mastermind", level: 180, emblem: Emblem(points: 12, steps: [5])),
        Rank(index: 13, name: "Living legend", level: 250, emblem: Emblem(points: 13, steps: [5])),
        Rank(index: 14, name: "The Rebuzzler", level: 365, emblem: Emblem(points: 14, steps: [1, 2, 3, 4, 5, 6, 7])),
    ]

    public static func rank(forLevel level: Int) -> Rank {
        all.last(where: { $0.level <= max(1, level) }) ?? all[0]
    }
}

// MARK: - Leaderboard (Mirrors apps/web/src/lib/leaderboard.ts)

public enum LeaderboardBoard: String, CaseIterable, Codable, Identifiable, Sendable {
    case today
    case week
    case month
    case allTime
    case streak

    public var id: String { rawValue }

    public var label: String {
        switch self {
        case .today: "Today"
        case .week: "Week"
        case .month: "Month"
        case .allTime: "All time"
        case .streak: "Streaks"
        }
    }

    public var caption: String {
        switch self {
        case .today: "Played in the last 24 hours, by total points"
        case .week: "Played in the last 7 days, by total points"
        case .month: "Played in the last 30 days, by total points"
        case .allTime: "Every player, by total points"
        case .streak: "The longest streaks still running"
        }
    }

    public func figure(points: Int, streak: Int) -> Int {
        self == .streak ? streak : points
    }

    public func unit(for amount: Int) -> String {
        if self == .streak { return amount == 1 ? "day" : "days" }
        return amount == 1 ? "point" : "points"
    }
}

public struct LeaderboardPlayer: Codable, Equatable, Identifiable, Sendable {
    public let id: String
    public let name: String
    public let level: Int
    public let points: Int
    public let streak: Int

    public init(id: String, name: String, level: Int, points: Int, streak: Int) {
        self.id = id
        self.name = name
        self.level = level
        self.points = points
        self.streak = streak
    }
}

public struct OwnStanding: Codable, Equatable, Sendable {
    public let id: String
    public let name: String
    public let level: Int
    public let points: Int
    public let streak: Int
    public let rank: Int?

    public init(id: String, name: String, level: Int, points: Int, streak: Int, rank: Int?) {
        self.id = id
        self.name = name
        self.level = level
        self.points = points
        self.streak = streak
        self.rank = rank
    }
}

public struct LeaderboardResponse: Decodable, Sendable {
    public let success: Bool
    public let board: LeaderboardBoard?
    public let players: [LeaderboardPlayer]
    public let you: OwnStanding?

    private struct LegacyEntry: Decodable {
        struct LegacyUser: Decodable {
            let id: String
            let username: String
        }
        struct LegacyStats: Decodable {
            let level: Int?
            let points: Int?
            let streak: Int?
        }
        let user: LegacyUser
        let stats: LegacyStats
    }

    private enum CodingKeys: String, CodingKey {
        case success, board, players, leaderboard, you
    }

    public init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        success = try c.decodeIfPresent(Bool.self, forKey: .success) ?? true
        board = try c.decodeIfPresent(LeaderboardBoard.self, forKey: .board)
        you = try c.decodeIfPresent(OwnStanding.self, forKey: .you)
        if let direct = try c.decodeIfPresent([LeaderboardPlayer].self, forKey: .players) {
            players = direct
        } else if let legacy = try c.decodeIfPresent([LegacyEntry].self, forKey: .leaderboard) {
            players = legacy.map { entry in
                LeaderboardPlayer(
                    id: entry.user.id,
                    name: entry.user.username,
                    level: entry.stats.level ?? 1,
                    points: entry.stats.points ?? 0,
                    streak: entry.stats.streak ?? 0
                )
            }
        } else {
            players = []
        }
    }
}

public struct OwnPlaceSummary: Equatable, Sendable {
    public let title: String
    public let detail: String?

    public static let boardSize = 25

    public static func ordinal(_ place: Int) -> String {
        if place == 1 { return "first" }
        let mod100 = place % 100
        if (11...13).contains(mod100) { return "\(grouped(place))th" }
        let suffix: String = switch place % 10 {
        case 1: "st"
        case 2: "nd"
        case 3: "rd"
        default: "th"
        }
        return "\(grouped(place))\(suffix)"
    }

    public static func compute(
        board: LeaderboardBoard,
        players: [LeaderboardPlayer],
        you: OwnStanding
    ) -> OwnPlaceSummary {
        func amount(_ value: Int) -> String {
            "\(grouped(value))\u{00a0}\(board.unit(for: value))"
        }
        func figure(_ p: LeaderboardPlayer) -> Int {
            board.figure(points: p.points, streak: p.streak)
        }
        let yourFigure = board.figure(points: you.points, streak: you.streak)

        if let index = players.firstIndex(where: { $0.id == you.id }) {
            let listed = players[index]
            let title = "You’re \(ordinal(index + 1))"
            let rivalIndex = index == 0 ? 1 : index - 1
            guard players.indices.contains(rivalIndex) else {
                return OwnPlaceSummary(title: title, detail: "Nobody else is on this list yet.")
            }
            let rival = players[rivalIndex]
            let gap = abs(figure(rival) - figure(listed))
            if gap == 0 {
                return OwnPlaceSummary(title: title, detail: "Tied with \(rival.name).")
            }
            return OwnPlaceSummary(
                title: title,
                detail: "\(amount(gap)) \(index == 0 ? "ahead of" : "behind") \(rival.name)."
            )
        }

        let last = players.count >= boardSize ? players.last : nil
        if let rank = you.rank {
            let gap = last.map { figure($0) - yourFigure } ?? 0
            return OwnPlaceSummary(
                title: "You’re \(ordinal(rank))",
                detail: gap > 0 ? "\(amount(gap)) behind \(ordinal(players.count))\u{00a0}place." : nil
            )
        }

        let title = "Not on this list yet"
        if board != .streak {
            return OwnPlaceSummary(title: title, detail: "Solve a daily puzzle to join it.")
        }
        if you.streak == 0 {
            return OwnPlaceSummary(title: title, detail: "Solve a daily puzzle to start a streak.")
        }
        return OwnPlaceSummary(
            title: title,
            detail: last.map { "The shortest here is \(amount($0.streak))." }
        )
    }
}

// MARK: - Community & Creators

public struct CommunityPuzzleSummary: Decodable, Identifiable, Hashable, Sendable {
    public let id: String
    public let slug: String
    public let title: String?
    public let username: String
    public let status: String
    public let rebusPuzzle: String
    public let visual: PuzzleVisual?
}

public struct CommunityListResponse: Decodable, Sendable {
    public let success: Bool
    public let puzzles: [CommunityPuzzleSummary]
}

public struct CommunityPuzzleDetail: Decodable, Sendable {
    public let title: String?
    public let username: String
    public let slug: String
    public let status: String
    public let puzzleId: String?
    public let rebusPuzzle: String
    public let visual: PuzzleVisual?
    public let hints: [String]
    public let techniqueId: String
}

public struct CommunityPuzzleResponse: Decodable, Sendable {
    public let success: Bool
    public let submission: CommunityPuzzleDetail
}

public struct CreatorStats: Decodable, Sendable {
    public let points: Int
    public let streak: Int
    public let maxStreak: Int
    public let wins: Int
    public let totalGames: Int
    public let level: Int
    public let puzzlesCreated: Int
    public let puzzlesFeatured: Int
}

public struct CreatorProfile: Decodable, Sendable {
    public let username: String
    public let profilePath: String
    public let stats: CreatorStats
}

public struct CreatorPuzzleItem: Decodable, Identifiable, Sendable {
    public let id: String
    public let slug: String
    public let title: String?
    public let rebusPuzzle: String
    public let visual: PuzzleVisual?
    public let difficulty: Int?
    public let status: String
    public let puzzleId: String?
}

public struct CreatorResponse: Decodable, Sendable {
    public let creator: CreatorProfile
    public let puzzles: [CreatorPuzzleItem]
}

// MARK: - Rebuzzle Studio

public struct StudioPictogram: Decodable, Identifiable, Hashable, Sendable {
    public let id: String
    public let concept: String
    public let svg: String
}

public struct StudioMark: Decodable, Identifiable, Hashable, Sendable {
    public let symbol: String
    public let label: String
    public var id: String { symbol }
}

public struct StudioTechnique: Decodable, Identifiable, Hashable, Sendable {
    public let id: String
    public let name: String
    public let summary: String
}

public struct StudioCatalogResponse: Decodable, Sendable {
    public let pictograms: [StudioPictogram]
    public let marks: [StudioMark]?
    public let techniques: [StudioTechnique]
}

public struct StudioGrade: Decodable, Sendable {
    public let ok: Bool
    public let score: Int?
    public let funScore: Int?
    public let issues: [String]?
}

public struct StudioEveReview: Decodable, Sendable {
    public let ok: Bool?
    public let verdict: String?
    public let summary: String?
    public let blockers: [String]?
    public let warnings: [String]?
}

public struct StudioSubmission: Decodable, Identifiable, Sendable {
    public let id: String
    public let slug: String
    public let status: String
    public let title: String?
    public let answer: String
    public let explanation: String
    public let hints: [String]
    public let techniqueId: String
    public let difficulty: Int
    public let rebusPuzzle: String
    public let visual: PuzzleVisual?
    public let grade: StudioGrade?
    public let eveReview: StudioEveReview?
}

public struct StudioSubmissionsListResponse: Decodable, Sendable {
    public let submissions: [StudioSubmission]
}

public struct StudioSaveResponse: Decodable, Sendable {
    public let submission: StudioSubmission?
    public let grade: StudioGrade?
    public let review: StudioEveReview?
    public let error: String?
}

// MARK: - Track Record, Account Plus & Email Notifications

public struct TrackRecordDay: Decodable, Identifiable, Sendable {
    public let date: String
    public let status: String
    public var id: String { date }
}

public struct TrackRecordTotals: Decodable, Sendable {
    public let solved: Int
    public let failed: Int
    public let missed: Int
}

public struct TrackRecordResponse: Decodable, Sendable {
    public let success: Bool
    public let today: String
    public let days: [TrackRecordDay]
    public let totals: TrackRecordTotals
}

public struct AccountPlusResponse: Decodable, Sendable {
    public let success: Bool
    public let hasPlus: Bool
    public let linkedAccount: Bool
}

public struct EmailNotificationStatus: Decodable, Sendable {
    public let enabled: Bool?
    public let email: String?
    public let preference: String?
}
