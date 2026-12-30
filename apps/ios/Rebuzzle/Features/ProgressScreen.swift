import SwiftUI
import RebuzzleCore

struct ProgressViewScreen: View {
    @Environment(AppModel.self) private var model
    @Environment(\.dynamicTypeSize) private var dynamicTypeSize
    @State private var trackRecord: TrackRecordResponse?
    private var progress: JourneyProgress? {
        guard let summary = model.journeySnapshot?.summary else { return nil }
        return JourneyProgress(summary: summary)
    }

    var body: some View {
        Page {
            if progress != nil, model.journeySyncError != nil { saved }
            if let progression = model.journeySnapshot?.progression {
                medals(progression)
            } else if let progress {
                VStack(alignment: .leading, spacing: 6) {
                    Text("Level \(progress.level)").font(Theme.display(30)).accessibilityIdentifier("journeyLevel")
                    Text("\(grouped(progress.totalXP)) XP earned").font(Theme.font(14)).foregroundStyle(Theme.secondary)
                        .accessibilityIdentifier("journeyXP")
                }.gameCard()
            } else {
                JourneyUnavailable()
            }
            DailyStreakCard(presentation: .journey(stats: model.stats), context: .journey)
            NavigationLink(value: RebuzzleRoute.journal) {
                HStack(spacing: 12) {
                    Image(systemName: "book.closed").font(.system(size: 22)).foregroundStyle(Theme.reward)
                    VStack(alignment: .leading, spacing: 4) {
                        Text("Your aha collection").font(Theme.font(16, weight: .medium))
                        Text("Revisit the connections you’ve made.").font(Theme.font(13)).foregroundStyle(Theme.secondary)
                    }
                    Spacer(minLength: 0)
                    Image(systemName: "chevron.right").font(.system(size: 12, weight: .semibold))
                }.foregroundStyle(Theme.ink).multilineTextAlignment(.leading).frame(minHeight: 56)
            }.accessibilityIdentifier("openJournal")
            NavigationLink(value: RebuzzleRoute.archive) {
                HStack(spacing: 12) {
                    Image(systemName: "archivebox").font(.system(size: 21)).foregroundStyle(Theme.accent)
                    VStack(alignment: .leading, spacing: 4) {
                        Text("Puzzle archive").font(Theme.font(16, weight: .medium))
                        Text("Unscored three-guess practice on past daily boards.").font(Theme.font(13)).foregroundStyle(Theme.secondary)
                    }
                    Spacer(minLength: 0)
                    Image(systemName: "chevron.right").font(.system(size: 12, weight: .semibold))
                }.foregroundStyle(Theme.ink).multilineTextAlignment(.leading).frame(minHeight: 56)
            }.accessibilityIdentifier("openArchive")
            if let progress, let summary = model.journeySnapshot?.summary {
                weeklyChallenge(progress)
                // An older server has the four badges and no medals.
                if model.journeySnapshot?.progression == nil { badgeCollection(progress) }
                VStack(alignment: .leading, spacing: 16) {
                    Text("Your story so far").font(Theme.font(20, weight: .medium))
                    let layout = dynamicTypeSize.isAccessibilitySize ? AnyLayout(VStackLayout(alignment: .leading, spacing: 16)) : AnyLayout(HStackLayout(spacing: 16))
                    layout {
                        metric("\(summary.finishes)", "Finished")
                        metric("\(summary.solves)", "Solved")
                        metric("\(summary.firstGuessSolves)", "First guess")
                    }
                }
            }
            solvingPatternsSection
            if let trackRecord {
                trackRecordSection(trackRecord)
            }
            if !model.effectiveHasPlus {
                NavigationLink(value: RebuzzleRoute.plus(source: .journeyInsights)) {
                    HStack {
                        VStack(alignment: .leading, spacing: 6) {
                            Text("See your solving patterns").font(Theme.font(16, weight: .medium))
                            Text("Full puzzle archive and synced journal with Plus").font(Theme.font(13)).foregroundStyle(Theme.secondary)
                        }
                        Spacer()
                        Image(systemName: "arrow.up.right")
                    }
                    .foregroundStyle(Theme.ink)
                    .padding(.vertical, 8)
                }
            }
            Text(model.player?.guest == true
                 ? "Journey progress belongs to this guest profile. Create an account to carry it to another device; guest journal notes can sync after an upgrade with Plus."
                 : "Journey progress syncs with your account. With Plus, your journal notes sync across devices and remain available offline.")
                .font(Theme.font(12)).foregroundStyle(Theme.secondary)
            if model.journeySnapshot?.progression == nil {
                DisclosureGroup("How do I earn XP?") {
                    Text("Finish a puzzle: 25 XP. Solve it: +75. Solve on your first guess: +25. Solve without hints: +25. Finish on three different puzzle days in a Monday–Sunday week: +50 XP. Each level takes 300 XP. Revealing the answer still counts toward your weekly challenge.")
                        .font(Theme.font(14)).foregroundStyle(Theme.secondary).padding(.top, 8)
                }.font(Theme.font(14)).tint(Theme.ink)
            }
        }.toolbar(.hidden, for: .navigationBar)
        .safeAreaInset(edge: .top, spacing: 0) { GameHeader(title: "Journey") }
        .task(id: model.player?.id) {
            await loadTrackRecord()
        }
        .refreshable {
            await model.refreshJourneyProgress()
            await model.refreshStreakProgress()
            await loadTrackRecord()
        }
    }

    private var solvingPatternsSection: some View {
        let serverBuckets = model.stats?.guessDistribution ?? []
        let bucketCounts: [Int] = (1...3).map { count in
            let serverVal = serverBuckets.indices.contains(count - 1) ? serverBuckets[count - 1] : 0
            let localVal = model.journal.entries.filter { $0.won && $0.attempts == count }.count
            return max(serverVal, localVal)
        }
        let maxCount = max(1, bucketCounts.max() ?? 1)
        let totalSolved = max(model.journeySnapshot?.summary?.solves ?? 0, model.stats?.wins ?? model.journal.wins)
        let totalFinished = max(model.journeySnapshot?.summary?.finishes ?? 0, model.stats?.totalGames ?? model.journal.entries.count)
        let rate = totalFinished > 0 ? Int((Double(totalSolved) / Double(totalFinished) * 100).rounded()) : 0
        let unassisted = max(
            model.journeySnapshot?.summary?.unassistedSolves ?? 0,
            model.journal.entries.filter { $0.won && $0.hintsUsed == 0 }.count
        )

        return VStack(alignment: .leading, spacing: 14) {
            Text("How you find the answer").font(Theme.font(20, weight: .medium))
            ForEach(1...3, id: \.self) { count in
                let wins = bucketCounts[count - 1]
                HStack(spacing: 10) {
                    Text("\(count)").monospacedDigit().frame(minWidth: 20, alignment: .leading)
                    GeometryReader { geo in
                        ZStack(alignment: .leading) {
                            Capsule().fill(Theme.field)
                            if wins > 0 {
                                Capsule().fill(Theme.ink)
                                    .frame(width: max(8, geo.size.width * CGFloat(wins) / CGFloat(maxCount)))
                            }
                        }
                    }.frame(height: 10)
                    Text("\(wins)").monospacedDigit().frame(width: 28, alignment: .trailing)
                }
                .font(Theme.font(13))
                .accessibilityElement(children: .ignore)
                .accessibilityLabel("\(wins) puzzles solved in \(count) \(count == 1 ? "guess" : "guesses")")
            }
            let insightsLayout = dynamicTypeSize.isAccessibilitySize
                ? AnyLayout(VStackLayout(alignment: .leading, spacing: 16))
                : AnyLayout(HStackLayout(alignment: .top, spacing: 16))
            insightsLayout {
                metric("\(rate)%", "Solve rate")
                metric("\(unassisted)", "Without hints")
            }
        }
        .panel()
        .accessibilityIdentifier("journeyGuessDistribution")
    }

    private func trackRecordSection(_ record: TrackRecordResponse) -> some View {
        let recent = Array(record.days.suffix(84))
        return VStack(alignment: .leading, spacing: 12) {
            HStack(alignment: .firstTextBaseline) {
                Text("Track record").font(Theme.font(18, weight: .semibold))
                Spacer()
                Text("Last 12 months").font(Theme.font(12)).foregroundStyle(Theme.secondary)
            }
            LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 4), count: 14), spacing: 4) {
                ForEach(recent) { day in
                    RoundedRectangle(cornerRadius: 2.5)
                        .fill(trackColor(for: day.status))
                        .frame(height: 12)
                        .overlay(
                            RoundedRectangle(cornerRadius: 2.5)
                                .strokeBorder(day.status == "pending" ? Theme.ink : Theme.line.opacity(0.6), lineWidth: 0.75)
                        )
                        .accessibilityHidden(true)
                }
            }
            HStack(spacing: 16) {
                Label("\(grouped(record.totals.solved)) solved", systemImage: "checkmark.circle.fill")
                    .foregroundStyle(Theme.success)
                Label("\(grouped(record.totals.failed)) missed connection", systemImage: "xmark.circle")
                    .foregroundStyle(Theme.error)
                Label("\(grouped(record.totals.missed)) skipped", systemImage: "circle")
                    .foregroundStyle(Theme.secondary)
            }
            .font(Theme.font(12, weight: .medium))
            .lineLimit(1)
            .minimumScaleFactor(0.75)
        }
        .panel()
        .accessibilityElement(children: .combine)
        .accessibilityIdentifier("journeyTrackRecord")
    }

    private func trackColor(for status: String) -> Color {
        switch status {
        case "solved": Theme.success
        case "failed": Theme.error.opacity(0.8)
        case "missed", "pending": Theme.field
        default: Color.clear
        }
    }

    @MainActor private func loadTrackRecord() async {
        guard model.player != nil else { trackRecord = nil; return }
        trackRecord = try? await model.api.fetchTrackRecord()
    }
    /// Older numbers are on show because the refresh failed.
    private var saved: some View {
        let layout = dynamicTypeSize.isAccessibilitySize
            ? AnyLayout(VStackLayout(alignment: .leading, spacing: 4)) : AnyLayout(HStackLayout(spacing: 12))
        return layout {
            Notice(message: "This is your last saved Journey.").frame(maxWidth: .infinity, alignment: .leading)
            Button { Task { await model.refreshJourneyProgress() } } label: {
                Text("Try again").underline().font(Theme.font(14, weight: .semibold)).frame(minHeight: 44).contentShape(Rectangle())
            }
            .foregroundStyle(Theme.accent).disabled(model.journeySyncing)
            .accessibilityIdentifier("retryJourneySync")
        }
    }
    @ViewBuilder private func medals(_ progression: ProgressionSnapshot) -> some View {
        VStack(alignment: .leading, spacing: 16) {
            RankCard(progression: progression)
            if let line = progression.welcome?.line {
                Text(line).font(Theme.font(15)).fixedSize(horizontal: false, vertical: true)
                    .marksSeen(progression, on: .journey)
            }
        }
        if !progression.next.isEmpty {
            VStack(alignment: .leading, spacing: 12) {
                SectionHeading(title: "Closest medals")
                VStack(spacing: 12) {
                    ForEach(progression.next) { goal in
                        if goal.id != progression.next.first?.id { Divider() }
                        NavigationLink(value: RebuzzleRoute.medals(ladder: goal.ladderId)) {
                            MedalRow(art: MedalArt(tier: goal.tier, target: goal.target, stage: .next(fraction(goal.value, of: goal.target)), size: 48),
                                     name: goal.name, detail: goal.detail, value: goal.line)
                                .contentShape(Rectangle())
                        }
                        .buttonStyle(.plain).accessibilityIdentifier("closestMedal")
                    }
                }.panel()
            }
        }
        VStack(spacing: 0) {
            row("All medals", value: "\(grouped(progression.counts.earned)) of \(grouped(progression.counts.total))", route: .medals())
                .accessibilityIdentifier("openMedals")
            Divider()
            row("Ranks and how XP works", route: .ranks).accessibilityIdentifier("openRanks")
        }
        .padding(.horizontal, 16).padding(.vertical, 4)
        .background(Theme.panel, in: RoundedRectangle(cornerRadius: 14))
    }
    private func row(_ title: String, value: String? = nil, route: RebuzzleRoute) -> some View {
        NavigationLink(value: route) {
            HStack(spacing: 12) {
                let layout = dynamicTypeSize.isAccessibilitySize
                    ? AnyLayout(VStackLayout(alignment: .leading, spacing: 4)) : AnyLayout(HStackLayout(spacing: 12))
                layout {
                    Text(title).font(Theme.font(16, weight: .medium)).frame(maxWidth: .infinity, alignment: .leading)
                    if let value { Text(value).font(Theme.font(14, relativeTo: .subheadline)).monospacedDigit().foregroundStyle(Theme.secondary) }
                }
                .multilineTextAlignment(.leading).fixedSize(horizontal: false, vertical: true)
                Image(systemName: "chevron.right").font(.system(size: 12, weight: .semibold)).foregroundStyle(Theme.secondary)
                    .accessibilityHidden(true)
            }
            .padding(.vertical, 8).frame(minHeight: 52).contentShape(Rectangle())
        }.buttonStyle(.plain)
    }
    private func weeklyChallenge(_ progress: JourneyProgress) -> some View {
        VStack(alignment: .leading, spacing: 20) {
            HStack {
                Eyebrow(text: "THE WEEKLY TRAIL")
                Spacer()
                Text("\(min(progress.weeklyDays, 3))/3")
                    .font(Theme.font(13, weight: .semibold)).monospacedDigit()
            }
            if let snapshot = model.journeySnapshot {
                Text("Week of \(shortDate(snapshot.currentWeekStart)) – \(shortDate(snapshot.currentWeekEnd))")
                    .font(Theme.font(12)).foregroundStyle(Theme.secondary)
            }
            Text(progress.weeklyDays >= 3 ? "Three days.\nLook at you." : "A little further\nevery day.")
                .font(Theme.display(30)).tracking(-0.8).fixedSize(horizontal: false, vertical: true)
            if let reward = model.journeySnapshot?.weeklyTrailReward {
                Text(reward.earned
                     ? "+\(reward.bonusXP) XP earned this week"
                     : "Finish 3 puzzle days this week to earn +\(reward.bonusXP) XP.")
                    .font(Theme.font(14, weight: .semibold))
                    .foregroundStyle(reward.earned ? Theme.reward : Theme.secondary)
                    .accessibilityIdentifier("weeklyTrailReward")
            } else {
                Text("Finish a puzzle on three days this week.")
                    .font(Theme.font(14)).foregroundStyle(Theme.secondary)
            }
            HStack(spacing: 0) {
                ForEach(0..<3) { day in
                    let completed = day < progress.weeklyDays
                    let current = day == progress.weeklyDays
                    VStack(spacing: 8) {
                        Image(systemName: completed ? "checkmark" : current ? "flag.fill" : "flag")
                            .font(.system(size: 22, weight: .semibold))
                            .foregroundStyle(completed ? Theme.panel : current ? Theme.accent : Theme.secondary)
                            .frame(width: 56, height: 56)
                            .background(completed ? Theme.success : Theme.field, in: Circle())
                            .overlay(Circle().strokeBorder(current ? Theme.accent : .clear, lineWidth: 2))
                        Text("Day \(day + 1)").font(Theme.font(12, weight: .medium))
                    }.frame(maxWidth: .infinity)
                    if day < 2 {
                        Rectangle().fill(day < progress.weeklyDays - 1 ? Theme.success : Theme.secondary.opacity(0.25))
                            .frame(maxWidth: 28).frame(height: 2).padding(.bottom, 24)
                    }
                }
            }.accessibilityElement(children: .ignore)
                .accessibilityIdentifier("weeklyTrailProgress")
                .accessibilityLabel(weeklyTrailAccessibilityLabel(progress))
            if model.game?.gameOver != true {
                Button { model.selectedTab = .play } label: { Label("Play today’s puzzle", systemImage: "arrow.right") }
                    .buttonStyle(CommitStyle())
            } else {
                Label(progress.weeklyDays >= 3 ? "Trail complete. Every extra day is a bonus." : "Today counts. See you at the next stop.", systemImage: "checkmark.circle")
                    .font(Theme.font(13)).foregroundStyle(Theme.secondary)
                    .fixedSize(horizontal: false, vertical: true)
            }
        }.padding(24).background(Theme.panel, in: RoundedRectangle(cornerRadius: 14))
    }
    private func weeklyTrailAccessibilityLabel(_ progress: JourneyProgress) -> String {
        let days = "\(min(progress.weeklyDays, 3)) of 3 days completed this week"
        guard let reward = model.journeySnapshot?.weeklyTrailReward else { return days }
        return days + ", \(reward.bonusXP) XP reward \(reward.earned ? "earned" : "available")"
    }
    private func badgeCollection(_ progress: JourneyProgress) -> some View {
        VStack(alignment: .leading, spacing: 16) {
            HStack(alignment: .firstTextBaseline) {
                Text("The trophy shelf").font(Theme.display(24))
                Spacer()
                Text("\(progress.badges.filter(\.earned).count)/4")
                    .font(Theme.font(13)).foregroundStyle(Theme.secondary)
            }
            LazyVGrid(columns: dynamicTypeSize.isAccessibilitySize ? [GridItem(.flexible())] : [GridItem(.flexible()), GridItem(.flexible())], alignment: .leading, spacing: 12) {
                ForEach(progress.badges) { badge in
                    VStack(alignment: .leading, spacing: 12) {
                        HStack {
                            Image(systemName: badge.symbol)
                                .font(.system(size: 28, weight: .medium))
                                .foregroundStyle(badge.earned ? Theme.reward : Theme.secondary)
                                .frame(height: 40).accessibilityHidden(true)
                            Spacer()
                            Image(systemName: badge.earned ? "checkmark.seal.fill" : "lock")
                                .font(.system(size: 12)).foregroundStyle(badge.earned ? Theme.reward : Theme.secondary)
                                .accessibilityHidden(true)
                        }
                        Text(badge.title).font(Theme.font(16, weight: .semibold))
                            .fixedSize(horizontal: false, vertical: true)
                        Text(badge.detail).font(Theme.font(12)).foregroundStyle(Theme.secondary)
                            .fixedSize(horizontal: false, vertical: true)
                        Spacer(minLength: 0)
                        Text(badge.earned ? "Collected" : "\(badge.progress) of \(badge.goal)")
                            .font(Theme.font(12, weight: .semibold))
                            .foregroundStyle(badge.earned ? Theme.reward : Theme.secondary)
                        ProgressView(value: Double(min(badge.progress, badge.goal)), total: Double(max(1, badge.goal)))
                            .tint(badge.earned ? Theme.reward : Theme.secondary).accessibilityHidden(true)
                    }.frame(maxWidth: .infinity, minHeight: dynamicTypeSize.isAccessibilitySize ? 0 : 185, alignment: .leading)
                        .padding(16).background(Theme.panel, in: RoundedRectangle(cornerRadius: 14))
                        .accessibilityElement(children: .combine)
                }
            }
        }
    }
    private func metric(_ value: String, _ label: String) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            Text(value).font(Theme.font(28, weight: .medium, relativeTo: .title)).monospacedDigit()
            Text(label).font(Theme.font(13)).foregroundStyle(Theme.secondary)
        }.frame(maxWidth: .infinity, alignment: .leading)
    }
    private func shortDate(_ puzzleDate: String) -> String {
        let parser = DateFormatter()
        parser.calendar = Calendar(identifier: .gregorian)
        parser.timeZone = TimeZone(secondsFromGMT: 0)
        parser.locale = Locale(identifier: "en_US_POSIX")
        parser.dateFormat = "yyyy-MM-dd"
        guard let date = parser.date(from: puzzleDate) else { return puzzleDate }
        let formatter = DateFormatter()
        formatter.locale = .current
        formatter.timeZone = TimeZone(secondsFromGMT: 0)
        formatter.dateFormat = "MMM d"
        return formatter.string(from: date)
    }
}

/// The rank, the level and how far to the next one. Without a `progression` it holds their shape while they load.
struct RankCard: View {
    let progression: ProgressionSnapshot?
    @Environment(\.dynamicTypeSize) private var typeSize

    var body: some View {
        let layout = typeSize.isAccessibilitySize
            ? AnyLayout(VStackLayout(alignment: .leading, spacing: 16)) : AnyLayout(HStackLayout(spacing: 16))
        layout {
            if let progression {
                RankEmblem(emblem: progression.rank.emblem, size: 84)
            } else {
                Circle().fill(Theme.field).frame(width: 84, height: 84)
            }
            VStack(alignment: .leading, spacing: 6) {
                Text(progression?.rank.name ?? "Code cracker").font(Theme.display(26)).tracking(-0.5)
                    .accessibilityAddTraits(.isHeader).accessibilityIdentifier("rankName")
                Text("Level \(grouped(progression?.xp.level ?? 18))").font(Theme.font(15, weight: .semibold))
                    .accessibilityIdentifier("journeyLevel")
                ProgressTrack(value: progression.map { fraction($0.xp.intoLevel, of: $0.xp.forLevel) } ?? 0).padding(.vertical, 2)
                Group {
                    Text(progression?.xp.line ?? "50 of 300 XP").monospacedDigit()
                    Text(progression?.rank.nextLine ?? "Word alchemist is next, at level 27.")
                }.font(Theme.font(14, relativeTo: .subheadline)).foregroundStyle(Theme.secondary)
            }
            .fixedSize(horizontal: false, vertical: true)
            .frame(maxWidth: .infinity, alignment: .leading)
        }.gameCard()
    }
}

/// Stands in wherever the Journey hasn't arrived: its shape while it loads, then what happened and a way to try again.
struct JourneyUnavailable: View {
    @Environment(AppModel.self) private var model
    private var loading: Bool { (model.journeySyncing || model.busy) && model.journeySnapshot == nil }

    var body: some View {
        if loading {
            RankCard(progression: nil)
                .redacted(reason: .placeholder)
                .accessibilityElement(children: .ignore)
                .accessibilityLabel("Loading your Journey")
        } else {
            VStack(alignment: .leading, spacing: 12) {
                Text(journeyStatusTitle).font(Theme.display(26)).fixedSize(horizontal: false, vertical: true)
                Text(journeyStatusMessage)
                    .font(Theme.font(14)).foregroundStyle(Theme.secondary)
                    .fixedSize(horizontal: false, vertical: true)
                Button("Try again") {
                    Task { if model.player == nil { await model.load() } else { await model.refreshJourneyProgress() } }
                }
                .buttonStyle(CommitStyle()).disabled(model.journeySyncing)
                .accessibilityIdentifier("retryJourneySync")
            }.gameCard()
                .accessibilityIdentifier("journeyUnavailable")
        }
    }
    private var journeyStatusTitle: String {
        switch model.journeySnapshot?.backfill.status {
        case .notStarted, .inProgress: "Bringing your Journey together"
        case .failed: "Journey sync needs a retry"
        case .complete: "Journey is offline"
        case nil: model.journeySyncError == nil ? "Syncing your Journey" : "Journey unavailable"
        }
    }
    private var journeyStatusMessage: String {
        if model.journeySnapshot?.backfill.status == .notStarted || model.journeySnapshot?.backfill.status == .inProgress {
            return "We’re bringing your past puzzles into Journey. Your daily puzzle is ready either way."
        }
        if model.journeySyncError != nil {
            return "Your daily puzzle and private notes are still here. Journey will refresh when you’re back online."
        }
        return "Your Journey will appear here when progress finishes syncing."
    }
}
