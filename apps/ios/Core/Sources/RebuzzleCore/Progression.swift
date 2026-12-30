import Foundation

// Mirrors apps/web/src/lib/progression/types.ts. The server owns every number, name and sentence here.
// `Medal` and `Ladder` are MedalView and LadderView there; in Swift a View is something on screen.

public enum Tier: String, Codable, Equatable, Sendable {
    case bronze, silver, gold, diamond, hidden, impossible

    public var title: String {
        self == .impossible ? "Nearly impossible" : "\(rawValue.capitalized) medal"
    }
}

public struct Medal: Codable, Equatable, Identifiable, Sendable {
    public let id: String
    public let name: String
    public let tier: Tier
    /// What to do or, once it is earned, what the player did.
    public let detail: String
    public let target: Int
    public let xp: Int
    /// ISO time, or nil while it is still to do.
    public let earnedAt: String?
    /// How far the player has got towards `target`. Only medals on a ladder have it, and older servers leave it out.
    public let value: Int?

    public var xpLine: String? { xp > 0 ? "+\(grouped(xp)) XP" : nil }
}

public struct Ladder: Codable, Equatable, Identifiable, Sendable {
    public let id: String
    public let group: String
    public let name: String
    /// What counts and, for a run, what starts it again.
    public let rule: String
    /// Progress towards the next medal.
    public let value: Int
    /// Longest run so far; nil for ladders that only ever go up.
    public let best: Int?
    public let medals: [Medal]

    /// The first medal still to earn.
    public var next: Goal? {
        medals.first { $0.earnedAt == nil }.map {
            Goal(id: $0.id, ladderId: id, name: $0.name, tier: $0.tier, detail: $0.detail, value: progress(on: $0), target: $0.target)
        }
    }

    /// Medals on one ladder can look back over different spans, so each may have its own count.
    public func progress(on medal: Medal) -> Int { medal.value ?? value }

    /// "Half Century, silver medal, 27 of 50", for a button that shows only the art.
    public func label(for medal: Medal) -> String {
        let state = medal.earnedAt == nil
            ? "\(grouped(min(progress(on: medal), medal.target))) of \(grouped(medal.target))" : "earned"
        return "\(medal.name), \(medal.tier.title.lowercased()), \(state)"
    }
}

public struct ImpossibleMedal: Codable, Equatable, Identifiable, Sendable {
    public let id: String
    public let name: String
    public let tier: Tier
    public let detail: String
    public let target: Int
    public let xp: Int
    public let earnedAt: String?
    public let value: Int
    /// The closest the player has come.
    public let best: Int
}

public struct Goal: Codable, Equatable, Identifiable, Sendable {
    public let id: String
    public let ladderId: String
    public let name: String
    public let tier: Tier
    public let detail: String
    public let value: Int
    public let target: Int

    public var line: String { Self.line(value, of: target) }

    /// Before halfway say what is done; from halfway say what is left.
    public static func line(_ value: Int, of target: Int) -> String {
        value * 2 < target || value >= target
            ? "\(grouped(min(value, target))) of \(grouped(target))" : "\(grouped(target - value)) to go"
    }
}

public struct XPLine: Codable, Equatable, Identifiable, Sendable {
    public let id: String
    public let label: String
    public let xp: Int
}

public struct LevelProgress: Codable, Equatable, Sendable {
    public let total: Int
    public let level: Int
    public let intoLevel: Int
    public let forLevel: Int

    /// Before halfway say what is done; from halfway say what is left.
    public var line: String {
        intoLevel * 2 < forLevel
            ? "\(grouped(intoLevel)) of \(grouped(forLevel)) XP"
            : "\(grouped(forLevel - intoLevel)) XP to level \(grouped(level + 1))"
    }
}

/// Dots spaced evenly round a circle, each joined to the dots `steps` places along.
public struct Emblem: Codable, Equatable, Sendable {
    public let points: Int
    public let steps: [Int]
}

public struct Rank: Codable, Equatable, Sendable {
    public let index: Int
    public let name: String
    /// The level at which it is reached.
    public let level: Int
    public let emblem: Emblem
}

public struct CurrentRank: Codable, Equatable, Sendable {
    public let index: Int
    public let name: String
    public let level: Int
    public let emblem: Emblem
    /// Nil at the last rank.
    public let next: Rank?

    public var nextLine: String {
        guard let next else { return "That’s the last rank. Levels keep going." }
        return "\(next.name) is next, at level \(grouped(next.level))."
    }
}

public enum Hero: Codable, Equatable, Sendable {
    case rank
    case medal(id: String)

    private enum Kind: String, Codable { case rank, medal }
    private enum CodingKeys: String, CodingKey { case kind, id }

    public init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: CodingKeys.self)
        switch try container.decode(Kind.self, forKey: .kind) {
        case .rank: self = .rank
        case .medal: self = .medal(id: try container.decode(String.self, forKey: .id))
        }
    }

    public func encode(to encoder: Encoder) throws {
        var container = encoder.container(keyedBy: CodingKeys.self)
        switch self {
        case .rank:
            try container.encode(Kind.rank, forKey: .kind)
        case let .medal(id):
            try container.encode(Kind.medal, forKey: .kind)
            try container.encode(id, forKey: .id)
        }
    }
}

public struct ProgressionSnapshot: Codable, Equatable, Sendable {
    /// Any other version fails to decode.
    public enum Version: Int, Codable, Sendable { case one = 1 }

    public struct Today: Codable, Equatable, Sendable {
        public let puzzleDate: String
        public let solved: Bool
        public let xp: Int
        public let lines: [XPLine]
    }

    /// What happened since the player last looked.
    public struct Fresh: Codable, Equatable, Sendable {
        public struct Levels: Codable, Equatable, Sendable {
            public let from: Int
            public let to: Int
        }
        /// Rarest first.
        public let medals: [Medal]
        public let levels: Levels?
        public let rank: Rank?
        /// The one worth a full screen, if any.
        public let hero: Hero?
    }

    public struct Welcome: Codable, Equatable, Sendable {
        public let medals: Int

        /// Nil when the old puzzles earned nothing, so there is nothing to say.
        public var line: String? {
            guard medals > 0 else { return nil }
            return "Your past puzzles count. They’ve already earned you \(grouped(medals)) \(medals == 1 ? "medal" : "medals")."
        }
    }

    public struct Counts: Codable, Equatable, Sendable {
        public let earned: Int
        public let total: Int
    }

    public struct Hidden: Codable, Equatable, Sendable {
        public let total: Int
        public let medals: [Medal]
        public let riddles: [String]
    }

    public struct RetiredMedal: Codable, Equatable, Identifiable, Sendable {
        public let id: String
        public let name: String
        public let earnedAt: String
    }

    public let version: Version
    /// Send this back as `seenThrough` once the player has seen `fresh` or `welcome`.
    public let evaluatedAt: String
    public let xp: LevelProgress
    public let rank: CurrentRank
    /// Every rank, lowest first.
    public let ranks: [Rank]
    /// What a day of play can earn. Medals add their own XP.
    public let xpRules: [XPLine]
    /// Where today's XP came from; nil until today's puzzle is finished. Read it with `today(for:)`.
    public let today: Today?
    public private(set) var fresh: Fresh
    /// For a player whose history predates medals, until they first look: the medals it had earned.
    public private(set) var welcome: Welcome?
    /// The three medals this player is closest to.
    public let next: [Goal]
    /// The medals on the ladders. Hidden and nearly impossible ones sit outside it.
    public let counts: Counts
    /// Nearly impossible medals earned.
    public let marks: Int
    public let ladders: [Ladder]
    /// Unfound medals appear only as riddles.
    public let hidden: Hidden
    public let impossible: [ImpossibleMedal]
    /// Medals from the first catalogue that can no longer be earned.
    public let retired: [RetiredMedal]

    /// A cached or late response must never show yesterday's XP under today's answer.
    public func today(for puzzleDate: String) -> Today? {
        today?.puzzleDate == puzzleDate ? today : nil
    }

    /// How far to the next level or, when the player has just gone up, where from.
    public var levelLine: String {
        fresh.levels.map { "Up from level \(grouped($0.from))" } ?? xp.line
    }

    /// The ladders under each heading, in the server's order.
    public var groups: [(name: String, ladders: [Ladder])] {
        ladders.reduce(into: []) { groups, ladder in
            if let index = groups.firstIndex(where: { $0.name == ladder.group }) {
                groups[index].ladders.append(ladder)
            } else {
                groups.append((ladder.group, [ladder]))
            }
        }
    }

    /// The medals `counts` leaves out, or nil while there are none.
    public var extraMedalsLine: String? {
        let extras = [(hidden.medals.count, "hidden"), (marks, "nearly impossible")].filter { $0.0 > 0 }
            .map { amount, kind in "\(grouped(amount)) \(kind) \(amount == 1 ? "one" : "ones")" }
        return extras.isEmpty ? nil : "Plus \(extras.joined(separator: " and "))."
    }

    public var medalXPLine: String? {
        let amounts = ladders.flatMap(\.medals).map(\.xp)
        guard let least = amounts.min(), let most = amounts.max() else { return nil }
        return "Medals add \(grouped(least)) to \(grouped(most)) XP more. The nearly impossible ones add none, so nobody needs them to rank up."
    }

    public var hasNews: Bool {
        !fresh.medals.isEmpty || fresh.levels != nil || fresh.rank != nil || welcome != nil
    }

    func withoutNews() -> Self {
        var copy = self
        copy.fresh = Fresh(medals: [], levels: nil, rank: nil, hero: nil)
        copy.welcome = nil
        return copy
    }
}

/// The one piece of news worth a full screen, with its rank or medal looked up.
public struct HeroMoment: Equatable, Identifiable, Sendable {
    public enum Subject: Equatable, Sendable {
        case rank(Rank)
        case medal(Medal)
    }

    public let subject: Subject
    /// Kept with the moment so a refresh can't change the screen while it is open.
    public let progression: ProgressionSnapshot
    public var id: String { progression.evaluatedAt }

    public init?(_ progression: ProgressionSnapshot) {
        let subject: Subject? = switch progression.fresh.hero {
        case .rank: progression.fresh.rank.map(Subject.rank)
        case let .medal(id): progression.fresh.medals.first { $0.id == id }.map(Subject.medal)
        case nil: nil
        }
        guard let subject else { return nil }
        self.subject = subject
        self.progression = progression
    }

    public var buttonTitle: String {
        switch subject {
        case .rank: "See your new rank"
        case let .medal(medal):
            switch medal.tier {
            case .hidden: "See what you found"
            case .impossible: "See what you just did"
            case .bronze, .silver, .gold, .diamond: "See your \(medal.tier.title.lowercased())"
            }
        }
    }

    /// "New rank", or the medal's tier.
    public var kind: String {
        switch subject {
        case .rank: "New rank"
        case let .medal(medal): medal.tier.title
        }
    }

    public var name: String {
        switch subject {
        case let .rank(rank): rank.name
        case let .medal(medal): medal.name
        }
    }

    public var reason: String {
        switch subject {
        case .rank: "You reached level \(grouped(progression.xp.level))."
        case let .medal(medal): medal.detail
        }
    }

    /// Nil for a medal that adds none, and for a rank, which has the level line instead.
    public var xpLine: String? {
        guard case let .medal(medal) = subject else { return nil }
        return medal.xpLine
    }

    public var nextRankLine: String? {
        guard case .rank = subject else { return nil }
        guard let next = progression.rank.next else { return progression.rank.nextLine }
        return "Next rank: \(next.name), at level \(grouped(next.level))."
    }

    /// Confetti, sound and the success tap are for a solve, not for a day that ended in a miss.
    public var celebrates: Bool { progression.today?.solved != false }

    /// Every other fresh medal.
    public var alsoNew: [Medal] {
        guard case let .medal(hero) = subject else { return progression.fresh.medals }
        return progression.fresh.medals.filter { $0.id != hero.id }
    }

    /// The next medal of the same ladder. Hidden and nearly impossible medals have none.
    public var next: Goal? {
        guard case let .medal(hero) = subject else { return nil }
        return progression.ladders.first { $0.medals.contains { $0.id == hero.id } }?.next
    }

    /// Never includes a clue, an answer or a category.
    public var shareText: String {
        switch subject {
        case let .rank(rank):
            "I just reached \(rank.name) on Rebuzzle. That’s level \(grouped(progression.xp.level))."
        case let .medal(medal) where medal.tier == .impossible:
            "I just earned \(medal.name) on Rebuzzle. It’s nearly impossible."
        case let .medal(medal):
            "I just earned \(medal.name), a \(medal.tier.title.lowercased()) on Rebuzzle."
        }
    }
}

/// "Earned 3 Oct 2026", in the reader's own date style. Nil if the time can't be read.
public func earnedLine(_ earnedAt: String, locale: Locale = .current, timeZone: TimeZone = .current) -> String? {
    DailyReturnTiming.deadline(earnedAt).map {
        "Earned " + $0.formatted(Date.FormatStyle(date: .abbreviated, time: .omitted, locale: locale, timeZone: timeZone))
    }
}

/// From 0 to 1, for bars and part-filled medals.
public func fraction(_ value: Int, of target: Int) -> Double {
    target > 0 ? min(1, max(0, Double(value) / Double(target))) : 0
}

/// "1,000", as the server writes it.
public func grouped(_ number: Int) -> String {
    number.formatted(.number.locale(Locale(identifier: "en_US")))
}
