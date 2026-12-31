import SwiftUI

// Thorbis Design System (https://design.thorbis.com) — warm cream on a cool void,
// Cream canvas, paper panels and ink outlines. Blue keys mark the primary action.
enum Theme {
    static let canvas = adaptive(light: 0xF7F4EE, dark: 0x0A0A0A)
    static let stampInk = Color(hex: 0x201B14)
    static let deepBlue = Color(hex: 0x1E3F99)
    static let sun = Color(hex: 0xEAB842)
    static let line = adaptive(light: 0xE3DDD3, dark: 0x2E2E2D)
    static let outline = adaptive(light: 0xD8D1C5, dark: 0x333331)
    static let keyEdge = adaptive(light: 0x706C67, dark: 0x767573)
    static let keyTint = adaptive(light: 0xEFF2F8, dark: 0x191D25)
    static let softBlue = adaptive(light: 0xEDE9E2, dark: 0x111111)
    static let panel = adaptive(light: 0xFDFCFA, dark: 0x171717)
    static let field = adaptive(light: 0xEDE9E2, dark: 0x080808)
    static let ink = adaptive(light: 0x201B14, dark: 0xF7F4EE)
    static let secondary = adaptive(light: 0x5E5A54, dark: 0xB7B7B7)
    static let accent = adaptive(light: 0x2153D4, dark: 0x6E94F2)
    static let cobalt = Color(hex: 0x3A6AE0)
    static let success = adaptive(light: 0x217343, dark: 0x3DC276)
    static let reward = adaptive(light: 0x9C5F08, dark: 0xF6BE3B)
    static let error = adaptive(light: 0xC43B21, dark: 0xEC6E55)
    // Medals and rank emblems keep Thorbis palette mixes in both appearances.
    static let medalGold = Color(hex: 0xEAB842)
    static let medalBlue = Color(hex: 0x3A6AE0)
    static let medalEdge = Color(hex: 0x1E3F99)
    static func font(_ size: CGFloat, weight: Font.Weight = .regular, relativeTo: Font.TextStyle = .body) -> Font {
        Font.custom("Inter-Regular", size: size, relativeTo: relativeTo).weight(weight)
    }
    /// Thorbis display voice: Inter semibold, tracked tight at display sizes.
    static func display(_ size: CGFloat) -> Font {
        Font.custom("Inter-Regular", size: size, relativeTo: .largeTitle).weight(.semibold)
    }
    private static func adaptive(light: UInt32, dark: UInt32) -> Color {
        Color(uiColor: UIColor { traits in
            let hex = traits.userInterfaceStyle == .dark ? dark : light
            return UIColor(red: CGFloat((hex >> 16) & 255) / 255, green: CGFloat((hex >> 8) & 255) / 255, blue: CGFloat(hex & 255) / 255, alpha: 1)
        })
    }
}
extension Color {
    init(hex: UInt32) {
        self.init(red: Double((hex >> 16) & 255) / 255, green: Double((hex >> 8) & 255) / 255, blue: Double(hex & 255) / 255)
    }
}
struct CommitStyle: ButtonStyle {
    var primary = false
    var wide = true
    @Environment(\.isEnabled) private var enabled
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    func makeBody(configuration: Configuration) -> some View {
        configuration.label.font(Theme.font(16, weight: .semibold))
            .padding(.horizontal, 12).padding(.vertical, 6)
            .frame(minWidth: wide ? nil : 62, maxWidth: wide ? .infinity : nil, minHeight: 52)
            .foregroundStyle(primary ? Color.white : Theme.canvas)
            .background(primary ? (configuration.isPressed ? Theme.deepBlue : Theme.cobalt) : Theme.ink,
                        in: RoundedRectangle(cornerRadius: 10))
            .overlay(RoundedRectangle(cornerRadius: 10).strokeBorder(Theme.ink.opacity(0.14), lineWidth: 1))
            .compositingGroup()
            .shadow(color: primary ? Theme.deepBlue : Theme.ink.opacity(0.28),
                    radius: 0, y: enabled && !configuration.isPressed ? 3 : 0)
            .opacity(enabled ? 1 : 0.56)
            .offset(y: configuration.isPressed && !reduceMotion ? 2 : 0)
            .animation(reduceMotion ? nil : .easeOut(duration: 0.12), value: configuration.isPressed)
    }
}
/// The box around a note of several lines. One-line fields use `GameField`.
struct NoteStyle: ViewModifier {
    var focused: Bool
    var focus: () -> Void
    func body(content: Content) -> some View {
        content.font(Theme.font(17)).padding(16).fieldBox(focused: focused)
            // The padded box reads as the field, so a tap anywhere in it should focus.
            .contentShape(RoundedRectangle(cornerRadius: 10))
            .simultaneousGesture(TapGesture().onEnded(focus))
    }
}
extension Animation {
    /// The spring the system moves its keyboard with.
    static let keyboard = Animation.interpolatingSpring(mass: 3, stiffness: 1000, damping: 500)
}
extension View {
    /// Planar Thorbis sheet with a 1pt hairline rim and 14pt radius.
    func gameCard() -> some View {
        let shape = RoundedRectangle(cornerRadius: 14)
        return frame(maxWidth: .infinity, alignment: .leading)
            .padding(16).background(Theme.panel, in: shape)
            .overlay(shape.strokeBorder(Theme.line, lineWidth: 1))
    }
    /// Quiet planar Thorbis sheet.
    func panel() -> some View {
        let shape = RoundedRectangle(cornerRadius: 14)
        return frame(maxWidth: .infinity, alignment: .leading)
            .padding(16).background(Theme.panel, in: shape)
            .overlay(shape.strokeBorder(Theme.line, lineWidth: 1))
    }
}
struct SectionHeading: View {
    let title: String
    var body: some View {
        Text(title).font(Theme.font(20, weight: .medium, relativeTo: .title3))
            .fixedSize(horizontal: false, vertical: true)
            .accessibilityAddTraits(.isHeader)
    }
}
struct Eyebrow: View {
    let text: String
    var body: some View { Text(text).font(Theme.font(12, weight: .medium, relativeTo: .caption)).foregroundStyle(Theme.secondary) }
}
struct Page<Content: View>: View {
    var spacing: CGFloat = 24
    /// Leaves a gap between a field and the keyboard. It has to cover the padding below a note's last
    /// line as well, because SwiftUI keeps that line in view, not the box around it.
    var holdsField = false
    /// The id of what has to stay above the keyboard: the field being filled in or the newest reply.
    var inView: AnyHashable?
    /// The entire multiline editor needs to fit above its Done bar.
    var focusedNote: AnyHashable?
    @ViewBuilder var content: Content
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    var body: some View {
        ScrollViewReader { scroll in
            ScrollView {
                VStack(alignment: .leading, spacing: spacing) { content }
                    .padding(.horizontal, 24).padding(.vertical, 20).frame(maxWidth: 600).frame(maxWidth: .infinity)
            }
            .scrollDismissesKeyboard(.interactively)
            .safeAreaInset(edge: .bottom, spacing: 0) {
                Color.clear.frame(height: holdsField ? 28 : 0).accessibilityHidden(true)
            }
            // The page moves in step with the keyboard, not after it.
            .onScrollGeometryChange(for: CGFloat.self) { $0.contentInsets.bottom } action: { old, new in
                if new > old { follow(scroll) }
            }
            .onChange(of: focusedNote ?? inView) { if holdsField { follow(scroll) } }
            // On a quick refocus UIKit can finish scrolling to the caret after the
            // first inset change. Align the padded editor with the final inset.
            .onReceive(NotificationCenter.default.publisher(for: UIResponder.keyboardDidShowNotification)) { _ in
                guard let focusedNote else { return }
                withAnimation(reduceMotion ? nil : .easeOut(duration: 0.12)) {
                    scroll.scrollTo(focusedNote, anchor: .bottom)
                }
            }
        }
        // Behind the keyboard too: it moves, and nothing white may show while it does.
        .background { Theme.canvas.ignoresSafeArea() }
        .foregroundStyle(Theme.ink)
    }
    private func follow(_ scroll: ScrollViewProxy) {
        guard let target = focusedNote ?? inView else { return }
        // A reply can be taller than the remaining space. Keep its last line above the
        // answer bar. For forms, move only as far as needed to reveal the current field.
        withAnimation(reduceMotion ? nil : .keyboard) {
            scroll.scrollTo(target, anchor: holdsField && focusedNote == nil ? nil : .bottom)
        }
    }
}
struct Notice: View {
    let message: String
    var body: some View { Label(message, systemImage: "info.circle").font(Theme.font(14)).foregroundStyle(Theme.secondary).fixedSize(horizontal: false, vertical: true).accessibilityElement(children: .combine) }
}
