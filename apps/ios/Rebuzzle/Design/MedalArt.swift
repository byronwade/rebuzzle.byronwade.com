import SwiftUI
import RebuzzleCore

/// What a medal or an emblem borrows from the surface it sits on.
struct ArtColors {
    var rim = Theme.outline
    var card = Theme.panel
    var ink = Theme.ink
    var muted = Theme.secondary
}

/// A medal, drawn in a 100 by 100 box. One canvas and no layers, so a long list of them stays cheap.
/// Decorative: say the name, tier and progress beside it, or label the button it sits in.
struct MedalArt: View {
    enum Stage: Equatable {
        case earned
        case toCome
        /// The next one on its ladder, or any nearly impossible one, with how much of it is done from 0 to 1.
        case next(Double)
    }

    let tier: Tier
    let target: Int
    var stage = Stage.earned
    let size: CGFloat
    var colors = ArtColors()
    // Only the full-screen moment moves these. Each runs from 0 to 1.
    var shine = 1.0
    var strung = 1.0
    var numberLanded = 1.0

    /// The rim and its shadow reach a little past the box.
    private static let bleed: CGFloat = 0.08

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
        switch stage {
        case .earned:
            drawEarned(in: context)
        case .toCome:
            if tier == .impossible { drawLace(in: context, progress: 0) } else { drawOutline(in: context, progress: nil) }
        case let .next(progress):
            if tier == .impossible { drawLace(in: context, progress: progress) } else { drawOutline(in: context, progress: progress) }
        }
    }

    private func drawEarned(in context: GraphicsContext) {
        let shape = MedalShape.body(tier)
        for path in [shape.offsetBy(dx: 0, dy: 6), shape] {
            context.fill(path, with: .color(colors.rim))
            context.stroke(path, with: .color(colors.rim), style: StrokeStyle(lineWidth: 9, lineJoin: .round))
        }
        context.fill(shape, with: .color(tier.fill))
        context.stroke(shape, with: .color(tier.fill), style: StrokeStyle(lineWidth: 3.5, lineJoin: .round))

        let highlight = StrokeStyle(lineWidth: 4, lineCap: .round, lineJoin: .round)
        switch tier {
        case .bronze:
            context.stroke(MedalShape.bronzeHighlight, with: .color(Color(hex: 0xF3B27D)), style: highlight)
        case .silver:
            context.stroke(MedalShape.silverHighlight, with: .color(Color(hex: 0xEEF2F8)), style: highlight)
        case .gold:
            context.stroke(MedalShape.circle(30.5), with: .color(Color(hex: 0xB57A06).opacity(0.5)), lineWidth: 2)
        case .diamond:
            for (index, facet) in MedalShape.facets.enumerated() {
                context.fill(facet.path, with: .color(facet.color))
                let light = 1 - abs(shine * 11 - 1.5 - Double(index / 2)) / 1.5
                if light > 0 { context.fill(facet.path, with: .color(.white.opacity(0.9 * light))) }
            }
            context.fill(MedalShape.table, with: .color(Color(hex: 0xC9F1FC)))
        case .hidden:
            drawSpark(in: context, radius: 27, color: Theme.medalGold)
        case .impossible:
            context.stroke(MedalShape.lace.trimmedPath(from: 0, to: strung), with: .color(Theme.medalGold), style: MedalShape.laceStroke)
            context.fill(MedalShape.laceDots, with: .color(.white))
        }
        drawNumber(in: context, color: tier.ink)
    }

    private func drawOutline(in context: GraphicsContext, progress: Double?) {
        let shape = MedalShape.body(tier)
        context.fill(shape, with: .color(colors.card))
        if let progress, progress > 0 {
            var clipped = context
            clipped.clip(to: shape)
            clipped.fill(Path(CGRect(x: 0, y: 91 - 82 * min(progress, 1), width: 100, height: 100)), with: .color(tier.fill.opacity(0.6)))
        }
        context.stroke(shape, with: .color(colors.rim.opacity(0.6)), style: StrokeStyle(lineWidth: 3, lineJoin: .round, dash: [6, 6]))
        if tier == .hidden {
            drawSpark(in: context, radius: 20, color: colors.rim.opacity(0.5))
        } else {
            drawNumber(in: context, color: progress == nil ? colors.muted : colors.ink)
        }
    }

    /// Nearly impossible and not there yet: the lace is all in place and turns gold as it is earned.
    private func drawLace(in context: GraphicsContext, progress: Double) {
        context.fill(MedalShape.body(tier), with: .color(tier.fill))
        context.stroke(MedalShape.lace, with: .color(Color(hex: 0x6B7394)), style: MedalShape.laceStroke)
        if progress > 0 {
            context.stroke(MedalShape.lace.trimmedPath(from: 0, to: min(progress, 1)), with: .color(Theme.medalGold), style: MedalShape.laceStroke)
        }
        drawNumber(in: context, color: Color(hex: 0xB4BAD3))
    }

    private func drawSpark(in context: GraphicsContext, radius: CGFloat, color: Color) {
        let path = MedalShape.polygon(MedalShape.dots(8, radius: { $0.isMultiple(of: 2) ? radius : radius * 0.36 }))
        context.fill(path, with: .color(color))
        context.stroke(path, with: .color(color), style: StrokeStyle(lineWidth: radius * 0.14, lineJoin: .round))
    }

    private func drawNumber(in context: GraphicsContext, color: Color) {
        guard tier != .hidden, numberLanded > 0 else { return }
        let label = grouped(target)
        let sizes: [CGFloat] = tier == .impossible ? [38, 31, 25, 21, 18.5] : [46, 38, 30, 25, 21]
        // Part of the drawing, so it follows the medal's size and not the text size.
        let font = Font.custom("ArialRoundedMTBold", fixedSize: sizes[min(label.count, sizes.count) - 1])
        var context = context
        context.opacity = min(1, numberLanded * 2)
        context.translateBy(x: 50, y: 50.5)
        context.scaleBy(x: 1.6 - 0.6 * numberLanded, y: 1.6 - 0.6 * numberLanded)
        context.draw(Text(label).font(font).tracking(-1.3).foregroundStyle(color), at: .zero, anchor: .center)
    }
}

/// Fixed geometry in the 100 by 100 box, worked out once.
enum MedalShape {
    /// `count` points round the centre, starting at the top and going clockwise.
    static func dots(_ count: Int, offset: Double = 0, radius: (Int) -> CGFloat) -> [CGPoint] {
        let step = 360 / Double(count)
        return (0..<count).map { index -> CGPoint in
            let angle = Angle.degrees(offset - 90 + Double(index) * step).radians
            let distance = Double(radius(index))
            return CGPoint(x: 50 + distance * cos(angle), y: 50 + distance * sin(angle))
        }
    }

    static func polygon(_ points: [CGPoint]) -> Path {
        Path {
            $0.addLines(points)
            $0.closeSubpath()
        }
    }

    static func circle(_ radius: CGFloat, center: CGPoint = CGPoint(x: 50, y: 50)) -> Path {
        Path(ellipseIn: CGRect(x: center.x - radius, y: center.y - radius, width: radius * 2, height: radius * 2))
    }

    static func body(_ tier: Tier) -> Path {
        switch tier {
        case .bronze: tile
        case .silver: hexagon
        case .gold: seal
        case .diamond: octagon
        case .hidden, .impossible: disc
        }
    }

    private static let tile = Path(roundedRect: CGRect(x: 11, y: 11, width: 78, height: 78), cornerRadius: 21, style: .circular)
    private static let hexagon = polygon(dots(6) { _ in 41 })
    private static let seal = polygon(dots(24) { $0.isMultiple(of: 2) ? 43 : 37.5 })
    private static let octagon = polygon(dots(8, offset: 22.5) { _ in 42 })
    private static let disc = circle(41)

    static let bronzeHighlight = Path { $0.addLines([CGPoint(x: 26, y: 20.5), CGPoint(x: 74, y: 20.5)]) }
    static let silverHighlight = Path { $0.addLines([CGPoint(x: 22, y: 31), CGPoint(x: 50, y: 15.5), CGPoint(x: 78, y: 31)]) }

    /// Two triangles for each side of the diamond, clockwise from the top.
    static let facets: [(path: Path, color: Color)] = {
        let outer = dots(8, offset: 22.5) { _ in 42 }, inner = dots(8) { _ in 29 }
        let sides: [UInt32] = [0xE9FBFF, 0xC5EFFB, 0x8FDCF5, 0x63C3E3, 0x4FB2D6, 0x63C3E3, 0x8FDCF5, 0xD9F5FE]
        let corners: [UInt32] = [0xD9F5FE, 0xA8E5F7, 0x79CFEB, 0x58B9DA, 0x58B9DA, 0x79CFEB, 0xA8E5F7, 0xC5EFFB]
        return (0..<8).flatMap { index -> [(path: Path, color: Color)] in
            let next = (index + 1) % 8
            let side = polygon([outer[index], outer[next], inner[next]])
            let corner = polygon([outer[index], inner[index], inner[next]])
            return [(side, Color(hex: sides[index])), (corner, Color(hex: corners[index]))]
        }
    }()
    static let table = polygon(dots(8) { _ in 29 })

    /// Twenty-five dots, each joined to the one six along: a single closed line.
    static let lace: Path = {
        let points = dots(25) { _ in 39 }
        return polygon((0..<25).map { points[$0 * 6 % 25] })
    }()
    static let laceStroke = StrokeStyle(lineWidth: 1.1, lineJoin: .round)
    static let laceDots = Path { path in
        for point in dots(25, radius: { _ in 39 }) { path.addPath(circle(1.6, center: point)) }
    }
}

private extension Tier {
    var fill: Color {
        switch self {
        case .bronze: Color(hex: 0xE0955A)
        case .silver: Color(hex: 0xCFD6E2)
        case .gold: Theme.medalGold
        case .diamond: Color(hex: 0x8FDCF5)
        case .hidden: Theme.medalBlue
        case .impossible: Color(hex: 0x171B2D)
        }
    }
    var ink: Color {
        switch self {
        case .bronze: Color(hex: 0x2B1606)
        case .silver: Color(hex: 0x1B2233)
        case .gold: Color(hex: 0x2C1E00)
        case .diamond: Color(hex: 0x06293A)
        case .hidden: Theme.medalGold
        case .impossible: .white
        }
    }
}

/// A medal or an emblem with its name and a line about it.
struct MedalRow<Art: View>: View {
    let art: Art
    let name: String
    let detail: String
    /// How far along it is, or where the player stands.
    var value: String?
    var quiet = Theme.secondary
    @Environment(\.dynamicTypeSize) private var typeSize

    var body: some View {
        let stacked = typeSize.isAccessibilitySize
        let layout = stacked ? AnyLayout(VStackLayout(alignment: .leading, spacing: 8)) : AnyLayout(HStackLayout(spacing: 12))
        layout {
            art
            VStack(alignment: .leading, spacing: 2) {
                Text(name).font(Theme.font(16, weight: .semibold))
                Text(detail).font(Theme.font(14, relativeTo: .subheadline)).foregroundStyle(quiet)
            }
            .fixedSize(horizontal: false, vertical: true)
            .frame(maxWidth: .infinity, alignment: .leading)
            if let value {
                Text(value).font(Theme.font(14, weight: .semibold, relativeTo: .subheadline)).monospacedDigit()
                    .fixedSize(horizontal: !stacked, vertical: true)
            }
        }
        .multilineTextAlignment(.leading)
        .accessibilityElement(children: .combine)
    }
}
