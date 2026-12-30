import XCTest
import UserNotifications
@testable import Rebuzzle

@MainActor final class ReturnTests: XCTestCase {
    func testDailyChoiceBelongsToOnePlayerAndPuzzleEvenWhenPlayIsUnmounted() {
        let first = DailyChoice(playerID: "a:b", puzzleID: "c")
        XCTAssertEqual(first, DailyChoice(playerID: "a:b", puzzleID: "c"))
        XCTAssertNotEqual(first, DailyChoice(playerID: "a", puzzleID: "b:c"))
        XCTAssertNotEqual(first, DailyChoice(playerID: "b", puzzleID: "c"))
        XCTAssertNotEqual(first, DailyChoice(playerID: "a:b", puzzleID: "d"))
    }

    func testOnlyPlayURLRoutesAndEachRequestIsFresh() {
        let router = ReturnRouter()
        XCTAssertFalse(router.open(URL(string: "https://example.com/play")!))
        XCTAssertNil(router.request)
        XCTAssertTrue(router.open(URL(string: "rebuzzle://play")!))
        let first = router.request
        router.openPlay()
        XCTAssertNotEqual(first, router.request)
        XCTAssertFalse(router.open(URL(string: "rebuzzle://delete")!))
    }

    func testOnlyAttributedRebuzzleHTTPSRootRoutesAsShare() {
        let router = ReturnRouter()
        XCTAssertTrue(router.open(URL(string: "https://rebuzzle.byronwade.com/?source=share")!))
        XCTAssertEqual(router.entrySource, .share)
        let acceptedRequest = router.request

        let unsupportedURLs = [
            "http://rebuzzle.byronwade.com/?source=share",
            "https://rebuzzle.byronwade.com/play?source=share",
            "https://rebuzzle.byronwade.com/?source=widget",
            "https://rebuzzle.byronwade.com/?source=share&extra=1",
            "https://rebuzzle.byronwade.com:443/?source=share",
            "https://rebuzzle.byronwade.com/#result",
            "https://rebuzzle.byronwade.com.evil.example/?source=share",
            "https://user@rebuzzle.byronwade.com/?source=share",
        ]
        for value in unsupportedURLs {
            XCTAssertFalse(router.open(URL(string: value)!), "Unexpectedly routed \(value)")
            XCTAssertEqual(router.request, acceptedRequest)
        }
    }
    func testLegacyWebShareLinkRoutesWithoutRetainingSharerIdentity() {
        let router = ReturnRouter()
        XCTAssertTrue(router.open(URL(string: "https://rebuzzle.byronwade.com/?beat=old-account-id&from=share")!))
        XCTAssertEqual(router.entrySource, .share)
    }
    func testNotificationContentIsActionableWithoutSpoilers() {
        let content = ReminderStore.content(for: 2)
        XCTAssertEqual(content.categoryIdentifier, "REBUZZLE_DAILY")
        XCTAssertEqual(content.userInfo["destination"] as? String, "play")
        XCTAssertFalse(content.body.isEmpty)
        XCTAssertNotEqual(content.body, ReminderStore.content(for: 1).body)
    }
    func testEntrySourceFollowsWidgetAndIntentRoutes() {
        let router = ReturnRouter()
        XCTAssertTrue(router.open(URL(string: "rebuzzle://play?source=widget")!))
        XCTAssertEqual(router.entrySource, .widget)
        router.openPlay(source: .notification)
        XCTAssertEqual(router.entrySource, .notification)
        router.openPlay(source: .shortcut)
        XCTAssertEqual(router.entrySource, .shortcut)
        XCTAssertTrue(router.open(URL(string: "rebuzzle://play?source=unknown")!))
        XCTAssertEqual(router.entrySource, .app)
    }
}

@MainActor private final class FakeReminderCenter: ReminderCenter {
    var status: UNAuthorizationStatus = .authorized
    var fail = false
    var failAfter: Int?
    var prompts = 0
    var additions = 0
    var onPrompt: (@MainActor () async -> Void)?
    var requests: [UNNotificationRequest] = []
    func authorization() async -> UNAuthorizationStatus { status }
    func requestAuthorization() async throws -> Bool {
        prompts += 1
        await onPrompt?()
        return status == .authorized
    }
    func pending() async -> [UNNotificationRequest] { requests }
    func remove(_ ids: [String]) { requests.removeAll { ids.contains($0.identifier) } }
    func add(_ request: UNNotificationRequest) async throws {
        if fail || failAfter == additions { throw NSError(domain: "schedule", code: 1) }
        additions += 1
        requests.append(request)
        await Task.yield()
    }
}
extension ReturnTests {
    func testDeniedOrFailedScheduleNeverClaimsEnabled() async {
        let defaults = UserDefaults(suiteName: UUID().uuidString)!
        let center = FakeReminderCenter()
        let reminders = ReminderStore(center: center, defaults: defaults)
        center.status = .denied
        await reminders.configure(enabled: true, time: Date(), completedToday: false)
        XCTAssertFalse(reminders.enabled)
        XCTAssertTrue(center.requests.isEmpty)
        center.status = .authorized; center.fail = true
        await reminders.configure(enabled: true, time: Date(), completedToday: false)
        XCTAssertFalse(reminders.enabled)
        XCTAssertNil(reminders.nextReminder)
        XCTAssertTrue(center.requests.isEmpty)
    }
    func testCompletionReschedulesAndDisablingClearsPending() async throws {
        let center = FakeReminderCenter()
        let reminders = ReminderStore(center: center, defaults: UserDefaults(suiteName: UUID().uuidString)!)
        await reminders.configure(enabled: true, time: Date(), completedToday: true)
        XCTAssertTrue(reminders.enabled)
        XCTAssertFalse(center.requests.isEmpty)
        let fire = try XCTUnwrap(reminders.nextReminder)
        XCTAssertFalse(Calendar.current.isDateInToday(fire))
        await reminders.configure(enabled: false, time: Date(), completedToday: false)
        XCTAssertTrue(center.requests.isEmpty)
        XCTAssertNil(reminders.nextReminder)
    }
}

extension ReturnTests {
    func testConcurrentRefreshDoesNotReplaceSaveConfirmationWithOff() async throws {
        let center = FakeReminderCenter()
        let reminders = ReminderStore(center: center, defaults: UserDefaults(suiteName: UUID().uuidString)!)
        let save = Task { await reminders.configure(enabled: true, time: Date(), completedToday: false) }
        while center.requests.isEmpty { await Task.yield() }
        try await reminders.schedule(completedToday: false)
        await save.value
        XCTAssertTrue(reminders.enabled)
        XCTAssertNotNil(reminders.nextReminder)
        XCTAssertTrue(reminders.message?.contains("saved") == true)
        XCTAssertLessThanOrEqual(center.requests.count, 60)
    }
}

extension ReturnTests {
    func testSaveIsExplicitAndRefreshKeepsExistingLocalRequests() async throws {
        let center = FakeReminderCenter()
        center.status = .notDetermined
        let store = ReminderStore(center: center, defaults: UserDefaults(suiteName: UUID().uuidString)!)
        try await store.schedule(completedToday: false)
        XCTAssertEqual(center.prompts, 0)
        XCTAssertTrue(center.requests.isEmpty)
        center.onPrompt = { [weak center] in center?.status = .authorized }
        await store.configure(enabled: true, time: Date(), completedToday: true)
        let originals = center.requests.map(\.identifier)
        XCTAssertFalse(originals.isEmpty)
        let trigger = try XCTUnwrap(center.requests.first?.trigger as? UNCalendarNotificationTrigger)
        XCTAssertNil(trigger.dateComponents.timeZone)
        XCTAssertFalse(trigger.repeats)
        try await store.schedule(completedToday: true)
        XCTAssertEqual(center.prompts, 1)
        XCTAssertEqual(center.requests.map(\.identifier), originals)
        XCTAssertEqual(center.additions, originals.count)
        center.status = .denied
        await store.refreshAuthorization()
        XCTAssertFalse(store.enabled)
        XCTAssertNil(store.nextReminder)
        XCTAssertTrue(center.requests.isEmpty)
        await store.configure(enabled: true, time: Date(), completedToday: true)
        XCTAssertEqual(center.prompts, 1)
        center.status = .authorized
        await store.refreshAuthorization()
        XCTAssertFalse(store.enabled, "Recovery requires an explicit save")
        await store.configure(enabled: true, time: Date(), completedToday: true)
        XCTAssertTrue(store.enabled)
        XCTAssertEqual(center.prompts, 1)
    }

    func testPartialSaveClearsOnlyDailyRequests() async {
        let center = FakeReminderCenter()
        center.failAfter = 3
        center.requests = [UNNotificationRequest(identifier: "other", content: UNMutableNotificationContent(), trigger: nil)]
        let store = ReminderStore(center: center, defaults: UserDefaults(suiteName: UUID().uuidString)!)
        await store.configure(enabled: true, time: Date(), completedToday: false)
        XCTAssertEqual(center.additions, 3)
        XCTAssertFalse(store.enabled)
        XCTAssertNil(store.nextReminder)
        XCTAssertEqual(center.requests.map(\.identifier), ["other"])
    }

    func testSolveWhilePermissionIsOpenSkipsTodaysReminder() async throws {
        let center = FakeReminderCenter()
        center.status = .notDetermined
        let store = ReminderStore(center: center, defaults: UserDefaults(suiteName: UUID().uuidString)!)
        // The actual system sheet can stay open while a pending guess completes.
        var finished = false
        center.onPrompt = { [weak center] in
            finished = true
            center?.status = .authorized
        }
        let later = try XCTUnwrap(Calendar.current.date(bySettingHour: 23, minute: 59, second: 0, of: Date()))
        await store.configure(enabled: true, time: later, completedToday: finished)
        XCTAssertTrue(store.enabled)
        XCTAssertEqual(center.prompts, 1)
        XCTAssertFalse(Calendar.current.isDateInToday(try XCTUnwrap(store.nextReminder)))
    }

    func testOffWinsWhilePermissionPromptIsOpen() async {
        let center = FakeReminderCenter()
        center.status = .notDetermined
        let defaults = UserDefaults(suiteName: UUID().uuidString)!
        let store = ReminderStore(center: center, defaults: defaults)
        center.onPrompt = { [weak center, weak store] in
            await store?.configure(enabled: false, time: Date(), completedToday: false)
            center?.status = .authorized
        }
        await store.configure(enabled: true, time: Date(), completedToday: false)
        XCTAssertFalse(store.enabled)
        XCTAssertFalse(defaults.bool(forKey: "reminderEnabled"))
        XCTAssertTrue(center.requests.isEmpty)
        XCTAssertNil(store.nextReminder)
    }
}
