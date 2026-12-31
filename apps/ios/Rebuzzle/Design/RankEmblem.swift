import SwiftUI
import RebuzzleCore

/// A rank's mark: dots round a circle, joined as the server says. Decorative, like `MedalArt`.
struct RankEmblem: View {
    enum Style {
        case disc
        /// No disc, for the full-screen moment.
        case bare
        case notReached
    }

    let emblem: Emblem
    var style = Style.disc
    let size: CGFloat
    var colors = ArtColors()
    // Only the full-screen moment moves these. Each runs from 0 to 1.
    var dotsShown = 1.0
    var linesDrawn = 1.0

    /// The disc's edge reaches a little past the box.
    private static let bleed: CGFloat = 0.02

    var body: some View {
        Canvas { context, _ in
            context.scaleBy(x: size / 100, y: size / 100)
            context.translateBy(x: 100 * Self.bleed, y: 100 * Self.bleed)
            draw(in: context)
        }
        .frame(width: size * (1 + 2 * Self.bleed), height: size * (1 + 2 * Self.bleed))
        .padding(-size * Self.bleed)
        .accessibilityHidden(true)
    }

    private func draw(in context: GraphicsContext) {
        switch style {
        case .disc:
            context.fill(MedalShape.circle(43, center: CGPoint(x: 50, y: 55)), with: .color(Theme.medalEdge))
            context.fill(MedalShape.circle(43), with: .color(Theme.medalBlue))
        case .notReached:
            context.fill(MedalShape.circle(43), with: .color(colors.card))
            context.stroke(MedalShape.circle(43), with: .color(colors.rim.opacity(0.5)), style: StrokeStyle(lineWidth: 2.5, dash: [6, 6]))
        case .bare:
            break
        }

        let count = emblem.points
        let dots = count > 1 ? MedalShape.dots(count) { _ in style == .bare ? 45 : 30 } : [CGPoint(x: 50, y: 50)]
        let lines = Self.lines(joining: dots, steps: emblem.steps)
        let width: CGFloat = lines.count > 40 ? 0.9 : style == .bare ? (count > 9 ? 1.6 : 2.2) : (count > 9 ? 2 : 2.6)
        let reached = style != .notReached
        context.stroke(lines.path.trimmedPath(from: 0, to: linesDrawn), with: .color(reached ? .white : colors.muted),
                       style: StrokeStyle(lineWidth: width, lineCap: .round, lineJoin: .round))

        let radius: CGFloat = count == 1 ? 9 : count > 9 ? 3.6 : style == .bare ? 4.4 : 4.6
        for (index, dot) in dots.enumerated() {
            // One after another, each popping up a little too big before it settles.
            let start = 0.6 * Double(index) / Double(max(1, dots.count - 1))
            let pop = min(1, max(0, (dotsShown - start) / 0.4))
            guard pop > 0 else { continue }
            let scale = pop < 1 ? 1.35 * sin(pop * .pi * 0.73) : 1
            context.fill(MedalShape.circle(radius * scale, center: dot), with: .color(reached ? Theme.medalGold : colors.muted))
        }
    }

    /// Follows each loop round, so the line draws itself from dot to dot.
    private static func lines(joining dots: [CGPoint], steps: [Int]) -> (path: Path, count: Int) {
        var path = Path(), count = 0
        for step in steps where step > 0 && step * 2 <= dots.count {
            for start in dots.indices {
                var loop = [start]
                while let last = loop.last, (last + step) % dots.count != start { loop.append((last + step) % dots.count) }
                guard loop.min() == start else { continue }
                path.addLines(loop.map { dots[$0] })
                // Two dots share one line, so there is nothing to close.
                if loop.count > 2 { path.closeSubpath() }
                count += loop.count > 2 ? loop.count : 1
            }
        }
        return (path, count)
    }
}

/// A level or goal bar. Decorative: put the line that says how far beside it as text.
struct ProgressTrack: View {
    let value: Double
    var fill = Theme.cobalt
    var track = Theme.field
    var height: CGFloat = 12

    var body: some View {
        GeometryReader { proxy in
            Capsule().fill(track)
                .overlay(alignment: .leading) {
                    // Never narrower than it is tall, so a small start still shows.
                    if value > 0 { Capsule().fill(fill).frame(width: max(height, proxy.size.width * min(value, 1))) }
                }
        }
        .frame(height: height)
        .accessibilityHidden(true)
    }
}
