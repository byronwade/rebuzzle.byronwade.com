import SwiftUI
import UIKit

/// A one-line text box. SwiftUI's own field always puts the keyboard away on return, so "next" would
/// close and reopen it. Here the return key does only what the page asks for, and the whole box is the
/// field: a tap anywhere in it starts typing, and all of it is kept clear of the keyboard.
struct GameField: View {
    /// What belongs in the box. It decides the keyboard and what the system offers to fill in.
    enum Kind { case answer, nickname, email, signInEmail, password, newPassword }

    @Binding var text: String
    @Binding var focused: Bool
    let label: String
    let prompt: String
    var kind = Kind.answer
    var returnKey = UIReturnKeyType.next
    /// Kept free of words at the end of the box, for a control on top of it.
    var trailingRoom: CGFloat = 0
    let identifier: String
    let onReturn: () -> Void

    var body: some View {
        TextBox(text: $text, focused: $focused, label: label, prompt: prompt, kind: kind, returnKey: returnKey,
                trailingRoom: trailingRoom, identifier: identifier, onReturn: onReturn)
            .fieldBox(focused: focused)
    }
}

extension View {
    /// Recessed Thorbis field well (10pt radius, 1pt rim, electric blue focus ring + halo).
    func fieldBox(focused: Bool) -> some View {
        let box = RoundedRectangle(cornerRadius: 10)
        return background(Theme.field, in: box)
            .overlay(box.strokeBorder(focused ? Theme.accent : Theme.outline, lineWidth: 1))
            .overlay(box.stroke(focused ? Theme.accent.opacity(0.22) : .clear, lineWidth: 7).padding(-3.5))
    }
}

extension Binding {
    /// On while this holds `value`. Turning it off clears it, unless another value has taken over.
    func equals<Choice: Hashable & Sendable>(_ value: Choice) -> Binding<Bool> where Value == Choice? {
        Binding<Bool>(
            get: { wrappedValue == value },
            set: { on in
                if on { wrappedValue = value } else if wrappedValue == value { wrappedValue = nil }
            }
        )
    }
}

private struct TextBox: UIViewRepresentable {
    @Binding var text: String
    @Binding var focused: Bool
    let label: String
    let prompt: String
    let kind: GameField.Kind
    let returnKey: UIReturnKeyType
    let trailingRoom: CGFloat
    let identifier: String
    let onReturn: () -> Void

    func makeCoordinator() -> Coordinator { Coordinator(self) }

    func makeUIView(context: Context) -> InsetTextField {
        let field = InsetTextField()
        field.delegate = context.coordinator
        field.addTarget(context.coordinator, action: #selector(Coordinator.edited), for: .editingChanged)
        field.setContentCompressionResistancePriority(.defaultLow, for: .horizontal)
        field.textColor = UIColor(Theme.ink)
        field.tintColor = UIColor(Theme.accent)
        field.returnKeyType = returnKey
        field.accessibilityLabel = label
        field.accessibilityIdentifier = identifier
        field.attributedPlaceholder = NSAttributedString(string: prompt, attributes: [.foregroundColor: UIColor(Theme.secondary)])
        field.autocorrectionType = .no
        field.spellCheckingType = .no
        field.autocapitalizationType = .none
        switch kind {
        case .answer: break
        case .nickname: field.textContentType = .nickname; field.autocapitalizationType = .words
        case .email: field.textContentType = .emailAddress; field.keyboardType = .emailAddress
        case .signInEmail: field.textContentType = .username; field.keyboardType = .emailAddress
        case .password: field.textContentType = .password; field.isSecureTextEntry = true
        case .newPassword: field.textContentType = .newPassword; field.isSecureTextEntry = true
        }
        return field
    }

    func updateUIView(_ field: InsetTextField, context: Context) {
        context.coordinator.box = self
        if field.typeSize != context.environment.dynamicTypeSize {
            field.typeSize = context.environment.dynamicTypeSize
            field.font = Self.font(at: context.environment.dynamicTypeSize)
        }
        field.insets.right = 16 + trailingRoom
        // Replacing marked text would discard an in-progress composition and its caret.
        if field.markedTextRange == nil, field.text != text { field.text = text }
        context.coordinator.follow(field)
    }

    func sizeThatFits(_ proposal: ProposedViewSize, uiView field: InsetTextField, context: Context) -> CGSize? {
        let line = (field.font ?? Self.font(at: context.environment.dynamicTypeSize)).lineHeight
        return CGSize(width: proposal.replacingUnspecifiedDimensions().width, height: max(54, ceil(line) + 32))
    }

    private static func font(at size: DynamicTypeSize) -> UIFont {
        UIFontMetrics(forTextStyle: .body).scaledFont(
            for: UIFont(name: "Inter-Regular", size: 17) ?? .systemFont(ofSize: 17),
            compatibleWith: UITraitCollection(preferredContentSizeCategory: UIContentSizeCategory(size))
        )
    }

    @MainActor final class Coordinator: NSObject, UITextFieldDelegate {
        /// A pending handoff in one scene must not keep a field in another scene active.
        private static let next = NSMapTable<UIWindow, UITextField>.weakToWeakObjects()
        var box: TextBox

        init(_ box: TextBox) { self.box = box }

        @objc func edited(_ field: UITextField) { box.text = field.text ?? "" }

        func textFieldDidBeginEditing(_ field: UITextField) { if !box.focused { box.focused = true } }
        func textFieldDidEndEditing(_ field: UITextField) { if box.focused { box.focused = false } }
        func textFieldShouldReturn(_ field: UITextField) -> Bool {
            // Return can confirm a candidate on an input method keyboard.
            if field.markedTextRange == nil { box.onReturn() }
            return false
        }

        /// Brings the keyboard in line with `focused` right after this update. A field that loses it to
        /// another one waits for that one, because letting go first would drop the keyboard.
        func follow(_ field: UITextField) {
            guard let window = field.window, box.focused != field.isFirstResponder else { return }
            if box.focused { Self.next.setObject(field, forKey: window) }
            Task { @MainActor in
                let next = Self.next.object(forKey: window)
                if next === field {
                    Self.next.removeObject(forKey: window)
                    if box.focused, field.window === window, !field.becomeFirstResponder() { box.focused = false }
                } else if next == nil, !box.focused, field.isFirstResponder {
                    field.resignFirstResponder()
                }
            }
        }
    }
}

/// The padding belongs to the field, so its frame is the box the player sees.
private final class InsetTextField: UITextField {
    var typeSize: DynamicTypeSize?
    var insets = UIEdgeInsets(top: 0, left: 16, bottom: 0, right: 16) {
        didSet { if insets != oldValue { setNeedsLayout() } }
    }
    override func textRect(forBounds bounds: CGRect) -> CGRect { super.textRect(forBounds: bounds.inset(by: insets)) }
    override func editingRect(forBounds bounds: CGRect) -> CGRect { super.editingRect(forBounds: bounds.inset(by: insets)) }
}
