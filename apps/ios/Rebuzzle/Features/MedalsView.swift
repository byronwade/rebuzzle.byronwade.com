import SwiftUI
import RebuzzleCore

/// Every medal, its exact rule and how far along it is.
struct MedalsView: View {
    /// The group of medals to open at.
    var ladder: String?
    @Environment(AppModel.self) private var model
    /// The medal picked on each ladder.
    @State private var picked: [String: String] = [:]
    @State private var scrollOffsetY: CGFloat = 0

    var body: some View {
        ScrollViewReader { proxy in
            ScrollView {
                VStack(alignment: .leading, spacing: 16) {
                    if let progression = model.journeySnapshot?.progression {
                        sections(progression)
                    } else {
                        JourneyUnavailable()
                    }
                }
                .padding(.horizontal, 24).padding(.vertical, 20)
                .frame(maxWidth: 600).frame(maxWidth: .infinity)
            }
            // Off the edge, the list ends at the bar. Under it, the dark panel turns the title white and hides the clock.
            .padding(.top, 1)
            .onScrollGeometryChange(for: CGFloat.self) {
                $0.contentOffset.y
            } action: { _, offsetY in
                scrollOffsetY = offsetY
            }
            .task(id: ladder) {
                guard let ladder,
                      let groups = model.journeySnapshot?.progression?.groups,
                      groups.contains(where: { $0.ladders.contains { $0.id == ladder } }) else {
                    return
                }
                let isFirst = groups.first?.ladders.first?.id == ladder
                for attempt in 0..<15 where !Task.isCancelled {
                    if attempt > 0 {
                        try? await Task.sleep(for: .milliseconds(50))
                    } else {
                        await Task.yield()
                    }
                    var transaction = Transaction()
                    transaction.disablesAnimations = true
                    withTransaction(transaction) {
                        proxy.scrollTo(ladder, anchor: .top)
                    }
                    await Task.yield()
                    if isFirst || scrollOffsetY > 20 {
                        return
                    }
                }
            }
        }
        .background(Theme.canvas).foregroundStyle(Theme.ink)
        .navigationTitle("Medals").navigationBarTitleDisplayMode(.inline)
    }

    @ViewBuilder private func sections(_ progression: ProgressionSnapshot) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            Text("\(grouped(progression.counts.earned)) of \(grouped(progression.counts.total)) medals")
                .font(Theme.display(26)).accessibilityIdentifier("medalCount")
            if let extras = progression.extraMedalsLine {
                Text(extras).font(Theme.font(15)).foregroundStyle(Theme.secondary)
            }
        }.fixedSize(horizontal: false, vertical: true)
        ForEach(progression.groups, id: \.name) { group in
            SectionHeading(title: group.name).padding(.top, 12)
            ForEach(group.ladders) { item in
                LadderCard(ladder: item, picked: $picked[item.id]).id(item.id)
            }
        }
        hidden(progression.hidden)
        if !progression.impossible.isEmpty {
            SectionHeading(title: "Nearly impossible").padding(.top, 12)
            impossible(progression.impossible)
        }
        if !progression.retired.isEmpty {
            SectionHeading(title: "Medals you can no longer earn").padding(.top, 12)
            VStack(alignment: .leading, spacing: 12) {
                ForEach(progression.retired) { medal in
                    VStack(alignment: .leading, spacing: 2) {
                        Text(medal.name).font(Theme.font(16, weight: .semibold))
                        if let earned = earnedLine(medal.earnedAt) {
                            Text(earned).font(Theme.font(14, relativeTo: .subheadline)).foregroundStyle(Theme.secondary)
                        }
                    }
                    .fixedSize(horizontal: false, vertical: true)
                    .accessibilityElement(children: .combine)
                }
            }.panel()
        }
    }

    @ViewBuilder private func hidden(_ hidden: ProgressionSnapshot.Hidden) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            SectionHeading(title: "Hidden")
            Text("\(grouped(hidden.medals.count)) of \(grouped(hidden.total)) found")
                .font(Theme.font(14, relativeTo: .subheadline)).monospacedDigit().foregroundStyle(Theme.secondary)
        }.padding(.top, 12)
        VStack(alignment: .leading, spacing: 12) {
            ForEach(hidden.medals) { medal in
                MedalRow(art: MedalArt(tier: .hidden, target: medal.target, size: 48), name: medal.name, detail: medal.detail)
            }
            ForEach(hidden.riddles, id: \.self) { riddle in
                HStack(spacing: 12) {
                    MedalArt(tier: .hidden, target: 1, stage: .toCome, size: 48)
                    Text(riddle).font(Theme.font(15)).foregroundStyle(Theme.secondary)
                        .fixedSize(horizontal: false, vertical: true)
                }
                .accessibilityElement(children: .ignore)
                .accessibilityLabel("Not found yet: \(riddle)")
            }
        }.panel()
    }

    private func impossible(_ medals: [ImpossibleMedal]) -> some View {
        let shape = RoundedRectangle(cornerRadius: 20)
        return VStack(alignment: .leading, spacing: 16) {
            Text("Real rules, very long odds. They sit outside your medal count, so nobody needs one.")
                .font(Theme.font(14, relativeTo: .subheadline)).foregroundStyle(Theme.secondary)
                .fixedSize(horizontal: false, vertical: true)
            ForEach(medals) { medal in
                Divider()
                ImpossibleRow(medal: medal)
            }
        }
        .foregroundStyle(Theme.ink)
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(16).background(Color(hex: 0x0D1020), in: shape)
        .overlay(shape.strokeBorder(Theme.line, lineWidth: 1.75))
        // Night in both appearances.
        .environment(\.colorScheme, .dark)
    }
}

/// One kind of achievement: its rule, its medals, and everything about the one that is picked.
private struct LadderCard: View {
    let ladder: Ladder
    @Binding var picked: String?
    @Environment(\.dynamicTypeSize) private var typeSize
    @AppStorage("haptics") private var haptics = true

    /// The next one to earn until the player picks another, so the card explains itself.
    private var selected: Medal? {
        ladder.medals.first { $0.id == picked ?? ladder.next?.id } ?? ladder.medals.last
    }

    var body: some View {
        let large = typeSize.isAccessibilitySize
        VStack(alignment: .leading, spacing: 12) {
            VStack(alignment: .leading, spacing: 4) {
                Text(ladder.name).font(Theme.font(17, weight: .semibold)).accessibilityAddTraits(.isHeader)
                Text(ladder.rule).font(Theme.font(14, relativeTo: .subheadline)).foregroundStyle(Theme.secondary)
            }.fixedSize(horizontal: false, vertical: true)
            LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 4), count: large ? 3 : 5), spacing: 4) {
                ForEach(ladder.medals) { medal in
                    let isSelected = medal.id == selected?.id
                    let shape = RoundedRectangle(cornerRadius: 14)
                    Button { picked = medal.id } label: {
                        MedalArt(tier: medal.tier, target: medal.target, stage: stage(of: medal), size: large ? 72 : 46)
                            .frame(maxWidth: .infinity).padding(.vertical, 8)
                            .background(isSelected ? Theme.softBlue : .clear, in: shape)
                            .overlay { if isSelected { shape.strokeBorder(Theme.accent, lineWidth: 2) } }
                            .contentShape(shape)
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel(ladder.label(for: medal))
                    .accessibilityHint(medal.detail)
                    .accessibilityAddTraits(isSelected ? .isSelected : [])
                    .accessibilityIdentifier("medal-\(medal.id)")
                }
            }
            // As tall as the wordiest one, so picking another moves nothing.
            ZStack(alignment: .topLeading) {
                ForEach(ladder.medals) { MedalDetails(ladder: ladder, medal: $0).hidden() }
                if let selected { MedalDetails(ladder: ladder, medal: selected) }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(12).background(Theme.canvas, in: RoundedRectangle(cornerRadius: 12))
        }
        .panel()
        .sensoryFeedback(.selection, trigger: picked) { _, _ in haptics }
    }

    private func stage(of medal: Medal) -> MedalArt.Stage {
        if medal.earnedAt != nil { return .earned }
        return medal.id == ladder.next?.id ? .next(fraction(ladder.progress(on: medal), of: medal.target)) : .toCome
    }
}

private struct MedalDetails: View {
    let ladder: Ladder
    let medal: Medal
    @Environment(\.dynamicTypeSize) private var typeSize

    private var footnote: String {
        let best = ladder.best.flatMap { $0 > ladder.value ? "Best \(grouped($0))" : nil }
        return [medal.earnedAt.flatMap { earnedLine($0) }, medal.xpLine, best].compactMap(\.self).joined(separator: " · ")
    }

    var body: some View {
        let value = ladder.progress(on: medal)
        VStack(alignment: .leading, spacing: 6) {
            let layout = typeSize.isAccessibilitySize
                ? AnyLayout(VStackLayout(alignment: .leading, spacing: 2)) : AnyLayout(HStackLayout(alignment: .firstTextBaseline, spacing: 12))
            layout {
                Text(medal.name).font(Theme.font(16, weight: .semibold)).frame(maxWidth: .infinity, alignment: .leading)
                if medal.earnedAt == nil {
                    Text(Goal.line(value, of: medal.target)).font(Theme.font(14, weight: .semibold, relativeTo: .subheadline)).monospacedDigit()
                }
            }
            Text("\(medal.tier.title). \(medal.detail)").font(Theme.font(14, relativeTo: .subheadline))
                .accessibilityIdentifier("medalRule")
            if medal.id == ladder.next?.id {
                ProgressTrack(value: fraction(value, of: medal.target), height: 8).padding(.vertical, 2)
            }
            Text(footnote).font(Theme.font(13, relativeTo: .footnote)).foregroundStyle(Theme.secondary)
        }
        .fixedSize(horizontal: false, vertical: true)
    }
}

private struct ImpossibleRow: View {
    let medal: ImpossibleMedal
    @Environment(\.dynamicTypeSize) private var typeSize

    private var standing: String {
        if let earned = medal.earnedAt.flatMap({ earnedLine($0) }) { return earned }
        let line = Goal.line(medal.value, of: medal.target)
        return medal.best > medal.value ? "\(line) · Best \(grouped(medal.best))" : line
    }

    var body: some View {
        let earned = medal.earnedAt != nil
        let layout = typeSize.isAccessibilitySize
            ? AnyLayout(VStackLayout(alignment: .leading, spacing: 8)) : AnyLayout(HStackLayout(alignment: .top, spacing: 12))
        layout {
            MedalArt(tier: .impossible, target: medal.target, stage: earned ? .earned : .next(fraction(medal.value, of: medal.target)), size: 56,
                     colors: ArtColors(rim: Theme.medalGold))
            VStack(alignment: .leading, spacing: 6) {
                Text(medal.name).font(Theme.font(16, weight: .semibold))
                Text(medal.detail).font(Theme.font(14, relativeTo: .subheadline)).foregroundStyle(Theme.secondary)
                if !earned {
                    ProgressTrack(value: fraction(medal.value, of: medal.target), fill: Theme.medalGold, track: Theme.softBlue, height: 6)
                }
                Text(standing).font(Theme.font(13, weight: .semibold, relativeTo: .footnote)).monospacedDigit()
            }
            .fixedSize(horizontal: false, vertical: true)
            .frame(maxWidth: .infinity, alignment: .leading)
        }
        .accessibilityElement(children: .combine)
    }
}
