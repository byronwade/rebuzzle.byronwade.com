import XCTest
import RebuzzleCore
@testable import Rebuzzle

final class VisualTests: XCTestCase {
    func testStudioSaveBelongsToTheEditorThatStartedIt() throws {
        let json = #"""
        {"submission":{"id":"a","slug":"a","status":"draft","answer":"sunflower","explanation":"Sun plus flower.",
          "hints":[],"techniqueId":"compound_rebus","difficulty":5,"rebusPuzzle":"SUN + FLOWER"},
         "grade":{"ok":true,"score":92},"review":{"summary":"Nice clue."}}
        """#
        let response = try JSONDecoder().decode(StudioSaveResponse.self, from: Data(json.utf8))
        var draft = StudioDraftState()
        let original = draft.selection
        draft.finish(.success(response), for: original, submitted: false)
        XCTAssertEqual(draft.draftID, "a", "First save must adopt its assigned ID")
        XCTAssertNotNil(draft.statusBanner)

        draft = StudioDraftState(draftID: "b")
        draft.finish(.success(response), for: original, submitted: true)
        XCTAssertEqual(draft.draftID, "b", "The next save must still target board B")
        XCTAssertNil(draft.statusBanner)
        XCTAssertNil(draft.grade)
        XCTAssertNil(draft.review)

        draft = StudioDraftState(draftID: "a")
        draft.finish(.failure(URLError(.timedOut)), for: original, submitted: true)
        XCTAssertNil(draft.error, "Reopening A must not restore an earlier request’s error")
        let current = draft.selection
        draft.finish(.success(response), for: current, submitted: true)
        XCTAssertEqual(draft.grade?.score, 92)
        XCTAssertEqual(draft.review?.summary, "Nice clue.")
    }

    func testEditorRetainsWebCanvasWhenOnlyTheAnswerChanges() throws {
        let json = #"""
        {"layout":"free","freeCanvasHeight":876,"caption":"Study the gaps","layers":[
          {"kind":"text","content":"SKY","x":0,"y":17.25,"emphasis":"large"},
          {"kind":"pictogram","concept":"bee","role":"sound","assetId":"bee","emojiFallback":"🐝","x":38.5,"y":100},
          {"kind":"operator","symbol":"+","x":80,"y":0},
          {"kind":"image","src":"https://example.com/clue.png","prompt":"A small house","alt":"A house","x":51.8,"y":61}
        ]}
        """#
        let original = try JSONDecoder().decode(PuzzleVisual.self, from: Data(json.utf8))
        let pieces = try XCTUnwrap(original.layers).map { StudioBoardPiece(layer: $0) }
        let preview = PuzzleVisual(layout: original.layout, freeCanvasHeight: original.freeCanvasHeight,
                                   caption: original.caption, layers: pieces.map(\.visualLayer))
        let payload = try preview.studioFields()
        let expected = try XCTUnwrap(JSONSerialization.jsonObject(with: Data(json.utf8)) as? NSDictionary)
        XCTAssertEqual(payload as NSDictionary, expected)
        let row = PuzzleVisual(layout: "row", freeCanvasHeight: 876, layers: [
            StudioBoardPiece(kind: "text", text: "SUN").visualLayer,
        ])
        let auto = try row.studioFields()
        XCTAssertNil(auto["freeCanvasHeight"])
        XCTAssertNil((auto["layers"] as? [[String: Any]])?.first?["x"])
    }

    func testBoardSwitchFailureAndLateResponsesCannotMislabelRankings() throws {
        let json = #"""
        {"board":"allTime","players":[{"id":"a","name":"Ace","level":4,"points":198,"streak":1}],
         "you":{"id":"a","name":"Ace","level":4,"points":198,"streak":1,"rank":1}}
        """#
        let scores = try JSONDecoder().decode(LeaderboardResponse.self, from: Data(json.utf8))
        var selection = LeaderboardSelection()
        let first = selection.begin()
        selection.finish(first, with: scores)
        XCTAssertEqual(selection.result?.players.count, 1)
        XCTAssertEqual(selection.result?.you?.rank, 1)
        let refresh = selection.begin()
        selection.select(.streak)
        XCTAssertNil(selection.result)
        let request = selection.begin()
        selection.finish(refresh, with: scores)
        XCTAssertTrue(selection.loading)
        selection.finish(request, with: nil)
        XCTAssertTrue(selection.failed)
        XCTAssertNil(selection.result)
        let retry = selection.begin()
        XCTAssertFalse(selection.failed)
        selection.finish(retry, with: scores)
        XCTAssertTrue(selection.failed, "A points response is not a streak board")
        selection.select(.allTime)
        let abandoned = selection.begin()
        selection.select(.week)
        selection.select(.allTime)
        let newest = selection.begin()
        selection.finish(abandoned, with: scores)
        XCTAssertTrue(selection.loading)
        XCTAssertNil(selection.result)
        selection.finish(newest, with: scores)
        XCTAssertFalse(selection.loading)
        XCTAssertEqual(selection.result?.you?.id, "a")
    }

    func testMalformedSVGSelectsEmojiFallback() {
        XCTAssertEqual(PictogramContent.resolve(svg: "<svg><path", fallback: "☀️"), .fallback("☀️"))
    }

    func testStrippedSVGSelectsEmojiFallback() {
        let source = #"<svg><image href="https://example.com/clue.png"/></svg>"#
        XCTAssertEqual(PictogramContent.resolve(svg: source, fallback: "🌳"), .fallback("🌳"))
    }

    func testValidGeometryUsesSanitizedSVG() {
        let source = #"<svg viewBox="0 0 10 10"><script>alert(1)</script><path d="M0 0 L10 10"/></svg>"#
        guard case .svg(let sanitized) = PictogramContent.resolve(svg: source, fallback: "↗️") else {
            return XCTFail("Valid geometry should remain a vector clue")
        }
        XCTAssertTrue(sanitized.contains("M0 0 L10 10"))
        XCTAssertFalse(sanitized.contains("script"))
    }
}

extension VisualTests {
    func testCanonicalPictogramInkFollowsThemeWithoutChangingSemanticColors() {
        let svg = ##"<svg viewBox="0 0 24 24" stroke="#1a1f1c" fill="none"><path d="M0 0L24 24"/><circle cx="3" cy="3" r="2" fill="red"/></svg>"##
        let safe = SVGGeometry.sanitize(svg)
        XCTAssertTrue(safe.contains("stroke=\"currentColor\""))
        XCTAssertTrue(safe.contains("fill=\"none\""))
        XCTAssertTrue(safe.contains("fill=\"red\""))
    }

    @MainActor func testDailyShareCardRendersExactPNGAndSafeTextFallback() throws {
        let summary = try dailyShareSummary(solved: true)
        let png = try XCTUnwrap(DailyResultShareCardRenderer.renderPNG(summary: summary))
        let image = try XCTUnwrap(UIImage(data: png))
        XCTAssertEqual(image.cgImage?.width, 1080)
        XCTAssertEqual(image.cgImage?.height, 1350)
        XCTContext.runActivity(named: "Rendered Rebuzzle result card") { activity in
            let attachment = XCTAttachment(image: image)
            attachment.name = "Rebuzzle share card · 1080×1350"
            attachment.lifetime = .keepAlways
            activity.add(attachment)
        }

        XCTAssertTrue(summary.shareText.contains("Solved in 1/3"))
        XCTAssertFalse(summary.shareText.contains("private-answer"))
        XCTAssertFalse(summary.shareText.contains("private-guess"))
        XCTAssertFalse(summary.shareText.contains("private-explanation"))
    }

    @MainActor func testDailyShareSummaryUsesDistinctCopyForRevealedRun() throws {
        let summary = try dailyShareSummary(solved: false)
        XCTAssertTrue(summary.shareText.contains("The answer was revealed"))
        XCTAssertFalse(summary.shareText.contains("Solved in"))
        XCTAssertFalse(summary.shareText.contains("private-answer"))
    }

    @MainActor func testDailyShareCardRejectsArtifactFromDifferentSummary() throws {
        let current = try dailyShareSummary(solved: true)
        let previous = try dailyShareSummary(solved: false)
        let png = Data([1, 2, 3])

        XCTAssertEqual(
            DailyResultShareCardRenderer.matchingPNG(png, renderedFor: current, current: current),
            png
        )
        XCTAssertNil(
            DailyResultShareCardRenderer.matchingPNG(png, renderedFor: previous, current: current)
        )
        XCTAssertNil(
            DailyResultShareCardRenderer.matchingPNG(png, renderedFor: nil, current: current)
        )
    }

    private func dailyShareSummary(solved: Bool) throws -> DailyShareSummary {
        var session = GameSession(puzzleId: "private-puzzle-id", puzzleDate: "2026-10-27")
        session.attempts = [Guess(guess: "private-guess", correct: solved, attemptNumber: 1)]
        session.maxAttempts = 3
        session.hintsUsed = 1
        session.gameOver = true
        session.wasSuccessful = solved
        session.answer = "private-answer"
        session.explanation = "private-explanation"
        return try XCTUnwrap(session.dailyShareSummary)
    }
}
