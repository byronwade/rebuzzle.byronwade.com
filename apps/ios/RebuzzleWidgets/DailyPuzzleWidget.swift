import WidgetKit
import SwiftUI
import RebuzzleCore

struct DailyEntry: TimelineEntry {
    let date: Date
    let reset: Date
}
struct DailyProvider: TimelineProvider {
    func placeholder(in context: Context) -> DailyEntry { entry(at: Date()) }
    func getSnapshot(in context: Context, completion: @escaping (DailyEntry) -> Void) { completion(entry(at: Date())) }
    func getTimeline(in context: Context, completion: @escaping (Timeline<DailyEntry>) -> Void) {
        let now = Date()
        // Precompute a week of local midnight boundaries so the timer never counts up.
        let entries = (0..<8).compactMap { day -> DailyEntry? in
            guard let date = Calendar.current.date(byAdding: .day, value: day, to: Calendar.current.startOfDay(for: now)) else { return nil }
            return entry(at: day == 0 ? now : date)
        }
        completion(Timeline(entries: entries, policy: .after(DailyReturnTiming.nextMidnight(after: now))))
    }
    private func entry(at date: Date) -> DailyEntry { DailyEntry(date: date, reset: DailyReturnTiming.nextMidnight(after: date)) }
}
private struct WidgetEveMark: View {
    var body: some View {
        Canvas { context, size in
            let unit = min(size.width, size.height) / 40
            context.scaleBy(x: unit, y: unit)
            let tile = CGRect(x: 2, y: 5, width: 33, height: 32)
            context.fill(Path(roundedRect: tile.offsetBy(dx: 0, dy: 2), cornerRadius: 10), with: .color(Color(red: 0x14 / 255.0, green: 0x29 / 255.0, blue: 0x76 / 255.0)))
            context.fill(Path(roundedRect: tile, cornerRadius: 10), with: .color(Color(red: 0x26 / 255.0, green: 0x4f / 255.0, blue: 0xc5 / 255.0)))
            for x in [CGFloat(11), 22] {
                let eye = CGRect(x: x, y: 14, width: 4, height: 7)
                context.fill(Path(roundedRect: eye, cornerRadius: 2), with: .color(.white))
            }
            var smile = Path()
            smile.move(to: CGPoint(x: 13, y: 26))
            smile.addQuadCurve(to: CGPoint(x: 24, y: 26), control: CGPoint(x: 18.5, y: 31.5))
            context.stroke(smile, with: .color(.white), style: StrokeStyle(lineWidth: 2.8, lineCap: .round))
            var sparkle = Path()
            sparkle.move(to: CGPoint(x: 33, y: 0.5))
            for (x, y) in [(35.0, 5.0), (40.0, 7.0), (35.0, 9.0), (33.0, 14.0), (31.0, 9.0), (26.0, 7.0), (31.0, 5.0)] {
                sparkle.addLine(to: CGPoint(x: x, y: y))
            }
            sparkle.closeSubpath()
            context.fill(sparkle, with: .color(Color(red: 1.0, green: 0xc7 / 255.0, blue: 0x3d / 255.0)))
            context.stroke(sparkle, with: .color(Color(red: 0x19 / 255.0, green: 0x1e / 255.0, blue: 0x32 / 255.0)), style: StrokeStyle(lineWidth: 1, lineJoin: .round))
        }
        .aspectRatio(1, contentMode: .fit)
        .rotationEffect(.degrees(-6))
        .accessibilityHidden(true)
    }
}

struct DailyWidgetView: View {
    let entry: DailyEntry
    @Environment(\.widgetFamily) private var family
    @Environment(\.colorScheme) private var colorScheme
    private var accent: Color { Color(red: 0x26 / 255.0, green: 0x4f / 255.0, blue: 0xc5 / 255.0) }
    var body: some View {
        Group {
            if family == .accessoryRectangular {
                VStack(alignment: .leading, spacing: 3) {
                    Label("Rebuzzle · daily reset", systemImage: "sparkles").font(.caption.weight(.semibold))
                    Text(timerInterval: entry.date...entry.reset, countsDown: true).font(.title2.weight(.semibold)).monospacedDigit()
                    Text("Tap for your daily aha").font(.caption2)
                }
            } else {
                VStack(alignment: .leading, spacing: 10) {
                    HStack(spacing: 6) {
                        WidgetEveMark().frame(width: 20, height: 20)
                        Text("Rebuzzle").font(.caption.weight(.bold)).tracking(-0.2)
                        Spacer()
                    }
                    if family == .systemMedium { Text("Small puzzle. Big aha.").font(.title3.weight(.semibold)) }
                    Text("Next daily reset").font(.caption).foregroundStyle(.secondary)
                    Text(timerInterval: entry.date...entry.reset, countsDown: true)
                        .font(.system(size: family == .systemSmall ? 27 : 32, weight: .semibold, design: .rounded))
                        .monospacedDigit().minimumScaleFactor(0.6).lineLimit(1)
                    HStack { Text("Let’s play"); Image(systemName: "arrow.right") }.font(.caption.weight(.semibold)).foregroundStyle(accent)
                }
            }
        }
        .widgetURL(URL(string: "rebuzzle://play?source=widget"))
        .containerBackground(for: .widget) {
            colorScheme == .dark ? Color(red: 0.08, green: 0.09, blue: 0.08) : Color(red: 0.97, green: 0.96, blue: 0.94)
        }
    }
}
@main struct DailyPuzzleWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "RebuzzleDaily", provider: DailyProvider()) { DailyWidgetView(entry: $0) }
            .configurationDisplayName("Your daily aha")
            .description("Count down to the local midnight reset. Tap to open today’s puzzle.")
            .supportedFamilies([.systemSmall, .systemMedium, .accessoryRectangular])
    }
}
