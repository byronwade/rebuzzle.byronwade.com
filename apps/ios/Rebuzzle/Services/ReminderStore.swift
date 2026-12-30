import Foundation
import Observation
import UserNotifications
import RebuzzleCore

@MainActor protocol ReminderCenter {
    func authorization() async -> UNAuthorizationStatus
    func requestAuthorization() async throws -> Bool
    func pending() async -> [UNNotificationRequest]
    func remove(_ ids: [String])
    func add(_ request: UNNotificationRequest) async throws
}
@MainActor final class SystemReminderCenter: ReminderCenter {
    private let center = UNUserNotificationCenter.current()
    func authorization() async -> UNAuthorizationStatus { await center.notificationSettings().authorizationStatus }
    func requestAuthorization() async throws -> Bool { try await center.requestAuthorization(options: [.alert, .sound]) }
    func pending() async -> [UNNotificationRequest] { await center.pendingNotificationRequests() }
    func remove(_ ids: [String]) { center.removePendingNotificationRequests(withIdentifiers: ids) }
    func add(_ request: UNNotificationRequest) async throws { try await center.add(request) }
}

@MainActor @Observable final class ReminderStore {
    private(set) var enabled: Bool
    private(set) var hour: Int
    private(set) var minute: Int
    private(set) var authorization: UNAuthorizationStatus = .notDetermined
    private(set) var nextReminder: Date?
    var message: String?
    private let center: any ReminderCenter
    private let defaults: UserDefaults
    private var configuration = 0
    private var scheduling: Task<Void, Error>?
    var permissionDenied: Bool { authorization == .denied }
    init(center: any ReminderCenter = SystemReminderCenter(), defaults: UserDefaults = .standard) {
        self.center = center; self.defaults = defaults
        enabled = defaults.bool(forKey: "reminderEnabled")
        let savedHour = defaults.object(forKey: "reminderHour") as? Int ?? 9
        let savedMinute = defaults.integer(forKey: "reminderMinute")
        hour = (0...23).contains(savedHour) ? savedHour : 9
        minute = (0...59).contains(savedMinute) ? savedMinute : 0
    }
    private var authorized: Bool {
        [.authorized, .provisional, .ephemeral].contains(authorization)
    }

    private func turnOff() {
        enabled = false
        defaults.set(false, forKey: "reminderEnabled")
        nextReminder = nil
    }

    func refreshAuthorization() async {
        let revision = configuration
        let status = await center.authorization()
        guard revision == configuration else { return }
        if permissionDenied, status != .denied { message = nil }
        authorization = status
        if enabled && !authorized {
            turnOff()
            message = "Notifications are off. Allow them in Settings, then save your reminder."
            // Queue cancellation behind any additions already in flight.
            try? await schedule(completedToday: false)
        }
    }

    // Re-evaluate completion after the system permission sheet has closed.
    func configure(enabled: Bool, time: Date, completedToday: @autoclosure () -> Bool) async {
        configuration += 1
        let revision = configuration
        message = nil
        do {
            if enabled {
                let status = await center.authorization()
                guard revision == configuration else { return }
                authorization = status
                if authorization == .notDetermined {
                    _ = try await center.requestAuthorization()
                    let decision = await center.authorization()
                    guard revision == configuration else { return }
                    authorization = decision
                }
                guard authorized else {
                    turnOff()
                    message = "Notifications are off. Allow them in Settings, then save your reminder."
                    try await schedule(completedToday: completedToday())
                    return
                }
                hour = Calendar.current.component(.hour, from: time)
                minute = Calendar.current.component(.minute, from: time)
                defaults.set(hour, forKey: "reminderHour")
                defaults.set(minute, forKey: "reminderMinute")
                self.enabled = true
                defaults.set(true, forKey: "reminderEnabled")
            } else {
                turnOff()
            }
            try await schedule(completedToday: completedToday())
            guard revision == configuration else { return }
            if !enabled {
                message = "Reminders are off."
            } else if self.enabled, nextReminder != nil {
                message = "Reminder saved. We’ll skip days you finish before reminder time."
            }
        } catch {
            guard revision == configuration else { return }
            turnOff()
            message = "Your reminder wasn’t saved. Please try again."
            try? await schedule(completedToday: completedToday())
        }
    }

    func schedule(completedToday: Bool) async throws {
        let previous = scheduling
        let task = Task { @MainActor in
            _ = try? await previous?.value
            try await replaceSchedule(completedToday: completedToday)
        }
        scheduling = task
        try await task.value
    }
    private func replaceSchedule(completedToday: Bool) async throws {
        let revision = configuration
        let status = await center.authorization()
        guard revision == configuration else { return }
        authorization = status
        let old = await center.pending().filter { $0.identifier.hasPrefix("rebuzzle.daily.") }
        guard revision == configuration else { return }
        guard enabled, authorized else {
            if enabled {
                turnOff()
                message = "Notifications are off. Allow them in Settings, then save your reminder."
            }
            if !old.isEmpty { center.remove(old.map(\.identifier)) }
            nextReminder = nil
            return
        }

        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = .current
        let dates = DailyReturnTiming.reminderDates(hour: hour, minute: minute, completedToday: completedToday, calendar: calendar)
        // Floating wall-clock components travel with the player. Keep matching requests
        // intact on foreground, and retire only obsolete days or a previous time.
        let desired = dates.map { fire in
            var parts = calendar.dateComponents([.year, .month, .day, .hour, .minute], from: fire)
            parts.calendar = Calendar(identifier: .gregorian)
            let key = [parts.year, parts.month, parts.day, parts.hour, parts.minute]
                .compactMap { $0 }.map { String($0) }.joined(separator: ".")
            return (id: "rebuzzle.daily.local.\(key)", parts: parts)
        }
        let existing = Set(old.map(\.identifier))
        let obsolete = existing.subtracting(desired.map(\.id))
        if !obsolete.isEmpty { center.remove(Array(obsolete)) }
        do {
            for item in desired where !existing.contains(item.id) {
                guard revision == configuration, enabled else { return }
                let trigger = UNCalendarNotificationTrigger(dateMatching: item.parts, repeats: false)
                let request = UNNotificationRequest(identifier: item.id, content: Self.content(for: item.parts.day ?? 0), trigger: trigger)
                try await center.add(request)
            }
            guard revision == configuration, enabled else { return }
            nextReminder = dates.first
        } catch {
            center.remove(desired.map(\.id))
            if revision == configuration {
                turnOff()
                message = "Reminders could not be scheduled. Open daily reminders to try again."
            }
            throw error
        }
    }
    static func content(for index: Int) -> UNMutableNotificationContent {
        let content = UNMutableNotificationContent()
        let invitations = [
            ("Your daily aha is waiting", "A few clues. One hidden connection. Take a little puzzle break."),
            ("Small puzzle. Big aha.", "Give your curiosity a minute. Open today’s Rebuzzle."),
            ("Ready for a fresh connection?", "Three guesses, a little help from Eve, and a new puzzle to explore.")
        ]
        let copy = invitations[abs(index % invitations.count)]
        content.title = copy.0; content.body = copy.1
        content.sound = .default; content.categoryIdentifier = "REBUZZLE_DAILY"
        content.threadIdentifier = "rebuzzle-daily"
        content.userInfo = ["destination": "play"]
        return content
    }
}
