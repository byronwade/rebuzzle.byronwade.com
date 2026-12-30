import SwiftUI
import RebuzzleCore

/// The selected board owns its rows, personal standing, failure and current request together.
struct LeaderboardSelection {
    private(set) var board: LeaderboardBoard = .allTime
    private(set) var result: LeaderboardResponse?
    private(set) var failed = false
    private var request: UUID?
    var loading: Bool { request != nil || (result == nil && !failed) }

    mutating func select(_ target: LeaderboardBoard) {
        guard board != target else { return }
        self = LeaderboardSelection()
        board = target
    }

    mutating func begin() -> UUID {
        let id = UUID()
        request = id
        failed = false
        return id
    }

    mutating func finish(_ id: UUID, with response: LeaderboardResponse?) {
        guard request == id else { return }
        request = nil
        guard let response, response.success, response.board == nil || response.board == board else {
            result = nil
            failed = true
            return
        }
        result = response
    }
}

struct LeadersView: View {
    @Environment(AppModel.self) private var model
    @Environment(\.dynamicTypeSize) private var typeSize
    @State private var selection = LeaderboardSelection()
    private var board: LeaderboardBoard { selection.board }
    private var players: [LeaderboardPlayer]? { selection.result?.players }
    private var you: OwnStanding? { selection.result?.you }

    var body: some View {
        Page(spacing: 20) {
            VStack(alignment: .leading, spacing: 6) {
                Eyebrow(text: "RANKINGS")
                Text("Leaderboard.")
                    .font(Theme.display(34)).tracking(-0.9)
                    .fixedSize(horizontal: false, vertical: true)
                Text("See who’s on top and how far off you are.")
                    .font(Theme.font(15)).foregroundStyle(Theme.secondary)
            }

            boardPicker

            Text(board.caption)
                .font(Theme.font(13, weight: .semibold))
                .foregroundStyle(Theme.secondary)
                .frame(maxWidth: .infinity, alignment: .center)
                .accessibilityIdentifier("leadersCaption")

            if selection.loading && players == nil {
                ProgressView("Loading leaderboard…")
                    .frame(maxWidth: .infinity, minHeight: 160)
                    .accessibilityIdentifier("leadersLoading")
            } else if selection.failed {
                VStack(alignment: .leading, spacing: 12) {
                    Notice(message: "This list didn’t load.")
                    Button("Try again") { Task { await load(for: board) } }
                        .buttonStyle(CommitStyle())
                        .accessibilityIdentifier("retryLeaders")
                }
                .gameCard()
            } else if let players {
                if players.isEmpty {
                    emptyBoard
                } else {
                    if players.count >= 3 {
                        podium(Array(players.prefix(3)))
                    }
                    let rest = players.count >= 3 ? Array(players.dropFirst(3)) : players
                    let startPlace = players.count >= 3 ? 4 : 1
                    if !rest.isEmpty {
                        VStack(spacing: 0) {
                            ForEach(Array(rest.enumerated()), id: \.element.id) { offset, player in
                                if offset > 0 { Rectangle().fill(Theme.line).frame(height: 1) }
                                playerRow(player, place: startPlace + offset)
                            }
                        }
                        .background(Theme.panel, in: RoundedRectangle(cornerRadius: 18))
                        .overlay(RoundedRectangle(cornerRadius: 18).strokeBorder(Theme.outline, lineWidth: 1.5))
                        .opacity(selection.loading ? 0.65 : 1)
                    }

                    if let you {
                        ownPlaceCard(players: players, you: you)
                    }
                }
            }

            Button {
                model.selectedTab = .play
            } label: {
                Label("Play today’s puzzle", systemImage: "arrow.right")
            }
            .buttonStyle(CommitStyle(primary: true))
            .accessibilityIdentifier("leadersPlayToday")

            scoringSection
        }
        .toolbar(.hidden, for: .navigationBar)
        .safeAreaInset(edge: .top, spacing: 0) { GameHeader(title: "Leaders") }
        .task(id: board) { await load(for: board) }
        .refreshable { await load(for: board) }
    }

    private var boardPicker: some View {
        HStack(spacing: 4) {
            ForEach(LeaderboardBoard.allCases) { item in
                let selected = board == item
                Button {
                    guard board != item else { return }
                    selection.select(item)
                } label: {
                    Text(item.label)
                        .font(Theme.font(12, weight: .semibold, relativeTo: .caption))
                        .lineLimit(1)
                        .minimumScaleFactor(0.72)
                        .foregroundStyle(selected ? .white : Theme.secondary)
                        .frame(maxWidth: .infinity, minHeight: 44)
                        .background {
                            if selected {
                                RoundedRectangle(cornerRadius: 10, style: .continuous)
                                    .fill(Theme.cobalt)
                                    .shadow(color: Theme.deepBlue, radius: 0, y: 2)
                            }
                        }
                        .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .accessibilityLabel(item.label)
                .accessibilityAddTraits(selected ? .isSelected : [])
                .accessibilityIdentifier("leadersBoard.\(item.rawValue)")
            }
        }
        .padding(4)
        .background(Theme.field, in: RoundedRectangle(cornerRadius: 13, style: .continuous))
        .overlay(RoundedRectangle(cornerRadius: 13, style: .continuous).strokeBorder(Theme.line, lineWidth: 1))
    }

    private var emptyBoard: some View {
        VStack(spacing: 12) {
            Image(systemName: "trophy")
                .font(.system(size: 28, weight: .medium))
                .foregroundStyle(Theme.secondary)
            Text("No one is here yet")
                .font(Theme.display(24))
            Text("Solve today’s puzzle and first place is yours.")
                .font(Theme.font(14))
                .foregroundStyle(Theme.secondary)
                .multilineTextAlignment(.center)
        }
        .frame(maxWidth: .infinity)
        .padding(.vertical, 24)
        .gameCard()
        .accessibilityIdentifier("leadersEmpty")
    }

    private func podium(_ topThree: [LeaderboardPlayer]) -> some View {
        // Order: 2nd (left), 1st (center), 3rd (right), matching Web podium.
        let ordered = [
            (place: 2, player: topThree[1], blockHeight: CGFloat(64), fill: Color(hex: 0xD7DEEA), ink: Color(hex: 0x1E2638)),
            (place: 1, player: topThree[0], blockHeight: CGFloat(92), fill: Theme.medalGold, ink: Color(hex: 0x231A05)),
            (place: 3, player: topThree[2], blockHeight: CGFloat(48), fill: Color(hex: 0xE2B07E), ink: Color(hex: 0x2B1908)),
        ]
        return HStack(alignment: .bottom, spacing: 8) {
            ForEach(ordered, id: \.place) { slot in
                let own = slot.player.id == you?.id || slot.player.id == model.player?.id
                let amount = board.figure(points: slot.player.points, streak: slot.player.streak)
                let emblem = RankCatalog.rank(forLevel: slot.player.level).emblem
                VStack(spacing: 4) {
                    RankEmblem(emblem: emblem, size: slot.place == 1 ? 64 : 48)
                    if own { youBadge }
                    Text(slot.player.name)
                        .font(Theme.font(13, weight: .semibold))
                        .lineLimit(2)
                        .multilineTextAlignment(.center)
                    Text("\(grouped(amount)) \(board.unit(for: amount))")
                        .font(Theme.font(11)).monospacedDigit()
                        .foregroundStyle(Theme.secondary)
                    ZStack {
                        UnevenRoundedRectangle(topLeadingRadius: 12, bottomLeadingRadius: 4, bottomTrailingRadius: 4, topTrailingRadius: 12)
                            .fill(slot.fill)
                        UnevenRoundedRectangle(topLeadingRadius: 12, bottomLeadingRadius: 4, bottomTrailingRadius: 4, topTrailingRadius: 12)
                            .strokeBorder(Theme.outline, lineWidth: 1.75)
                        Text("\(slot.place)")
                            .font(Theme.display(26))
                            .foregroundStyle(slot.ink)
                    }
                    .frame(height: slot.blockHeight)
                    .padding(.top, 4)
                }
                .frame(maxWidth: .infinity)
                .accessibilityElement(children: .combine)
            }
        }
        .padding(.top, 6)
        .accessibilityIdentifier("leadersPodium")
    }

    private func playerRow(_ player: LeaderboardPlayer, place: Int) -> some View {
        let own = player.id == you?.id || player.id == model.player?.id
        let rank = RankCatalog.rank(forLevel: player.level)
        let amount = board.figure(points: player.points, streak: player.streak)
        return HStack(spacing: 12) {
            Text("\(place)")
                .font(Theme.font(14, weight: .semibold)).monospacedDigit()
                .foregroundStyle(Theme.secondary)
                .frame(width: 26)
            RankEmblem(emblem: rank.emblem, size: 40)
            VStack(alignment: .leading, spacing: 2) {
                HStack(spacing: 6) {
                    Text(player.name)
                        .font(Theme.font(15, weight: .semibold))
                        .lineLimit(1)
                    if own { youBadge }
                }
                Text("\(rank.name), level \(grouped(player.level))")
                    .font(Theme.font(12))
                    .foregroundStyle(Theme.secondary)
                    .lineLimit(1)
            }
            Spacer(minLength: 4)
            VStack(alignment: .trailing, spacing: 1) {
                Text(grouped(amount))
                    .font(Theme.font(16, weight: .semibold)).monospacedDigit()
                Text(board.unit(for: amount))
                    .font(Theme.font(11))
                    .foregroundStyle(Theme.secondary)
            }
        }
        .padding(.horizontal, 14)
        .padding(.vertical, 10)
        .background(own ? Theme.softBlue : Color.clear)
        .accessibilityElement(children: .combine)
    }

    private var youBadge: some View {
        Text("You")
            .font(Theme.font(11, weight: .bold))
            .foregroundStyle(.white)
            .padding(.horizontal, 7)
            .padding(.vertical, 2)
            .background(Theme.cobalt, in: Capsule())
    }

    private func ownPlaceCard(players: [LeaderboardPlayer], you: OwnStanding) -> some View {
        let summary = OwnPlaceSummary.compute(board: board, players: players, you: you)
        let amount = board.figure(points: you.points, streak: you.streak)
        let emblem = RankCatalog.rank(forLevel: you.level).emblem
        return HStack(spacing: 12) {
            RankEmblem(emblem: emblem, style: .bare, size: 36)
                .padding(4)
                .background(Theme.deepBlue, in: Circle())
            VStack(alignment: .leading, spacing: 2) {
                Text(summary.title)
                    .font(Theme.display(18))
                    .foregroundStyle(.white)
                if let detail = summary.detail {
                    Text(detail)
                        .font(Theme.font(13))
                        .foregroundStyle(.white.opacity(0.88))
                        .fixedSize(horizontal: false, vertical: true)
                }
            }
            Spacer(minLength: 4)
            VStack(alignment: .trailing, spacing: 1) {
                Text(grouped(amount))
                    .font(Theme.font(17, weight: .bold)).monospacedDigit()
                    .foregroundStyle(.white)
                Text(board.unit(for: amount))
                    .font(Theme.font(11))
                    .foregroundStyle(.white.opacity(0.82))
            }
        }
        .padding(.horizontal, 14)
        .padding(.vertical, 12)
        .background(Theme.cobalt, in: RoundedRectangle(cornerRadius: 16, style: .continuous))
        .shadow(color: Theme.deepBlue, radius: 0, y: 3)
        .accessibilityElement(children: .combine)
        .accessibilityIdentifier("leadersOwnPlace")
    }

    private var scoringSection: some View {
        let rules: [(symbol: String, title: String, body: String)] = [
            ("bolt.fill", "Speed", "Solve under two minutes for extra speed bonus points."),
            ("target", "Accuracy", "Fewer wrong guesses and fewer hints keep your round score high."),
            ("flame.fill", "Streaks", "Each active streak day adds bonus points to every daily win."),
            ("chart.line.uptrend.xyaxis", "Difficulty", "Tougher daily boards award a higher difficulty bonus."),
        ]
        let columns = typeSize.isAccessibilitySize
            ? [GridItem(.flexible())]
            : [GridItem(.flexible(), spacing: 10), GridItem(.flexible(), spacing: 10)]

        return VStack(alignment: .leading, spacing: 12) {
            HStack(alignment: .firstTextBaseline) {
                SectionHeading(title: "How scoring works")
                Spacer()
                NavigationLink(value: RebuzzleRoute.medals()) {
                    HStack(spacing: 4) {
                        Text("Medals & levels")
                        Image(systemName: "chevron.right").font(.caption2.weight(.semibold))
                    }
                    .font(Theme.font(13, weight: .medium))
                    .foregroundStyle(Theme.accent)
                }
            }
            Text("Four things move your points on every solve. Levels run on XP instead.")
                .font(Theme.font(13))
                .foregroundStyle(Theme.secondary)

            LazyVGrid(columns: columns, spacing: 10) {
                ForEach(rules, id: \.title) { rule in
                    VStack(alignment: .leading, spacing: 6) {
                        Label(rule.title, systemImage: rule.symbol)
                            .font(Theme.font(14, weight: .semibold))
                        Text(rule.body)
                            .font(Theme.font(13))
                            .foregroundStyle(Theme.secondary)
                            .fixedSize(horizontal: false, vertical: true)
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .padding(14)
                    .background(Theme.panel, in: RoundedRectangle(cornerRadius: 14))
                    .overlay(RoundedRectangle(cornerRadius: 14).strokeBorder(Theme.line, lineWidth: 1))
                }
            }
        }
        .padding(.top, 8)
    }

    @MainActor private func load(for target: LeaderboardBoard) async {
        guard target == board, !Task.isCancelled else { return }
        let id = selection.begin()
        let response = try? await model.api.fetchLeaderboard(board: target)
        guard !Task.isCancelled else { return }
        selection.finish(id, with: response)
    }
}
