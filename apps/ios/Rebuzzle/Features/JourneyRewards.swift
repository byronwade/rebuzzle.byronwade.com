import SwiftUI
import RebuzzleCore

/// What the finished puzzle earned, in the server's numbers and words.
struct JourneyRewards: View {
    let game: GameSession
    @Environment(AppModel.self) private var model

    var body: some View {
        let progression = model.journeySnapshot?.progression
        let today = progression?.today(for: game.puzzleDate)
        VStack(alignment: .leading, spacing: 14) {
            // The saved copy may be a day old, so it waits for an answer that knows this puzzle.
            if let progression, today != nil || model.journeyCheckedFor == game.puzzleDate {
                RewardSummary(progression: progression, today: today)
                if let moment = HeroMoment(progression) { HeroMomentButton(moment: moment) }
                if let line = progression.welcome?.line {
                    VStack(alignment: .leading, spacing: 0) {
                        Text(line).font(Theme.font(14)).fixedSize(horizontal: false, vertical: true)
                        NavigationLink(value: RebuzzleRoute.medals()) {
                            Text("See your medals").underline().font(Theme.font(14, weight: .semibold))
                                .frame(minHeight: 44).contentShape(Rectangle())
                        }
                        .foregroundStyle(Theme.accent).accessibilityIdentifier("welcomeMedals")
                    }
                    .marksSeen(progression, on: .play)
                }
            } else if model.journeyCheckedFor == game.puzzleDate {
                Text("Today’s puzzle is in your Journey.").font(Theme.font(16, weight: .semibold))
                    .fixedSize(horizontal: false, vertical: true)
            } else if model.journeySyncError != nil, !model.journeySyncing {
                // Takes the room the reward will need, so trying again moves nothing.
                ZStack(alignment: .leading) {
                    RewardSummary(progression: nil, today: nil).hidden()
                    VStack(alignment: .leading, spacing: 12) {
                        Text("Your XP is saved, but it didn’t load.").font(Theme.font(16, weight: .semibold))
                            .fixedSize(horizontal: false, vertical: true)
                        Button("Try again") { Task { await model.refreshJourneyProgress() } }
                            .buttonStyle(CommitStyle())
                            .accessibilityIdentifier("retryRewards")
                    }
                }
            } else {
                // Redacted text wraps differently, so the words themselves set the height.
                RewardSummary(progression: nil, today: nil).hidden()
                    .overlay(alignment: .top) { RewardSummary(progression: nil, today: nil).redacted(reason: .placeholder) }
                    .clipped()
                    .accessibilityElement(children: .ignore)
                    .accessibilityLabel("Loading your XP")
                    .accessibilityIdentifier("rewardsLoading")
            }
            Button { model.selectedTab = .journey } label: {
                HStack { Text("See your Journey").multilineTextAlignment(.leading); Spacer(); Image(systemName: "arrow.right") }
                    .font(Theme.font(14, weight: .medium)).frame(minHeight: 44).contentShape(Rectangle())
            }.foregroundStyle(Theme.ink).accessibilityIdentifier("viewJourney")
        }.gameCard()
    }
}

/// Level, XP, new medals and the next one. Without a `progression` it holds their usual shape, ready to be redacted.
private struct RewardSummary: View {
    let progression: ProgressionSnapshot?
    let today: ProgressionSnapshot.Today?
    @Environment(\.dynamicTypeSize) private var typeSize

    private var xp: Int? { progression == nil ? 125 : today?.xp }
    private var lines: [(label: String, xp: Int)] {
        progression == nil ? [("Solved", 100), ("First guess", 25)] : today?.lines.map { ($0.label, $0.xp) } ?? []
    }
    private var medals: [Medal] { progression?.fresh.medals ?? [] }

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            VStack(alignment: .leading, spacing: 10) {
                level
                ProgressTrack(value: progression.map { fraction($0.xp.intoLevel, of: $0.xp.forLevel) } ?? 0)
                if !lines.isEmpty { xpLines }
            }
            .marksSeen(progression, if: progression?.fresh.levels != nil, on: .play)
            if !medals.isEmpty {
                ForEach(medals.prefix(3)) { medal in
                    MedalRow(art: MedalArt(tier: medal.tier, target: medal.target, size: 48), name: medal.name, detail: medal.detail)
                        .marksSeen(progression, on: .play)
                }
                if medals.count > 3 {
                    Text("+\(medals.count - 3) more").font(Theme.font(14, relativeTo: .subheadline)).foregroundStyle(Theme.secondary)
                }
            }
            if progression == nil {
                MedalRow(art: Circle().fill(Theme.field).frame(width: 48, height: 48), name: "Next: Month Master", detail: "3 to go. Reach a 30-day streak.")
            } else if let next = progression?.next.first {
                MedalRow(art: MedalArt(tier: next.tier, target: next.target, stage: .next(fraction(next.value, of: next.target)), size: 48),
                         name: "Next: \(next.name)", detail: "\(next.line). \(next.detail)")
            }
        }
    }

    private var level: some View {
        let layout = typeSize.isAccessibilitySize
            ? AnyLayout(VStackLayout(alignment: .leading, spacing: 8)) : AnyLayout(HStackLayout(spacing: 12))
        return layout {
            if let progression {
                RankEmblem(emblem: progression.rank.emblem, size: 46)
            } else {
                Circle().fill(Theme.field).frame(width: 46, height: 46)
            }
            VStack(alignment: .leading, spacing: 2) {
                Text("Level \(grouped(progression?.xp.level ?? 18))").font(Theme.font(17, weight: .semibold))
                    .accessibilityIdentifier("rewardLevel")
                Text(progression?.levelLine ?? "50 of 300 XP")
                    .font(Theme.font(14, relativeTo: .subheadline)).foregroundStyle(Theme.secondary)
            }
            .fixedSize(horizontal: false, vertical: true)
            .frame(maxWidth: .infinity, alignment: .leading)
            if let xp {
                Text("+\(grouped(xp)) XP").font(Theme.font(20, weight: .bold)).monospacedDigit()
                    .foregroundStyle(Theme.accent).fixedSize()
                    .accessibilityIdentifier("earnedXP")
            }
        }
    }

    /// One text, so it wraps between the lines and never inside one. The largest sizes get a line each.
    private var xpLines: some View {
        let stacked = typeSize.isAccessibilitySize
        let text = lines.enumerated().reduce(Text("")) { text, item in
            let label = stacked ? item.element.label : item.element.label.replacingOccurrences(of: " ", with: "\u{A0}")
            let gap = item.offset == 0 ? "" : stacked ? "\n" : "    "
            return Text("\(text)\(gap)\(label)\u{A0}\(Text(grouped(item.element.xp)).fontWeight(.bold).foregroundStyle(Theme.ink))")
        }
        return text.font(Theme.font(14, relativeTo: .subheadline)).foregroundStyle(Theme.secondary).lineSpacing(4)
            .fixedSize(horizontal: false, vertical: true)
            .accessibilityLabel(lines.map { "\($0.label), \(grouped($0.xp)) XP" }.joined(separator: ". "))
            .accessibilityIdentifier("earnedLines")
    }
}

extension View {
    /// With no full screen to open, news counts as seen once it is on the player's screen.
    func marksSeen(_ progression: ProgressionSnapshot?, if isNews: Bool = true, on tab: AppTab) -> some View {
        modifier(MarksSeen(evaluatedAt: isNews && progression?.fresh.hero == nil ? progression?.evaluatedAt : nil, tab: tab))
    }
}

private struct MarksSeen: ViewModifier {
    /// Nil when there is nothing here to see.
    let evaluatedAt: String?
    let tab: AppTab
    @Environment(AppModel.self) private var model
    @Environment(\.scenePhase) private var phase
    @State private var visible = false

    func body(content: Content) -> some View {
        content
            .onScrollVisibilityChange(threshold: 0.6) { visible = $0 }
            // A tab the player has left stays alive, and may still think it is on screen.
            .onChange(of: visible && phase == .active && model.selectedTab == tab ? evaluatedAt : nil, initial: true) { _, seen in
                if seen != nil { model.markProgressionSeen() }
            }
    }
}

struct DailyStreakCard: View {
    enum Context {
        case result
        case journey
    }

    let presentation: DailyStreakPresentation
    let context: Context
    @Environment(\.dynamicTypeSize) private var dynamicTypeSize

    private var identifier: String {
        switch context {
        case .result: "dailyStreakCard"
        case .journey: "journeyDailyStreak"
        }
    }

    private var headline: String {
        switch presentation.message {
        case .syncing: return "Syncing your streak"
        case .unavailable: return "Streak is taking a moment"
        case .firstStep: return "Every run starts somewhere"
        case .active: return "Your daily rhythm"
        case .solved:
            return presentation.current == 1 ? "Day one, solved." : "Aha, you solved today."
        case .held: return "Your streak is safe for today."
        case let .milestone(days): return "Aha, \(days) days running."
        }
    }

    private var detail: String {
        switch presentation.message {
        case .syncing: return "Your result is ready while Journey catches up."
        case .unavailable: return "Your streak will show after its next sync."
        case .firstStep: return "One solve puts your first day on the board."
        case .active: return "One puzzle at a time. Your next connection is yours to find."
        case .solved:
            guard let current = presentation.current else { return "Your daily puzzle is complete." }
            return current == 1 ? "Your first day is on the board." : "\(current) days in a row. Nicely done."
        case .held: return "A tricky puzzle can still be a good day. Tomorrow brings a new connection."
        case let .milestone(days): return "A new mark in your puzzle journey: \(days) days."
        }
    }

    private var ringProgress: Double {
        guard let current = presentation.current else { return 0 }
        guard let nextMilestone = presentation.nextMilestone else { return 1 }
        return min(1, Double(current) / Double(nextMilestone))
    }

    private var currentCountText: String {
        presentation.current.map(String.init) ?? "—"
    }

    private var accessibilitySummary: String {
        var parts = ["Daily streak", headline, detail]
        if let current = presentation.current {
            parts.append("Current streak: \(dayCount(current))")
        }
        if let best = presentation.best {
            parts.append("Best streak: \(dayCount(best))")
        }
        if let target = presentation.nextMilestone, let current = presentation.current {
            let remaining = max(0, target - current)
            parts.append("\(remaining) \(remaining == 1 ? "day" : "days") left to the \(target)-day mark")
        }
        return parts.joined(separator: " ")
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 18) {
            header
            if presentation.current != nil || presentation.best != nil {
                milestoneFooter
            }
        }
        .padding(20)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Theme.panel, in: RoundedRectangle(cornerRadius: 18))
        .overlay {
            RoundedRectangle(cornerRadius: 18)
                .strokeBorder(Theme.reward.opacity(isMilestone ? 0.48 : 0.24), lineWidth: 1)
        }
        .overlay(alignment: .topTrailing) {
            Circle()
                .fill(Theme.reward.opacity(0.08))
                .frame(width: 96, height: 96)
                .blur(radius: 20)
                .offset(x: 16, y: -18)
                .accessibilityHidden(true)
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(accessibilitySummary)
        .accessibilityIdentifier(identifier)
    }

    private var header: some View {
        let layout = dynamicTypeSize.isAccessibilitySize
            ? AnyLayout(VStackLayout(alignment: .leading, spacing: 16))
            : AnyLayout(HStackLayout(alignment: .center, spacing: 16))
        return layout {
            medallion
            VStack(alignment: .leading, spacing: 7) {
                HStack(spacing: 8) {
                    Text("DAILY STREAK")
                        .font(Theme.font(11, weight: .semibold, relativeTo: .caption))
                        .tracking(1.1)
                        .foregroundStyle(Theme.secondary)
                    if isMilestone {
                        Text("MILESTONE")
                            .font(Theme.font(9, weight: .bold, relativeTo: .caption2))
                            .tracking(0.7)
                            .foregroundStyle(Theme.reward)
                            .padding(.horizontal, 8)
                            .padding(.vertical, 4)
                            .background(Theme.reward.opacity(0.12), in: Capsule())
                    }
                }
                Text(headline)
                    .font(Theme.font(19, weight: .semibold, relativeTo: .title3))
                    .fixedSize(horizontal: false, vertical: true)
                Text(detail)
                    .font(Theme.font(14, relativeTo: .body))
                    .foregroundStyle(Theme.secondary)
                    .fixedSize(horizontal: false, vertical: true)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        }
    }

    private var medallion: some View {
        ZStack {
            Circle().stroke(Theme.reward.opacity(0.16), lineWidth: 5)
            Circle()
                .trim(from: 0, to: ringProgress)
                .stroke(Theme.reward, style: StrokeStyle(lineWidth: 5, lineCap: .round))
                .rotationEffect(.degrees(-90))
            VStack(spacing: -3) {
                Text(currentCountText)
                    .font(Theme.display(29))
                    .monospacedDigit()
                    .lineLimit(1)
                    .minimumScaleFactor(0.5)
                    .foregroundStyle(Theme.ink)
                if let current = presentation.current, !dynamicTypeSize.isAccessibilitySize {
                    Text(current == 1 ? "DAY" : "DAYS")
                        .font(Theme.font(8, weight: .bold, relativeTo: .caption2))
                        .tracking(0.7)
                        .foregroundStyle(Theme.secondary)
                }
            }
            .padding(7)
            Image(systemName: isMilestone ? "sparkle" : "circle.fill")
                .font(.system(size: isMilestone ? 12 : 5, weight: .bold))
                .foregroundStyle(Theme.reward)
                .offset(x: 27, y: -25)
                .accessibilityHidden(true)
        }
        .frame(width: 68, height: 68)
        .accessibilityHidden(true)
    }

    private var milestoneFooter: some View {
        let layout = dynamicTypeSize.isAccessibilitySize
            ? AnyLayout(VStackLayout(alignment: .leading, spacing: 14))
            : AnyLayout(HStackLayout(alignment: .center, spacing: 20))
        return layout {
            if let best = presentation.best {
                VStack(alignment: .leading, spacing: 4) {
                    Text("BEST RUN")
                        .font(Theme.font(10, weight: .semibold, relativeTo: .caption))
                        .tracking(0.8)
                        .foregroundStyle(Theme.secondary)
                    Text(dayCount(best))
                        .font(Theme.font(17, weight: .semibold, relativeTo: .headline))
                        .monospacedDigit()
                        .accessibilityHidden(true)
                }
            }
            if let target = presentation.nextMilestone, let current = presentation.current {
                VStack(alignment: .leading, spacing: 6) {
                    HStack {
                        Text("NEXT MARK")
                            .font(Theme.font(10, weight: .semibold, relativeTo: .caption))
                            .tracking(0.8)
                            .foregroundStyle(Theme.secondary)
                        Spacer(minLength: 8)
                        let remaining = max(0, target - current)
                        Text("\(remaining) \(remaining == 1 ? "day" : "days") left")
                            .font(Theme.font(12, weight: .semibold, relativeTo: .caption))
                            .monospacedDigit()
                            .foregroundStyle(Theme.reward)
                    }
                    ProgressView(value: Double(current), total: Double(target))
                        .tint(Theme.reward)
                        .accessibilityHidden(true)
                }
                .frame(maxWidth: .infinity)
            }
        }
        .padding(.top, 2)
        .overlay(alignment: .top) {
            Rectangle().fill(Theme.secondary.opacity(0.16)).frame(height: 1)
        }
    }

    private var isMilestone: Bool {
        if case .milestone = presentation.message { true } else { false }
    }

    private func dayCount(_ value: Int) -> String {
        "\(value) \(value == 1 ? "day" : "days")"
    }
}
