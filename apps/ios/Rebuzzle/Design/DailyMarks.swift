import SwiftUI
import RebuzzleCore

private extension ScoredMark {
    var tint: Color {
        switch self {
        case .solved: Theme.success
        case .warm, .close: Theme.reward
        case .current: Theme.cobalt
        case .open, .miss: Theme.secondary
        }
    }

    var symbol: String? {
        switch self {
        case .solved: "checkmark"
        case .close: "scope"
        case .warm: "flame.fill"
        case .miss: "minus"
        case .open, .current: nil
        }
    }

    var description: String {
        switch self {
        case .solved: "solved"
        case .close: "close"
        case .warm: "warm"
        case .miss: "miss"
        case .current: "up next"
        case .open: "unused"
        }
    }
}

/// A single line of scoring stamps, shared by the live board and final receipt.
struct DailyMarks: View {
    let game: GameSession?
    var resultLabel: String? = nil
    @Environment(\.dynamicTypeSize) private var typeSize

    private var remaining: String {
        if game?.scoreLocked == true { return "Your score is saved. Keep solving." }
        let count = game?.attemptsLeft ?? 3
        return "\(count) \(count == 1 ? "guess" : "guesses") remaining"
    }

    var body: some View {
        let marks = game?.scoredMarks ?? [.current, .open, .open]
        let layout = typeSize.isAccessibilitySize
            ? AnyLayout(VStackLayout(alignment: .leading, spacing: 8))
            : AnyLayout(HStackLayout(spacing: 12))
        layout {
            HStack(spacing: 7) {
                ForEach(marks.indices, id: \.self) { index in
                    stamp(marks[index], number: index + 1)
                }
            }
            .accessibilityElement(children: .ignore)
            .accessibilityIdentifier(resultLabel == nil ? "dailyGuessProgress" : "dailyResultMarks")
            .accessibilityLabel(resultLabel ?? "Guess progress")
            .accessibilityValue(
                ([resultLabel == nil ? remaining : nil].compactMap { $0 } +
                 marks.enumerated().map { "Turn \($0.offset + 1), \($0.element.description)" })
                    .joined(separator: ". ")
            )
            if resultLabel != nil, let game {
                Text(game.scoreLocked == true && (game.wasSuccessful != true || game.attempts.count > game.maxAttempts) ? "Score saved" : "\(game.attempts.count) of \(game.maxAttempts) guesses")
                    .font(Theme.font(13, weight: .medium)).monospacedDigit()
                    .foregroundStyle(Theme.secondary)
                    .accessibilityHidden(true)
            } else {
                if !typeSize.isAccessibilitySize { Spacer(minLength: 0) }
                VStack(alignment: typeSize.isAccessibilitySize ? .leading : .trailing, spacing: 2) {
                    Text(game?.scoreLocked == true ? "Free play" : "Scored round")
                        .font(Theme.font(13, weight: .semibold))
                    Text(game?.scoreLocked == true ? "Score saved" : remaining)
                        .font(Theme.font(12)).monospacedDigit().foregroundStyle(Theme.secondary)
                }
            }
        }
    }

    private func stamp(_ mark: ScoredMark, number: Int) -> some View {
        let active = mark == .current
        let shape = RoundedRectangle(cornerRadius: 10, style: .continuous)
        return ZStack {
            shape.fill(active ? Theme.cobalt : mark.tint.opacity(mark == .open ? 0.04 : 0.12))
            shape.strokeBorder(mark.tint.opacity(active ? 1 : 0.45),
                               style: StrokeStyle(lineWidth: 1, dash: mark == .open ? [3, 3] : []))
            if let symbol = mark.symbol {
                Image(systemName: symbol).font(.system(size: 16, weight: .bold))
            } else {
                Text(String(number)).font(.system(size: 17, weight: .bold, design: .rounded)).monospacedDigit()
            }
        }
        .frame(width: 38, height: 36)
        .foregroundStyle(active ? .white : mark.tint)
        .background(shape.fill(active ? Theme.deepBlue : Color.clear).offset(y: 2))
        .modifier(StampSettlement(number: number))
    }
}

private struct StampSettlement: ViewModifier {
    let number: Int
    @Environment(AppModel.self) private var model
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var trigger: UUID?

    func body(content: Content) -> some View {
        let quiet = reduceMotion
        content
            .onChange(of: model.acceptedTurn) { _, turn in
                guard let turn, turn.number == number, !reduceMotion else { return }
                trigger = turn.id
            }
            .keyframeAnimator(initialValue: CGFloat(1), trigger: trigger) { stamp, scale in
                stamp.scaleEffect(quiet ? 1 : scale)
            } keyframes: { _ in
                LinearKeyframe(0.90, duration: 0.07)
                SpringKeyframe(1, duration: 0.23, spring: .snappy)
            }
    }
}
