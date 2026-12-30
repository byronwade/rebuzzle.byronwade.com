import SwiftUI
import RebuzzleCore

/// Every rank, and where XP comes from.
struct RanksView: View {
    @Environment(AppModel.self) private var model
    @Environment(\.dynamicTypeSize) private var typeSize

    var body: some View {
        Page {
            if let progression = model.journeySnapshot?.progression {
                VStack(spacing: 4) {
                    ForEach(progression.ranks, id: \.index) { rank in
                        let current = rank.index == progression.rank.index
                        MedalRow(art: RankEmblem(emblem: rank.emblem, style: rank.index <= progression.rank.index ? .disc : .notReached, size: 48),
                                 name: rank.name, detail: "Level \(grouped(rank.level))", value: current ? "You’re here" : nil)
                            .padding(8)
                            .background(current ? Theme.softBlue : .clear, in: RoundedRectangle(cornerRadius: 12))
                            .accessibilityIdentifier(current ? "currentRank" : "rank")
                    }
                }
                .padding(8).background(Theme.panel, in: RoundedRectangle(cornerRadius: 14))
                VStack(alignment: .leading, spacing: 12) {
                    SectionHeading(title: "How you earn XP")
                    VStack(alignment: .leading, spacing: 12) {
                        ForEach(progression.xpRules) { rule in
                            let layout = typeSize.isAccessibilitySize
                                ? AnyLayout(VStackLayout(alignment: .leading, spacing: 2))
                                : AnyLayout(HStackLayout(alignment: .firstTextBaseline, spacing: 12))
                            layout {
                                Text(rule.label).font(Theme.font(15)).frame(maxWidth: .infinity, alignment: .leading)
                                Text("+\(grouped(rule.xp)) XP").font(Theme.font(15, weight: .semibold)).monospacedDigit()
                            }
                            .fixedSize(horizontal: false, vertical: true)
                            .accessibilityElement(children: .combine)
                        }
                    }.panel()
                    if let line = progression.medalXPLine {
                        Text(line).font(Theme.font(14, relativeTo: .subheadline)).foregroundStyle(Theme.secondary)
                            .fixedSize(horizontal: false, vertical: true)
                    }
                }
            } else {
                JourneyUnavailable()
            }
        }
        .navigationTitle("Ranks").navigationBarTitleDisplayMode(.inline)
    }
}
