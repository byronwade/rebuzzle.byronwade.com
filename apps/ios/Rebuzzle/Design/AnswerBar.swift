import SwiftUI
import UIKit

/// Snapshot the reply before UIKit starts changing scroll visibility. Waiting for
/// keyboardWillShow loses the target when the keyboard would cover that reply.
struct AnswerFocus<ID: Hashable> {
    var newestInView: ID?
    private(set) var keptInView: ID?
    var focused = false {
        didSet {
            if focused != oldValue { keptInView = focused ? newestInView : nil }
        }
    }
}

/// The answer box and its key. It rests above the tabs and rides up on the keyboard, so nothing covers
/// what the player types and the puzzle above doesn't move.
struct AnswerBar<Key: View>: View {
    @Binding var text: String
    @Binding var focused: Bool
    var message: String?
    let fieldIdentifier: String
    let hideIdentifier: String
    let submit: () -> Void
    @ViewBuilder let key: Key
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @Environment(\.dynamicTypeSize) private var typeSize

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            // At the largest sizes a message here would leave no room for the puzzle. The page shows it.
            if let message, !typeSize.isAccessibilitySize {
                Notice(message: message).transition(.opacity)
            }
            HStack(spacing: 10) {
                field
                key
            }
        }
        .foregroundStyle(Theme.ink)
        .padding(.horizontal, 24).padding(.top, 8).padding(.bottom, 13)
        .frame(maxWidth: 600).frame(maxWidth: .infinity)
        // Down to the edge of the screen, so nothing shows between the bar and a moving keyboard.
        .background { Theme.canvas.ignoresSafeArea(edges: .bottom) }
        // No hard edge: the page fades out under the bar.
        .background(alignment: .top) {
            LinearGradient(colors: [Theme.canvas.opacity(0), Theme.canvas], startPoint: .top, endPoint: .bottom)
                .frame(height: 16).offset(y: -16).allowsHitTesting(false)
        }
        .animation(reduceMotion ? nil : .easeOut(duration: 0.15), value: message)
        // The box, its keys and the spinner travel as one piece, whatever changes on the way.
        .geometryGroup()
    }

    private var field: some View {
        // The hide key's place is kept free from the start, so the words never shift.
        GameField(text: $text, focused: $focused, label: "Your answer", prompt: "Your answer…",
                  returnKey: .go, trailingRoom: 36, identifier: fieldIdentifier, onReturn: submit)
            .overlay(alignment: .trailing) {
                if focused {
                    Button { focused = false } label: {
                        Image(systemName: "keyboard.chevron.compact.down")
                            .font(.system(size: 17, weight: .semibold))
                            .frame(width: 44, height: 44).contentShape(Rectangle())
                    }
                    .buttonStyle(.plain).foregroundStyle(Theme.secondary)
                    .padding(.trailing, 3)
                    .accessibilityLabel("Hide keyboard")
                    .accessibilityIdentifier(hideIdentifier)
                    .transition(.opacity)
                }
            }
            .animation(reduceMotion ? nil : .easeOut(duration: 0.15), value: focused)
    }
}

/// The key beside the answer box: a word, or its icon at the largest text sizes.
struct AnswerKey: View {
    var title = "Check"
    var icon = "arrow.right"
    var label = "Check answer"
    var primary = false
    let busy: Bool
    let action: () -> Void
    @Environment(\.dynamicTypeSize) private var typeSize

    var body: some View {
        Button(action: action) {
            // The word keeps its place while the spinner shows, so the box beside it keeps its width.
            ZStack {
                Group {
                    if typeSize.isAccessibilitySize {
                        Image(systemName: icon).font(.system(size: 24, weight: .bold))
                    } else {
                        Text(title).lineLimit(1).fixedSize()
                    }
                }
                .opacity(busy ? 0 : 1)
                if busy { ProgressView().tint(primary ? .white : Theme.canvas) }
            }
        }
        .buttonStyle(CommitStyle(primary: primary, wide: false))
        .accessibilityLabel(label)
    }
}

extension View {
    /// A Done key on top of the keyboard, for fields whose return key starts a new line.
    func doneKey(showing: Bool, identifier: String, close: @escaping () -> Void) -> some View {
        safeAreaInset(edge: .bottom, spacing: 0) {
            if showing {
                Button("Done", action: close)
                    .buttonStyle(KeyStyle(width: nil))
                    .accessibilityIdentifier(identifier)
                    .frame(maxWidth: .infinity, alignment: .trailing)
                    .padding(.horizontal, 20).padding(.vertical, 5)
                    .dynamicTypeSize(...DynamicTypeSize.accessibility1)
                    .background { Theme.canvas.ignoresSafeArea(edges: .bottom) }
                    .overlay(alignment: .top) { Rectangle().fill(Theme.line).frame(height: 1.25) }
                    .geometryGroup()
            }
        }
    }
}
