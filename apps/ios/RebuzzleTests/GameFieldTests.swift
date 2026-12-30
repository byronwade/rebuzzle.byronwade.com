import SwiftUI
import XCTest
@testable import Rebuzzle

@MainActor final class GameFieldTests: XCTestCase {
    private enum Field { case name, word }

    private struct Form: View {
        @State private var focus: Field?
        @State private var name = ""
        @State private var word = ""
        var body: some View {
            VStack {
                GameField(text: $name, focused: $focus.equals(.name), label: "Name", prompt: "Name",
                          kind: .nickname, identifier: "name") { focus = .word }
                GameField(text: $word, focused: $focus.equals(.word), label: "Word", prompt: "Word",
                          kind: .password, identifier: "word") { focus = nil }
            }
        }
    }

    func testReplyTargetLastsForOneKeyboardPresentation() {
        var focus = AnswerFocus<Int>()
        focus.newestInView = 3
        focus.focused = true
        // The visible area shrinks before keyboardWillShow is delivered.
        focus.newestInView = nil
        focus.focused = true
        XCTAssertEqual(focus.keptInView, 3)
        focus.focused = false
        XCTAssertNil(focus.keptInView)
        // On the next focus the player has scrolled back to the clue.
        focus.focused = true
        focus.newestInView = 3
        XCTAssertNil(focus.keptInView)
    }

    func testReturnWhileComposingDoesNotAdvanceTheForm() async throws {
        let scene = try XCTUnwrap(UIApplication.shared.connectedScenes.first as? UIWindowScene)
        let window = UIWindow(windowScene: scene)
        window.rootViewController = UIHostingController(rootView: Form())
        window.makeKeyAndVisible()
        defer { window.isHidden = true }
        try await wait { fields(in: window).count == 2 }
        let name = try XCTUnwrap(fields(in: window).first { $0.accessibilityIdentifier == "name" })
        XCTAssertTrue(name.becomeFirstResponder())
        name.setMarkedText("に", selectedRange: NSRange(location: 1, length: 0))
        XCTAssertNotNil(name.markedTextRange)
        XCTAssertEqual(name.delegate?.textFieldShouldReturn?(name), false)
        // Give an erroneous handoff time to reach the next field.
        try await Task.sleep(for: .milliseconds(100))
        XCTAssertTrue(name.isFirstResponder)
        XCTAssertNotNil(name.markedTextRange)
        name.unmarkText()
        XCTAssertEqual(name.delegate?.textFieldShouldReturn?(name), false)
        try await wait { !name.isFirstResponder }
    }

    /// Letting go before the next field takes over makes the keyboard drop and come back.
    func testReturnHandsTheKeyboardOverWithoutLettingGo() async throws {
        let scene = try XCTUnwrap(UIApplication.shared.connectedScenes.first as? UIWindowScene)
        let window = UIWindow(windowScene: scene)
        window.rootViewController = UIHostingController(rootView: Form())
        window.makeKeyAndVisible()
        defer { window.isHidden = true }
        try await wait { fields(in: window).count == 2 }
        let name = try XCTUnwrap(fields(in: window).first { $0.accessibilityIdentifier == "name" })
        let word = try XCTUnwrap(fields(in: window).first { $0.accessibilityIdentifier == "word" })
        XCTAssertTrue(name.becomeFirstResponder())
        name.insertText("Eve")

        // By the end of the turn in which one field lets go, the other has to have the keyboard.
        var gaps = 0
        let watching = NotificationCenter.default.addObserver(forName: UITextField.textDidEndEditingNotification, object: name, queue: nil) { _ in
            Task { @MainActor in if !word.isFirstResponder { gaps += 1 } }
        }
        defer { NotificationCenter.default.removeObserver(watching) }
        XCTAssertEqual(name.delegate?.textFieldShouldReturn?(name), false)
        try await wait { word.isFirstResponder }
        XCTAssertEqual(gaps, 0)
        XCTAssertEqual(name.text, "Eve")

        // The last field puts it away.
        XCTAssertEqual(word.delegate?.textFieldShouldReturn?(word), false)
        try await wait { !word.isFirstResponder }
        XCTAssertFalse(name.isFirstResponder)
    }

    private func fields(in view: UIView) -> [UITextField] {
        view.subviews.flatMap { view in (view as? UITextField).map { [$0] } ?? fields(in: view) }
    }

    private func wait(until done: () -> Bool) async throws {
        for _ in 0..<300 where !done() { try await Task.sleep(for: .milliseconds(10)) }
        XCTAssertTrue(done())
    }
}
