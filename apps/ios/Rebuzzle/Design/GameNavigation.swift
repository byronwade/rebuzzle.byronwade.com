import SwiftUI

/// The little blue tile also appears beside Eve's hints and in the web masthead.
/// Draw it in code so it stays crisp at every size and doesn't need image decoding.
struct EveTile: View {
    var celebrating = false

    var body: some View {
        Canvas { context, size in
            let unit = min(size.width, size.height) / 40
            context.scaleBy(x: unit, y: unit)
            let tile = CGRect(x: 2, y: 5, width: 33, height: 32)
            context.fill(Path(roundedRect: tile.offsetBy(dx: 0, dy: 2), cornerRadius: 10), with: .color(Theme.deepBlue))
            context.fill(Path(roundedRect: tile, cornerRadius: 10), with: .color(Theme.cobalt))
            for x in [CGFloat(11), 22] {
                if celebrating {
                    var eye = Path()
                    eye.move(to: CGPoint(x: x-0.5, y: 19))
                    eye.addQuadCurve(to: CGPoint(x: x+4.5, y: 19), control: CGPoint(x: x+2, y: 13))
                    context.stroke(eye, with: .color(.white), style: StrokeStyle(lineWidth: 2.5, lineCap: .round))
                } else {
                    let eye = CGRect(x: x, y: 14, width: 4, height: 7)
                    context.fill(Path(roundedRect: eye, cornerRadius: 2), with: .color(.white))
                }
            }
            var smile = Path()
            smile.move(to: CGPoint(x: 13, y: 26))
            smile.addQuadCurve(to: CGPoint(x: 24, y: 26), control: CGPoint(x: 18.5, y: 31.5))
            context.stroke(smile, with: .color(.white), style: StrokeStyle(lineWidth: 2.8, lineCap: .round))
            var sparkle = Path()
            sparkle.move(to: CGPoint(x: 33, y: 0.5))
            for (x,y) in [(35,5),(40,7),(35,9),(33,14),(31,9),(26,7),(31,5)] {
                sparkle.addLine(to: CGPoint(x: x, y: y))
            }
            sparkle.closeSubpath()
            context.fill(sparkle, with: .color(Theme.sun))
            context.stroke(sparkle, with: .color(Theme.stampInk), style: StrokeStyle(lineWidth: 1, lineJoin: .round))
        }
        .aspectRatio(1, contentMode: .fit)
        .rotationEffect(.degrees(celebrating ? 7 : -6))
        .accessibilityHidden(true)
    }
}

struct KeyStyle: ButtonStyle {
    /// Nil fits the key to its word.
    var width: CGFloat? = 40
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    func makeBody(configuration: Configuration) -> some View {
        let face = RoundedRectangle(cornerRadius: 12, style: .continuous)
        configuration.label
            .font(width == nil ? Theme.font(15, weight: .semibold) : .system(size: 16, weight: .semibold))
            .foregroundStyle(Theme.ink)
            .padding(.horizontal, width == nil ? 14 : 0)
            .frame(width: width).frame(minHeight: 37)
            .background(configuration.isPressed ? Theme.keyTint : Theme.panel, in: face)
            .overlay(face.strokeBorder(Theme.keyEdge, lineWidth: 1.5))
            .background(face.fill(Theme.keyEdge).offset(y: configuration.isPressed ? 0 : 2))
            .offset(y: configuration.isPressed && !reduceMotion ? 2 : 0)
            .animation(reduceMotion ? nil : .easeOut(duration: 0.1), value: configuration.isPressed)
            .frame(minWidth: 44, minHeight: 44)
            .contentShape(Rectangle())
    }
}

struct GameHeader: View {
    var title: String
    var help: (() -> Void)? = nil
    @AppStorage("gameSounds") private var soundsEnabled = false
    @State private var preview = GameSounds()

    var body: some View {
        HStack(spacing: 9) {
            EveTile().frame(width: 37, height: 37)
            Text(title).font(Theme.display(26)).tracking(-0.7)
                .lineLimit(1).minimumScaleFactor(0.72)
                .foregroundStyle(Theme.ink).accessibilityAddTraits(.isHeader)
            Spacer(minLength: 0)
            if let help {
                HStack(spacing: 6) {
                    Button {
                        soundsEnabled.toggle()
                        if soundsEnabled { preview.play(.click) }
                    } label: {
                        Image(systemName: soundsEnabled ? "speaker.wave.2.fill" : "speaker.slash.fill")
                    }
                    .accessibilityLabel("Sound effects")
                    .accessibilityValue(soundsEnabled ? "On" : "Off")
                    .accessibilityIdentifier("togglePlaySound")
                    Button(action: help) { Image(systemName: "questionmark") }
                        .accessibilityLabel("How to play")
                }
                .buttonStyle(KeyStyle())
            }
        }
        .dynamicTypeSize(...DynamicTypeSize.xxLarge)
        .padding(.horizontal, 20).frame(minHeight: 60).frame(maxWidth: 640)
        .frame(maxWidth: .infinity)
        .background(Theme.canvas)
        .overlay(alignment: .bottom) { Rectangle().fill(Theme.line).frame(height: 1) }
        .accessibilityElement(children: .contain)
        .accessibilityIdentifier("gameHeader." + title)
    }
}

extension AppTab: CaseIterable {
    static var allCases: [AppTab] { [.play, .journey, .community, .leaders, .you] }

    var label: String {
        switch self {
        case .play: "Play"
        case .journey: "Journey"
        case .community: "Community"
        case .leaders: "Leaders"
        case .you: "You"
        }
    }

    var systemSymbol: String {
        switch self {
        case .play: "puzzlepiece"
        case .journey: "map"
        case .community: "person.2"
        case .leaders: "trophy"
        case .you: "person"
        }
    }
}

/// Shared 5-tab icons drawn to the same 28pt vector grid as the logo.
private struct GameIcon: View {
    let tab: AppTab
    let selected: Bool
    var body: some View {
        Canvas { context, size in
            context.scaleBy(x: size.width / 28, y: size.height / 28)
            let outline = GraphicsContext.Shading.color(selected ? .white : Theme.secondary)
            let accent = GraphicsContext.Shading.color(selected ? .white : Theme.secondary)
            let pen = StrokeStyle(lineWidth: 2.3, lineCap: .round, lineJoin: .round)
            switch tab {
            case .play:
                var back = Path()
                back.move(to: CGPoint(x: 6, y: 20))
                back.addLine(to: CGPoint(x: 4, y: 9))
                back.addQuadCurve(to: CGPoint(x: 7, y: 5), control: CGPoint(x: 3, y: 5.5))
                back.addLine(to: CGPoint(x: 16, y: 3.5))
                context.stroke(back, with: outline, style: pen)
                let tile = Path(roundedRect: CGRect(x: 9, y: 8, width: 15, height: 16), cornerRadius: 4)
                context.stroke(tile, with: outline, style: pen)
                var arrow = Path()
                arrow.move(to: CGPoint(x: 15, y: 12.3))
                arrow.addLine(to: CGPoint(x: 20.5, y: 16))
                arrow.addLine(to: CGPoint(x: 15, y: 19.7))
                arrow.closeSubpath()
                context.fill(arrow, with: accent)
            case .journey:
                var trail = Path()
                trail.move(to: CGPoint(x: 7, y: 23))
                trail.addLine(to: CGPoint(x: 20, y: 23))
                trail.addCurve(to: CGPoint(x: 20, y: 16), control1: CGPoint(x: 26, y: 23), control2: CGPoint(x: 26, y: 16))
                trail.addLine(to: CGPoint(x: 11, y: 16))
                trail.addCurve(to: CGPoint(x: 11, y: 9), control1: CGPoint(x: 5, y: 16), control2: CGPoint(x: 5, y: 9))
                trail.addLine(to: CGPoint(x: 15, y: 9))
                trail.addLine(to: CGPoint(x: 15, y: 3))
                context.stroke(trail, with: outline, style: pen)
                context.fill(Path(ellipseIn: CGRect(x: 2, y: 20.5, width: 5, height: 5)), with: accent)
                var flag = Path()
                flag.move(to: CGPoint(x: 15, y: 2))
                flag.addLine(to: CGPoint(x: 25, y: 5.8))
                flag.addLine(to: CGPoint(x: 15, y: 10))
                flag.closeSubpath()
                context.fill(flag, with: accent)
            case .community:
                let leftHead = Path(ellipseIn: CGRect(x: 5.5, y: 6.5, width: 6.5, height: 6.5))
                context.stroke(leftHead, with: outline, style: pen)
                var leftBody = Path()
                leftBody.move(to: CGPoint(x: 2.5, y: 22.5))
                leftBody.addCurve(to: CGPoint(x: 15, y: 22.5), control1: CGPoint(x: 2.5, y: 15.5), control2: CGPoint(x: 15, y: 15.5))
                context.stroke(leftBody, with: outline, style: pen)
                let rightHead = Path(ellipseIn: CGRect(x: 15.5, y: 8, width: 5.5, height: 5.5))
                context.stroke(rightHead, with: outline, style: pen)
                var rightBody = Path()
                rightBody.move(to: CGPoint(x: 14.5, y: 22.5))
                rightBody.addCurve(to: CGPoint(x: 25.5, y: 22.5), control1: CGPoint(x: 15, y: 16.8), control2: CGPoint(x: 25.5, y: 16.8))
                context.stroke(rightBody, with: outline, style: pen)
                var spark = Path()
                spark.move(to: CGPoint(x: 21, y: 2))
                for (x, y) in [(22.2, 4.3), (24.5, 5.5), (22.2, 6.7), (21, 9), (19.8, 6.7), (17.5, 5.5), (19.8, 4.3)] {
                    spark.addLine(to: CGPoint(x: x, y: y))
                }
                spark.closeSubpath()
                context.fill(spark, with: accent)
            case .leaders:
                let left = Path(roundedRect: CGRect(x: 3, y: 14, width: 6.5, height: 9.5), cornerRadius: 2)
                let center = Path(roundedRect: CGRect(x: 10.75, y: 9.5, width: 6.5, height: 14), cornerRadius: 2)
                let right = Path(roundedRect: CGRect(x: 18.5, y: 16.5, width: 6.5, height: 7), cornerRadius: 2)
                context.stroke(left, with: outline, style: pen)
                context.stroke(center, with: outline, style: pen)
                context.stroke(right, with: outline, style: pen)
                var crown = Path()
                crown.move(to: CGPoint(x: 10.5, y: 6.8))
                crown.addLine(to: CGPoint(x: 11.6, y: 3))
                crown.addLine(to: CGPoint(x: 14, y: 5.2))
                crown.addLine(to: CGPoint(x: 16.4, y: 3))
                crown.addLine(to: CGPoint(x: 17.5, y: 6.8))
                crown.closeSubpath()
                context.fill(crown, with: accent)
            case .you:
                let head = Path(ellipseIn: CGRect(x: 9, y: 3, width: 10, height: 10))
                context.stroke(head, with: outline, style: pen)
                var body = Path()
                body.move(to: CGPoint(x: 4, y: 23))
                body.addCurve(to: CGPoint(x: 24, y: 23), control1: CGPoint(x: 4, y: 13.7), control2: CGPoint(x: 24, y: 13.7))
                body.closeSubpath()
                context.stroke(body, with: outline, style: pen)
            }
        }
        .frame(width: 24, height: 24).accessibilityHidden(true)
    }
}

/// Pages run behind the tabs to the bottom of the screen, where the keyboard comes from. Ending them at
/// the tabs makes the system misjudge its height. What's on a page stays above the tabs, or above the
/// keyboard once that is higher.
private struct AboveTabs: ViewModifier {
    @Environment(\.tabsHeight) private var tabsHeight
    func body(content: Content) -> some View {
        GeometryReader { page in
            content.safeAreaPadding(.bottom, max(0, tabsHeight - page.safeAreaInsets.bottom))
        }
        .background { Theme.canvas.ignoresSafeArea() }
    }
}

extension View {
    /// For each page of a tab, the first one and every one opened from it.
    func aboveTabs() -> some View { modifier(AboveTabs()) }
}

extension EnvironmentValues {
    /// From the top of the tabs to the bottom of the screen.
    @Entry var tabsHeight: CGFloat = 106
}

struct GameNavigation: View {
    @Binding var selection: AppTab
    @State private var frame = CGRect.null
    /// Behind the keyboard, where the bright tab would shine through.
    @State private var covered = false
    @AppStorage("haptics") private var haptics = true
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @Namespace private var marker

    var body: some View {
        HStack(spacing: 4) {
            ForEach(AppTab.allCases, id: \.self) { tab in
                let active = selection == tab
                Button {
                    guard !active else { return }
                    selection = tab
                } label: {
                    VStack(spacing: 2) {
                        GameIcon(tab: tab, selected: active)
                        Text(tab.label).font(Theme.font(11, weight: .semibold, relativeTo: .caption2))
                            .lineLimit(1).minimumScaleFactor(0.72)
                    }
                    .padding(.horizontal, 2)
                    .foregroundStyle(active ? .white : Theme.secondary)
                    .frame(maxWidth: .infinity, minHeight: 52)
                    .background {
                        if active {
                            RoundedRectangle(cornerRadius: 13, style: .continuous)
                                .fill(Theme.cobalt)
                                .shadow(color: Theme.deepBlue, radius: 0, y: 3)
                                .matchedGeometryEffect(id: "selected", in: marker)
                        }
                    }
                    .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .accessibilityLabel(tab.label)
                .accessibilityIdentifier("gameTab." + tab.label)
                .accessibilityAddTraits(active ? .isSelected : [])
                .accessibilityShowsLargeContentViewer { Label(tab.label, systemImage: tab.systemSymbol) }
            }
        }
        .padding(.horizontal, 10).padding(.top, 9).padding(.bottom, 11)
        .dynamicTypeSize(...DynamicTypeSize.xxLarge)
        .frame(maxWidth: 540).frame(maxWidth: .infinity)
        .onGeometryChange(for: CGRect.self) { $0.frame(in: .global) } action: { frame = $0 }
        .opacity(covered ? 0 : 1)
        // Quick enough to be back before the keyboard uncovers them.
        .animation(reduceMotion ? nil : .easeOut(duration: 0.15), value: covered)
        .onReceive(NotificationCenter.default.publisher(for: UIResponder.keyboardWillShowNotification)) { note in
            covered = (note.userInfo?[UIResponder.keyboardFrameEndUserInfoKey] as? CGRect)?.contains(frame) == true
        }
        .onReceive(NotificationCenter.default.publisher(for: UIResponder.keyboardWillHideNotification)) { _ in covered = false }
        .background(Theme.canvas.ignoresSafeArea(edges: .bottom))
        .overlay(alignment: .top) { Rectangle().fill(Theme.line).frame(height: 1) }
        .animation(reduceMotion ? nil : .easeOut(duration: 0.17), value: selection)
        .sensoryFeedback(.selection, trigger: selection) { _, _ in haptics }
        .accessibilityElement(children: .contain)
        .accessibilityIdentifier("gameNavigation")
    }
}
