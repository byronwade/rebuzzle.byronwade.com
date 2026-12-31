import SwiftUI
import XCTest
import RebuzzleCore
@testable import Rebuzzle

/// Answers every request and counts them. A held progress request waits until the test releases it.
private final class ProgressServer: URLProtocol, @unchecked Sendable {
    typealias Answer = (URLRequest) -> (status: Int, body: String)
    private static let lock = NSLock()
    nonisolated(unsafe) private static var answer: Answer = { _ in (404, "{}") }
    nonisolated(unsafe) private static var heldPath: String?
    nonisolated(unsafe) private static var held: [ProgressServer] = []
    nonisolated(unsafe) private static var received: [String] = []
    nonisolated(unsafe) private static var lastBody: Data?

    static func start(_ answer: @escaping Answer) {
        lock.withLock {
            Self.answer = answer
            heldPath = nil
            held = []
            received = []
            lastBody = nil
        }
    }
    static func change(_ answer: @escaping Answer) { lock.withLock { Self.answer = answer } }
    static func hold(_ value: Bool, path: String = "/api/user/progress") {
        lock.withLock { heldPath = value ? path : nil }
    }
    static func release() {
        let waiting = lock.withLock {
            defer { held = [] }
            return held
        }
        waiting.forEach { $0.finish() }
    }
    static var body: [String: String]? {
        lock.withLock { lastBody }.flatMap { try? JSONDecoder().decode([String: String].self, from: $0) }
    }
    static func count(_ call: String) -> Int { lock.withLock { received.filter { $0 == call }.count } }

    private var response: (status: Int, body: String) = (404, "{}")
    override class func canInit(with request: URLRequest) -> Bool { true }
    override class func canonicalRequest(for request: URLRequest) -> URLRequest { request }
    override func startLoading() {
        let path = request.url!.path
        let body = requestBodyData(request)
        let waits = Self.lock.withLock {
            response = Self.answer(request)
            Self.received.append("\(request.httpMethod ?? "GET") \(path)")
            Self.lastBody = body
            guard path == Self.heldPath else { return false }
            Self.held.append(self)
            return true
        }
        if !waits { finish() }
    }
    override func stopLoading() {}
    private func finish() {
        client?.urlProtocol(self, didReceive: HTTPURLResponse(url: request.url!, statusCode: response.status, httpVersion: nil, headerFields: ["Content-Type": "application/json"])!, cacheStoragePolicy: .notAllowed)
        client?.urlProtocol(self, didLoad: Data(response.body.utf8))
        client?.urlProtocolDidFinishLoading(self)
    }
}

private func plainPayload(xp: Int) -> String {
    """
    {"asOfPuzzleDate":"2026-10-26","currentWeekStart":"2026-10-26","currentWeekEnd":"2026-11-01","summary":{"totalXP":\(xp),"level":1,"xpIntoLevel":\(xp),"finishes":1,"solves":1,"firstGuessSolves":0,"unassistedSolves":0,"completedThisWeek":1,"badges":["first-finish"]},"recentEntries":[],"backfill":{"status":"complete"}}
    """
}

private let payloadWithoutSummary = #"{"asOfPuzzleDate":"2026-10-26","currentWeekStart":"2026-10-26","currentWeekEnd":"2026-11-01","summary":null,"recentEntries":[],"backfill":{"status":"in_progress"}}"#

private let getProgress = "GET /api/user/progress"
private let patchProgress = "PATCH /api/user/progress"

@MainActor final class ProgressionTests: XCTestCase {
    private var root = URL.temporaryDirectory
    private var storage = LocalStore()

    override func setUp() async throws {
        root = URL.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        storage = LocalStore(root: root)
    }
    override func tearDown() async throws { try? FileManager.default.removeItem(at: root) }

    private func makeModel() throws -> AppModel {
        let configuration = URLSessionConfiguration.ephemeral
        configuration.protocolClasses = [ProgressServer.self]
        let model = AppModel(
            api: APIClient(deviceID: "progression-test", session: URLSession(configuration: configuration)),
            storage: storage,
            credentials: CredentialStore(inMemory: true)
        )
        model.api.token = "alice-token"
        model.player = try JSONDecoder().decode(Player.self, from: Data(#"{"id":"alice","username":"Alice","isGuest":false}"#.utf8))
        return model
    }
    private func saved() throws -> JourneyProgressSnapshot? {
        try storage.load(JourneyProgressSnapshot.self, key: "journey:alice")
    }
    /// One response from the shared sample file, as JSON.
    private func sample(_ name: String, evaluatedAt: String? = nil) throws -> String {
        let url = try XCTUnwrap(Bundle(for: Self.self).url(forResource: "journey-progress", withExtension: "json"))
        let samples = try XCTUnwrap(JSONSerialization.jsonObject(with: Data(contentsOf: url)) as? [String: [String: Any]])
        var response = try XCTUnwrap(samples[name])
        if let evaluatedAt, var progression = response["progression"] as? [String: Any] {
            progression["evaluatedAt"] = evaluatedAt
            response["progression"] = progression
        }
        return try String(decoding: JSONSerialization.data(withJSONObject: response), as: UTF8.self)
    }
    /// Serves `sample` and takes the PATCH, unless `patchStatus` says otherwise.
    private func serve(_ sample: String, patchStatus: Int = 200) -> ProgressServer.Answer {
        { request in
            request.httpMethod == "PATCH" ? (patchStatus, #"{"success":true}"#) : (200, sample)
        }
    }
    private func waitForRequest(_ call: String) async throws {
        for _ in 0..<500 where ProgressServer.count(call) == 0 { try await Task.sleep(for: .milliseconds(10)) }
        XCTAssertEqual(ProgressServer.count(call), 1, call)
    }

    func testLatePlusDoesNotFollowSignOutAndSignInToTheSameAccount() async throws {
        ProgressServer.start { request in
            (200, request.url!.path == "/api/user/plus"
                ? #"{"success":true,"hasPlus":true,"linkedAccount":true}"#
                : #"{"success":true}"#)
        }
        ProgressServer.hold(true, path: "/api/user/plus")
        let model = try makeModel()
        let player = model.player
        let refresh = Task { await model.syncAccountPlusStatus() }
        try await waitForRequest("GET /api/user/plus")
        await model.signOut()
        XCTAssertNil(model.player)
        // Even a reused bearer for the same ID belongs to a new session.
        model.api.token = "alice-token"
        model.player = player
        ProgressServer.release()
        await refresh.value
        XCTAssertFalse(model.accountHasPlus)
        await model.syncJournal()
        XCTAssertEqual(ProgressServer.count("GET /api/user/journal"), 0)
    }

    func testPlusIsKeptOfflineOnlyForTheCurrentPlayer() async throws {
        ProgressServer.start { _ in (200, #"{"success":true,"hasPlus":true,"linkedAccount":true}"#) }
        let model = try makeModel()
        await model.syncAccountPlusStatus()
        XCTAssertTrue(model.accountHasPlus)
        ProgressServer.change { _ in (503, "{}") }
        await model.syncAccountPlusStatus()
        XCTAssertTrue(model.accountHasPlus)

        model.api.token = "bob-token"
        model.player = try JSONDecoder().decode(Player.self, from: Data(#"{"id":"bob","username":"Bob","isGuest":false}"#.utf8))
        XCTAssertFalse(model.accountHasPlus)
        await model.syncAccountPlusStatus()
        XCTAssertFalse(model.accountHasPlus)
        await model.syncJournal()
        XCTAssertEqual(ProgressServer.count("GET /api/user/journal"), 0)
    }

    func testLatePlusDoesNotFollowAChangedBearer() async throws {
        ProgressServer.start { _ in (200, #"{"success":true,"hasPlus":true,"linkedAccount":true}"#) }
        ProgressServer.hold(true, path: "/api/user/plus")
        let model = try makeModel()
        let refresh = Task { await model.syncAccountPlusStatus() }
        try await waitForRequest("GET /api/user/plus")
        model.api.token = "rotated-token"
        ProgressServer.release()
        await refresh.value
        XCTAssertFalse(model.accountHasPlus)
    }

    func testNewerPlusStatusTakesPrecedenceOverASlowRefresh() async throws {
        ProgressServer.start { _ in (200, #"{"success":true,"hasPlus":true,"linkedAccount":true}"#) }
        ProgressServer.hold(true, path: "/api/user/plus")
        let model = try makeModel()
        let refresh = Task { await model.syncAccountPlusStatus() }
        try await waitForRequest("GET /api/user/plus")
        ProgressServer.hold(false)
        ProgressServer.change { _ in (200, #"{"success":true,"hasPlus":false,"linkedAccount":true}"#) }
        await model.syncAccountPlusStatus()
        ProgressServer.release()
        await refresh.value
        XCTAssertEqual(ProgressServer.count("GET /api/user/plus"), 2)
        XCTAssertFalse(model.accountHasPlus)
    }

    func testAnOlderResponseIsNotSavedOverANewerOne() async throws {
        ProgressServer.start { _ in (200, plainPayload(xp: 100)) }
        ProgressServer.hold(true)
        let model = try makeModel()
        let older = Task { await model.refreshJourneyProgress() }
        try await waitForRequest(getProgress)

        ProgressServer.hold(false)
        ProgressServer.change { _ in (200, plainPayload(xp: 250)) }
        await model.refreshJourneyProgress()
        ProgressServer.release()
        await older.value

        XCTAssertEqual(model.journeySnapshot?.summary?.totalXP, 250)
        XCTAssertEqual(try saved()?.summary?.totalXP, 250)
    }

    func testAResponseAfterSigningOutIsNotSaved() async throws {
        ProgressServer.start { request in
            (200, request.url!.path == "/api/user/progress" ? plainPayload(xp: 100) : #"{"success":true}"#)
        }
        ProgressServer.hold(true)
        let model = try makeModel()
        let refresh = Task { await model.refreshJourneyProgress() }
        try await waitForRequest(getProgress)

        await model.signOut()
        XCTAssertNil(model.player)
        ProgressServer.release()
        await refresh.value

        XCTAssertNil(model.journeySnapshot)
        XCTAssertNil(try saved())
    }

    func testAResponseWithoutASummaryDoesNotReplaceAGoodOne() async throws {
        ProgressServer.start { _ in (200, plainPayload(xp: 100)) }
        let model = try makeModel()
        await model.refreshJourneyProgress()

        ProgressServer.change { _ in (200, payloadWithoutSummary) }
        await model.refreshJourneyProgress()

        XCTAssertEqual(model.journeySnapshot?.summary?.totalXP, 100)
        XCTAssertEqual(try saved()?.summary?.totalXP, 100)
        XCTAssertNil(model.journeySyncError)
        XCTAssertFalse(model.journeySyncing)
    }

    func testOnlyAnAnswerAskedForAfterTheFinishCountsForThatPuzzle() async throws {
        ProgressServer.start { _ in (200, plainPayload(xp: 100)) }
        let model = try makeModel()
        model.game = GameSession(puzzleId: "today", puzzleDate: "2026-10-26")
        ProgressServer.hold(true)
        let early = Task { await model.refreshJourneyProgress() }
        try await waitForRequest(getProgress)
        model.game?.gameOver = true
        ProgressServer.hold(false)
        ProgressServer.release()
        await early.value
        XCTAssertNil(model.journeyCheckedFor, "It left before the puzzle was finished.")

        ProgressServer.change { _ in (503, "{}") }
        await model.refreshJourneyProgress()
        XCTAssertNil(model.journeyCheckedFor)
        XCTAssertNotNil(model.journeySyncError)

        ProgressServer.change { _ in (200, plainPayload(xp: 200)) }
        await model.refreshJourneyProgress()
        XCTAssertEqual(model.journeyCheckedFor, "2026-10-26")
        XCTAssertNil(model.journeySyncError)

        ProgressServer.change { _ in (200, #"{"success":true}"#) }
        await model.signOut()
        XCTAssertNil(model.journeyCheckedFor)
    }

    func testTheRewardTakesTheRoomItsPlaceholderHeld() async throws {
        var response = try XCTUnwrap(JSONSerialization.jsonObject(with: Data(sample("newRank").utf8)) as? [String: Any])
        var progression = try XCTUnwrap(response["progression"] as? [String: Any])
        var today = try XCTUnwrap(progression["today"] as? [String: Any])
        let puzzleDate = try XCTUnwrap(today["puzzleDate"] as? String)
        today["lines"] = (today["lines"] as? [Any])?.prefix(2).map { $0 }
        progression["today"] = today
        progression["fresh"] = ["medals": [Any](), "levels": NSNull(), "rank": NSNull(), "hero": NSNull()] as [String: Any]
        response["progression"] = progression
        let ordinaryDay = try String(decoding: JSONSerialization.data(withJSONObject: response), as: UTF8.self)

        ProgressServer.start { _ in (503, "{}") }
        let model = try makeModel()
        var game = GameSession(puzzleId: "today", puzzleDate: puzzleDate)
        game.gameOver = true
        model.game = game
        func height(_ size: DynamicTypeSize) -> CGFloat {
            UIHostingController(rootView: JourneyRewards(game: game).environment(model).dynamicTypeSize(size))
                .sizeThatFits(in: CGSize(width: 354, height: CGFloat.greatestFiniteMagnitude)).height
        }
        let sizes: [DynamicTypeSize] = [.large, .accessibility5]
        let loading = sizes.map(height)
        await model.refreshJourneyProgress()
        XCTAssertNotNil(model.journeySyncError)
        XCTAssertEqual(sizes.map(height), loading, "failed")
        ProgressServer.change { _ in (200, ordinaryDay) }
        await model.refreshJourneyProgress()
        XCTAssertNotNil(model.journeySnapshot?.progression?.today(for: puzzleDate))
        for (loaded, held) in zip(sizes.map(height), loading) { XCTAssertEqual(loaded, held, accuracy: 1) }
    }

    func testSeenProgressIsSentOncePerSnapshotAndOnlyTheSavedCopyGoesQuiet() async throws {
        ProgressServer.start(serve(try sample("newRank")))
        let model = try makeModel()
        await model.refreshJourneyProgress()
        let shown = try XCTUnwrap(model.journeySnapshot)

        await model.markProgressionSeen()?.value
        XCTAssertNil(model.markProgressionSeen())

        XCTAssertEqual(ProgressServer.count(patchProgress), 1)
        XCTAssertEqual(ProgressServer.body, ["seenThrough": "2026-10-26T03:30:00.000Z"])
        XCTAssertEqual(model.journeySnapshot, shown)
        XCTAssertEqual(try saved(), shown.withoutNews())
        XCTAssertEqual(try saved()?.progression?.hasNews, false)

        ProgressServer.change(serve(try sample("newRank", evaluatedAt: "2026-10-26T04:00:00.000Z")))
        await model.refreshJourneyProgress()
        await model.markProgressionSeen()?.value
        XCTAssertEqual(ProgressServer.count(patchProgress), 2)
        XCTAssertEqual(ProgressServer.body, ["seenThrough": "2026-10-26T04:00:00.000Z"])
    }

    func testOpeningTheMomentReportsItOnceAndItCanBeOpenedAgain() async throws {
        ProgressServer.start(serve(plainPayload(xp: 100)))
        let model = try makeModel()
        await model.refreshJourneyProgress()
        model.openHeroMoment()
        XCTAssertNil(model.heroMoment, "Nothing new, nothing to open.")

        ProgressServer.change(serve(try sample("newRank")))
        await model.refreshJourneyProgress()
        XCTAssertNil(model.heroMoment, "It never opens by itself.")
        model.openHeroMoment()
        XCTAssertEqual(model.heroMoment?.name, "Code cracker")
        try await waitForRequest(patchProgress)

        model.heroMoment = nil
        model.openHeroMoment()
        XCTAssertNotNil(model.heroMoment)
        XCTAssertNil(model.markProgressionSeen())
        XCTAssertEqual(ProgressServer.count(patchProgress), 1)
    }

    func testAFailedSeenReportIsQuietAndKeepsTheNewsForNextTime() async throws {
        ProgressServer.start(serve(try sample("firstLook"), patchStatus: 503))
        let model = try makeModel()
        await model.refreshJourneyProgress()
        let shown = try XCTUnwrap(model.journeySnapshot)

        await model.markProgressionSeen()?.value
        XCTAssertNil(model.markProgressionSeen())

        XCTAssertEqual(ProgressServer.count(patchProgress), 1)
        XCTAssertNil(model.error)
        XCTAssertNil(model.journeySyncError)
        XCTAssertNil(model.storageError)
        XCTAssertEqual(model.journeySnapshot, shown)
        XCTAssertEqual(try saved(), shown)
    }

    func testNothingIsSentWithoutNews() async throws {
        ProgressServer.start(serve(plainPayload(xp: 100)))
        let model = try makeModel()
        XCTAssertNil(model.markProgressionSeen())
        await model.refreshJourneyProgress()
        XCTAssertNil(model.markProgressionSeen())

        ProgressServer.change(serve(try sample("newRank")))
        await model.refreshJourneyProgress()
        model.journeySnapshot = model.journeySnapshot?.withoutNews()
        XCTAssertNil(model.markProgressionSeen())
        XCTAssertEqual(ProgressServer.count(patchProgress), 0)
    }

    func testASlowSeenReportDoesNotReplaceANewerSavedCopy() async throws {
        ProgressServer.start(serve(try sample("newRank")))
        let model = try makeModel()
        await model.refreshJourneyProgress()
        ProgressServer.hold(true)
        let report = try XCTUnwrap(model.markProgressionSeen())
        try await waitForRequest(patchProgress)

        ProgressServer.hold(false)
        ProgressServer.change(serve(try sample("newRank", evaluatedAt: "2026-10-26T04:00:00.000Z")))
        await model.refreshJourneyProgress()
        ProgressServer.release()
        await report.value

        XCTAssertEqual(try saved()?.progression?.evaluatedAt, "2026-10-26T04:00:00.000Z")
        XCTAssertEqual(try saved(), model.journeySnapshot)
    }

    func testChangingAccountDropsWhatWasOpenForThePreviousOne() async throws {
        let progress = try sample("newRank")
        ProgressServer.start { request in
            switch request.url!.path {
            case "/api/auth/login":
                (200, #"{"success":true,"token":"bob-token","user":{"id":"bob","username":"Bob","isGuest":false}}"#)
            case "/api/user/progress":
                request.value(forHTTPHeaderField: "Authorization") == "Bearer alice-token" && request.httpMethod == "GET"
                    ? (200, progress) : (503, "{}")
            default: (503, "{}")
            }
        }
        let model = try makeModel()
        await model.refreshJourneyProgress()
        model.heroMoment = try XCTUnwrap(model.journeySnapshot?.progression.flatMap(HeroMoment.init))
        await model.markProgressionSeen()?.value
        XCTAssertNotNil(model.progressionSeenThrough)

        _ = await model.signIn(email: "bob@example.com", password: "password")

        XCTAssertEqual(model.player?.id, "bob")
        XCTAssertNil(model.heroMoment)
        XCTAssertNil(model.progressionSeenThrough)
        XCTAssertNil(model.journeySnapshot)
    }

    func testSigningOutDropsWhatWasOpen() async throws {
        let progress = try sample("newRank")
        ProgressServer.start { request in
            (200, request.url!.path == "/api/user/progress" && request.httpMethod == "GET" ? progress : #"{"success":true}"#)
        }
        let model = try makeModel()
        await model.refreshJourneyProgress()
        model.heroMoment = try XCTUnwrap(model.journeySnapshot?.progression.flatMap(HeroMoment.init))
        ProgressServer.hold(true)
        let report = try XCTUnwrap(model.markProgressionSeen())
        try await waitForRequest(patchProgress)

        await model.signOut()
        try storage.removeAccount("alice")
        ProgressServer.release()
        await report.value

        XCTAssertNil(model.heroMoment)
        XCTAssertNil(model.progressionSeenThrough)
        XCTAssertNil(try saved(), "A late reply must not bring back a removed account's file.")
    }
}
