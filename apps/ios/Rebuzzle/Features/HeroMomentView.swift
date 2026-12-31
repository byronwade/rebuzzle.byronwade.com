import SwiftUI
import RebuzzleCore

/// A new rank or a rare medal, full screen. It opens only from `HeroMomentButton`.
struct HeroMomentView: View {
    let moment: HeroMoment
    @Environment(AppModel.self) private var model
    @Environment(\.colorScheme) private var colorScheme
    @Environment(\.scenePhase) private var phase
    @Environment(\.dynamicTypeSize) private var typeSize
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @AppStorage("haptics") private var haptics = true
    @AppStorage("gameSounds") private var gameSounds = false
    @State private var sounds = GameSounds()
    @State private var openedAt = Date.now
    @State private var ended = false
    @State private var landed = false
    @State private var successes = 0
    @AccessibilityFocusState private var nameFocused: Bool

    private static let width: CGFloat = 480
    private static let margin: CGFloat = 24

    private var colors: HeroColors { HeroColors(moment.subject, dark: colorScheme == .dark) }
    private var motion: HeroMotion { HeroMotion(moment.subject) }
    private var still: Bool { ended || reduceMotion }

    var body: some View {
        ScrollView {
            VStack(spacing: 0) {
                Text(moment.kind)
                    .font(Theme.font(15, weight: .semibold, relativeTo: .subheadline)).foregroundStyle(colors.soft)
                timed { HeroArt(moment: moment, colors: colors, motion: motion, size: typeSize.isAccessibilitySize ? 150 : 210, elapsed: $0) }
                    .padding(.vertical, 24)
                Text(moment.name)
                    .font(Theme.display(40)).tracking(-1.2)
                    // Already large. Any bigger and a long word no longer fits on one line.
                    .dynamicTypeSize(...DynamicTypeSize.accessibility1)
                    .accessibilityAddTraits(.isHeader)
                    .accessibilityFocused($nameFocused)
                    .accessibilityIdentifier("heroName")
                Text(moment.reason)
                    .font(Theme.font(17)).padding(.top, 10)
                    .frame(maxWidth: 340)
                progress.padding(.top, 24)
                rows
            }
            .multilineTextAlignment(.center)
            .fixedSize(horizontal: false, vertical: true)
            .padding(.horizontal, Self.margin).padding(.vertical, 24)
            .frame(maxWidth: Self.width).frame(maxWidth: .infinity)
        }
        .defaultScrollAnchor(.center, for: .alignment)
        .scrollBounceBehavior(.basedOnSize)
        .scrollClipDisabled()
        .safeAreaInset(edge: .bottom, spacing: 0) { buttons }
        .overlay(alignment: .top) {
            // Scrolled text stays off the clock. The ring and confetti may cross it, so not before they are done.
            if still { colors.field.frame(height: 0).background(colors.field.ignoresSafeArea()) }
        }
        .foregroundStyle(colors.on)
        .background(colors.field.ignoresSafeArea())
        .contentShape(Rectangle())
        .onTapGesture { ended = true }
        // Keeps the status bar readable on the fields that are dark in both appearances.
        .preferredColorScheme(colors.alwaysDark ? .dark : nil)
        .accessibilityAction(.escape, close)
        .sensoryFeedback(.success, trigger: successes) { _, _ in haptics }
        .onAppear { openedAt = .now }
        .task(id: still) { await play() }
        .task {
            // VoiceOver only moves once the screen has settled.
            try? await Task.sleep(for: .milliseconds(300))
            nameFocused = true
        }
    }

    /// Hands over the seconds since the screen opened, or the finished state. No clock runs once it is still.
    private func timed<Content: View>(@ViewBuilder _ content: @escaping (Double) -> Content) -> some View {
        TimelineView(.animation(paused: still)) { timeline in
            content(still ? .infinity : timeline.date.timeIntervalSince(openedAt))
        }
    }

    @ViewBuilder private var progress: some View {
        if let nextRank = moment.nextRankLine {
            let xp = moment.progression.xp
            VStack(spacing: 8) {
                timed {
                    ProgressTrack(value: fraction(xp.intoLevel, of: xp.forLevel) * $0.eased(from: 0.3, to: 0.9),
                                  fill: colors.bar, track: colors.on.opacity(0.18), height: 14)
                }
                .frame(maxWidth: 300)
                Group {
                    Text(xp.line).monospacedDigit()
                    Text(nextRank)
                }
                .font(Theme.font(14, relativeTo: .subheadline)).foregroundStyle(colors.soft)
            }
        } else if let xp = moment.xpLine {
            Text(xp).font(Theme.font(17, weight: .bold)).monospacedDigit()
        }
    }

    @ViewBuilder private var rows: some View {
        let others = moment.alsoNew
        if moment.next != nil || !others.isEmpty {
            VStack(alignment: .leading, spacing: 12) {
                Rectangle().fill(colors.on.opacity(0.2)).frame(height: 1.5)
                if let next = moment.next {
                    MedalRow(art: MedalArt(tier: next.tier, target: next.target, stage: .next(fraction(next.value, of: next.target)),
                                           size: 48, colors: colors.art),
                             name: "Next: \(next.name)", detail: "\(next.line). \(next.detail)", quiet: colors.soft)
                }
                if !others.isEmpty {
                    Text("Also new")
                        .font(Theme.font(14, weight: .semibold, relativeTo: .subheadline)).foregroundStyle(colors.soft)
                        .accessibilityAddTraits(.isHeader)
                    ForEach(others.prefix(3)) { medal in
                        MedalRow(art: MedalArt(tier: medal.tier, target: medal.target, size: 48, colors: colors.art),
                                 name: medal.name, detail: medal.detail, quiet: colors.soft)
                    }
                    if others.count > 3 {
                        Text("+\(others.count - 3) more").font(Theme.font(14, relativeTo: .subheadline)).foregroundStyle(colors.soft)
                    }
                }
            }
            .padding(.top, 28)
        }
    }

    private var buttons: some View {
        let stacked = typeSize.isAccessibilitySize
        let layout = stacked ? AnyLayout(VStackLayout(spacing: 12)) : AnyLayout(HStackLayout(spacing: 12))
        return layout {
            ShareLink(item: "\(moment.shareText)\n\(DailyShareSummary.shareURL)") { Text("Share") }
                .buttonStyle(HeroButtonStyle(colors: colors, filled: false))
                .containerRelativeFrame(.horizontal) { width, _ in
                    let row = min(width, Self.width) - 2 * Self.margin
                    return stacked ? row : (row - 12) / 3
                }
                .accessibilityIdentifier("heroShare")
            Button("Continue") {
                // A double tap on the button that opened this must not skip it.
                if Date.now.timeIntervalSince(openedAt) > 0.3 { close() }
            }
            .buttonStyle(HeroButtonStyle(colors: colors, filled: true))
            .keyboardShortcut(.cancelAction)
            .accessibilityIdentifier("heroContinue")
        }
        .padding(.horizontal, Self.margin).padding(.top, 12).padding(.bottom, 16)
        .frame(maxWidth: Self.width).frame(maxWidth: .infinity)
        .background(colors.field.ignoresSafeArea())
    }

    private func close() { model.heroMoment = nil }

    /// Sounds and taps as the art lands, then the end. A screen that starts still, or is tapped still, gets only the landing.
    private func play() async {
        guard !still else {
            if !landed { hit(motion.chimes[0]) }
            return
        }
        do {
            for chime in motion.chimes {
                try await Task.sleep(for: .seconds(max(0, chime.at - Date.now.timeIntervalSince(openedAt))))
                hit(chime)
            }
            try await Task.sleep(for: .seconds(max(0, motion.length - Date.now.timeIntervalSince(openedAt))))
            ended = true
        } catch {}
    }

    private func hit(_ chime: HeroMotion.Chime) {
        landed = true
        guard moment.celebrates, phase == .active else { return }
        if gameSounds { sounds.chime(rate: chime.rate) }
        if chime.success { successes += 1 }
    }
}

/// The button that opens the moment. Its place in the result takes focus back when the moment closes.
struct HeroMomentButton: View {
    let moment: HeroMoment
    @Environment(AppModel.self) private var model
    @AccessibilityFocusState private var focused: Bool

    var body: some View {
        let seen = model.progressionSeenThrough == moment.progression.evaluatedAt
        Button(seen ? "See it again" : moment.buttonTitle) { model.openHeroMoment() }
            .buttonStyle(CommitStyle(primary: !seen))
            .accessibilityFocused($focused)
            .accessibilityIdentifier("openHeroMoment")
            .onChange(of: model.heroMoment) { _, open in
                guard open == nil else { return }
                Task {
                    try? await Task.sleep(for: .milliseconds(300))
                    focused = true
                }
            }
    }
}

/// When each part of the screen moves, in seconds from the moment it opens.
private struct HeroMotion {
    struct Chime {
        let at: Double
        var rate = 1.0
        var success = true
    }

    /// The first is the landing.
    var chimes = [Chime(at: 0.42)]
    var length = 0.9
    var confetti: (at: Double, pieces: Int, colors: [Color])?

    init(_ subject: HeroMoment.Subject) {
        guard case let .medal(medal) = subject else {
            chimes = [Chime(at: 0.72)]
            return
        }
        if medal.tier == .diamond {
            chimes.append(Chime(at: 1.4, rate: 1.25))
            length = 1.8
            confetti = (0.42, 14, [Theme.medalBlue, .white, Theme.medalGold])
        } else if medal.tier == .impossible {
            chimes = [Chime(at: 1.9), Chime(at: 2.2, rate: 1.25, success: false), Chime(at: 2.5, rate: 1.5)]
            length = 3.3
            confetti = (1.9, 48, [Theme.medalGold, .white])
        }
    }
}

private struct HeroArt: View {
    let moment: HeroMoment
    let colors: HeroColors
    let motion: HeroMotion
    let size: CGFloat
    let elapsed: Double

    private static let confettiLength = 1.25
    private static let pieces = (0..<48).map(ConfettiPiece.init(seed:))

    var body: some View {
        switch moment.subject {
        case let .rank(rank):
            RankEmblem(emblem: rank.emblem, style: .bare, size: size, colors: colors.art,
                       dotsShown: elapsed.span(from: 0, to: 0.28), linesDrawn: elapsed.eased(from: 0.12, to: 0.72))
                .scaleEffect(1.35 - 0.35 * elapsed.eased(from: 0, to: 0.72))
        case let .medal(medal) where medal.tier == .impossible:
            MedalArt(tier: medal.tier, target: medal.target, size: size, colors: colors.art,
                     strung: elapsed.span(from: 0, to: 1.9), numberLanded: elapsed.eased(from: 1.5, to: 1.9))
                .overlay { confetti }
        case let .medal(medal):
            MedalArt(tier: medal.tier, target: medal.target, size: size, colors: colors.art, shine: elapsed.span(from: 0.42, to: 1.4))
                .scaleEffect(landing)
                .background { ring }
                .overlay { confetti }
        }
    }

    /// Falls from half as big again, sinks a touch too far and settles.
    private var landing: Double {
        let fall = elapsed.span(from: 0, to: 0.28)
        return 1.5 - 0.56 * fall * fall + 0.06 * elapsed.eased(from: 0.28, to: 0.42)
    }

    @ViewBuilder private var ring: some View {
        let spread = elapsed.eased(from: 0.26, to: 0.76)
        if spread > 0, spread < 1 {
            Circle().stroke(colors.on, lineWidth: 6 * (1 - spread) + 1)
                .opacity(0.5 * (1 - spread))
                .scaleEffect(0.9 + 0.65 * spread)
        }
    }

    @ViewBuilder private var confetti: some View {
        if moment.celebrates, let burst = motion.confetti, elapsed > burst.at, elapsed < burst.at + Self.confettiLength {
            Canvas { context, size in
                for piece in Self.pieces.prefix(burst.pieces) {
                    piece.draw(in: &context, size: size, elapsed: elapsed - burst.at, duration: Self.confettiLength,
                               origin: CGPoint(x: size.width / 2, y: size.height / 2), colors: burst.colors)
                }
            }
            .frame(width: 900, height: 1200)
            .allowsHitTesting(false)
            .accessibilityHidden(true)
        }
    }
}

private struct HeroColors {
    let field, on, soft, rim, bar, button, buttonText, edge: Color
    /// Rank, hidden and nearly impossible look the same in light and dark.
    let alwaysDark: Bool
    private let card: Color

    private init(_ values: [UInt32], alwaysDark: Bool = true, card: Color = .black.opacity(0.25)) {
        let colors = values.map { Color(hex: $0) }
        (field, on, soft, rim) = (colors[0], colors[1], colors[2], colors[3])
        (bar, button, buttonText, edge) = (colors[4], colors[5], colors[6], colors[7])
        self.alwaysDark = alwaysDark
        self.card = card
    }

    init(_ subject: HeroMoment.Subject, dark: Bool) {
        let tier: Tier? = if case let .medal(medal) = subject { medal.tier } else { nil }
        self = switch tier {
        // Only gold and rarer get a full screen; anything else borrows the rank's colours.
        case nil, .bronze, .silver:
            Self([0x264FC5, 0xFFFFFF, 0xD3DEFC, 0x0E1D57, 0xFFC73D, 0xFFFFFF, 0x142976, 0x142976])
        case .gold where dark:
            Self([0x241A03, 0xFFEFC6, 0xD8B968, 0x9A7A2C, 0xFFC73D, 0xFFC73D, 0x201600, 0x8F6709], alwaysDark: false)
        case .gold:
            Self([0xFFD05A, 0x231900, 0x5D4504, 0x252A3C, 0x264FC5, 0x201B14, 0xFFFFFF, 0x8A6106], alwaysDark: false, card: .white)
        case .diamond where dark:
            Self([0x0A222D, 0xD9F5FE, 0x8FC3D6, 0x4A8AA3, 0x8FDCF5, 0x8FDCF5, 0x06222F, 0x2B7D9C], alwaysDark: false)
        case .diamond:
            Self([0xC2ECF9, 0x06222F, 0x28566A, 0x123344, 0x264FC5, 0x0B2A38, 0xFFFFFF, 0x5FB3CF], alwaysDark: false, card: .white)
        case .hidden:
            Self([0x16245C, 0xFFFFFF, 0xC4CFF5, 0x070D2A, 0xFFC73D, 0xFFFFFF, 0x142976, 0x4B63B8])
        case .impossible:
            Self([0x0D1020, 0xFFFFFF, 0xB4BAD3, 0xFFC73D, 0xFFC73D, 0xFFC73D, 0x201600, 0x8F6709])
        }
    }

    var art: ArtColors { ArtColors(rim: rim, card: card, ink: on, muted: soft) }
}

/// `CommitStyle` in the moment's own colours.
private struct HeroButtonStyle: ButtonStyle {
    let colors: HeroColors
    let filled: Bool
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    func makeBody(configuration: Configuration) -> some View {
        let shape = RoundedRectangle(cornerRadius: 14)
        let pressed = configuration.isPressed
        configuration.label.font(Theme.font(17, weight: .bold))
            .multilineTextAlignment(.center)
            .padding(.horizontal, 8).padding(.vertical, 6)
            .frame(maxWidth: .infinity, minHeight: 52)
            .foregroundStyle(filled ? colors.buttonText : colors.on)
            .background(filled ? colors.button : colors.on.opacity(pressed ? 0.12 : 0), in: shape)
            .overlay { if !filled { shape.strokeBorder(colors.on.opacity(0.55), lineWidth: 2) } }
            .background { if filled { shape.fill(colors.edge).offset(y: pressed ? 0 : 4) } }
            .contentShape(shape)
            .offset(y: filled && pressed && !reduceMotion ? 2 : 0)
            .animation(reduceMotion ? nil : .easeOut(duration: 0.12), value: pressed)
    }
}

private extension Double {
    /// How far this time is between two others, from 0 to 1.
    func span(from start: Double, to end: Double) -> Double { Swift.min(1, Swift.max(0, (self - start) / (end - start))) }
    /// The same, slowing down as it arrives.
    func eased(from start: Double, to end: Double) -> Double { 1 - pow(1 - span(from: start, to: end), 3) }
}
