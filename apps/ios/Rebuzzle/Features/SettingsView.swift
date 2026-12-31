import SwiftUI
import AppIntents
import RebuzzleCore

struct SettingsView: View {
    @Environment(AppModel.self) private var model
    @AppStorage("appearance") private var appearance = "system"
    @AppStorage("gameSounds") private var gameSounds = false
    @AppStorage("haptics") private var haptics = true
    private var standing: String {
        if let progression = model.journeySnapshot?.progression {
            return "\(progression.rank.name) · Level \(grouped(progression.xp.level))"
        }
        return model.journeySnapshot?.summary.map { "Level \($0.level) · Your daily aha club" } ?? "Your daily aha club"
    }
    var body: some View {
        Form {
            Section {
                HStack(spacing: 14) {
                    if let emblem = model.journeySnapshot?.progression?.rank.emblem {
                        RankEmblem(emblem: emblem, size: 42)
                    } else {
                        EveTile().frame(width: 42, height: 42)
                    }
                    VStack(alignment: .leading, spacing: 4) {
                        Text(model.player?.guest == false ? (model.player?.username ?? "Curious mind") : "Hello, curious mind.")
                            .font(Theme.font(20, weight: .medium))
                        Text(standing).font(Theme.font(13)).foregroundStyle(Theme.secondary)
                            .accessibilityIdentifier("settingsStanding")
                    }
                }.padding(.vertical, 8)
            }
            Section {
                if let player = model.player {
                    LabeledContent("Playing as", value: player.guest ? "Guest" : player.username)
                        .accessibilityIdentifier("settingsIdentityLoaded")
                    if player.guest {
                        NavigationLink("Save this journey with an account", value: RebuzzleRoute.guestUpgrade)
                        NavigationLink("Sign in to an existing account", value: RebuzzleRoute.signIn)
                    } else {
                        NavigationLink("Change password", value: RebuzzleRoute.changePassword)
                        Button("Sign out") { Task { await model.signOut() } }.disabled(model.busy || model.submitting)
                    }
                } else {
                    NavigationLink("Sign in", value: RebuzzleRoute.signIn)
                    NavigationLink("Create an account", value: RebuzzleRoute.createAccount)
                }
                if let message = model.accountError { Text(message).foregroundStyle(Theme.error) }
            } header: { Text("Your account") } footer: {
                Text(model.player?.guest == true
                     ? "Daily puzzles reset according to the time zone saved to this guest profile. Creating an account keeps this Journey under the same identity; guest journal notes can sync after you upgrade with Plus."
                     : "Daily puzzles reset using the time zone saved to this account, keeping the puzzle day consistent across devices. With Plus, journal notes sync to this account and remain available offline.")
            }
            Section("Explore Rebuzzle") {
                NavigationLink("Puzzle archive", value: RebuzzleRoute.archive)
                NavigationLink("Your aha collection", value: RebuzzleRoute.journal)
                NavigationLink("Rebuzzle Studio", value: RebuzzleRoute.studio)
            }
            Section("Make it yours") {
                Picker("Appearance", selection: $appearance) { Text("System").tag("system"); Text("Light").tag("light"); Text("Dark").tag("dark") }
                Toggle("Game sounds", isOn: $gameSounds)
                    .accessibilityHint("Plays short sounds for guesses and nudges. Respects Silent Mode.")
                Toggle("Haptic feedback", isOn: $haptics)
                NavigationLink("Daily reminder", value: RebuzzleRoute.reminder)
            }
            Section {
                NavigationLink("Rebuzzle Plus", value: RebuzzleRoute.plus(source: .settings))
                LabeledContent("Plus status", value: model.effectiveHasPlus ? "Active" : "Free")
                Button("Restore purchases") {
                    Task {
                        await model.purchases.restore()
                        await model.syncAccountPlusStatus()
                    }
                }.disabled(model.purchases.busy)
                if let message = model.purchases.message { Text(message).font(.footnote).foregroundStyle(Theme.secondary) }
            } header: { Text("A little more Rebuzzle") }
            Section("About") {
                NavigationLink("How to play", value: RebuzzleRoute.help)
                Link("Privacy policy", destination: URL(string: "https://rebuzzle.byronwade.com/privacy")!)
                Link("Terms of use", destination: URL(string: "https://rebuzzle.byronwade.com/terms")!)
                Link("Help and feedback", destination: URL(string: "https://rebuzzle.byronwade.com/how-it-works#feedback")!)
                ShareLink(item: "Small puzzle. Big aha. Try today’s Rebuzzle with me: https://rebuzzle.byronwade.com") {
                    Label("Invite a curious friend", systemImage: "square.and.arrow.up")
                }
                LabeledContent("Version", value: "\(Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? "1.0.0") (\(Bundle.main.object(forInfoDictionaryKey: "CFBundleVersion") as? String ?? "—"))")
            }
            if model.player != nil {
                Section {
                    NavigationLink(value: RebuzzleRoute.deleteAccount) { Text("Delete account").foregroundStyle(Theme.error) }
                } footer: { Text("Permanently removes your account and associated gameplay data. Export your journal first if you want to keep it.") }
            }
        }
        .scrollContentBackground(.hidden).background(Theme.canvas).foregroundStyle(Theme.ink)
        .toolbar(.hidden, for: .navigationBar)
        .safeAreaInset(edge: .top, spacing: 0) { GameHeader(title: "You") }
    }
}
struct GuestUpgradeView: View {
    @Environment(AppModel.self) private var model
    @Environment(\.dismiss) private var dismiss
    @State private var focusedField: Field?
    @State private var username = ""
    @State private var email = ""
    @State private var password = ""

    private enum Field { case username, email, password }

    var body: some View {
        Page(holdsField: true, inView: focusedField) {
            VStack(alignment: .leading, spacing: 10) {
                Eyebrow(text: "KEEP YOUR JOURNEY")
                Text("Make it yours.").font(Theme.font(32, weight: .medium))
                Text("Your account will keep the progress you’ve already made, so you can bring this same daily practice to another device.")
                    .font(Theme.font(16)).foregroundStyle(Theme.secondary)
            }
            VStack(alignment: .leading, spacing: 12) {
                Text("Username").font(Theme.font(14, weight: .medium))
                GameField(text: $username, focused: $focusedField.equals(.username), label: "Username", prompt: "Choose a username",
                          kind: .nickname, identifier: "upgradeUsername") { focusedField = .email }
                    .id(Field.username)
                Text("Email").font(Theme.font(14, weight: .medium)).padding(.top, 8)
                GameField(text: $email, focused: $focusedField.equals(.email), label: "Email", prompt: "you@example.com",
                          kind: .email, identifier: "upgradeEmail") { focusedField = .password }
                    .id(Field.email)
                Text("Password").font(Theme.font(14, weight: .medium)).padding(.top, 8)
                GameField(text: $password, focused: $focusedField.equals(.password), label: "Password", prompt: "At least 6 characters",
                          kind: .newPassword, returnKey: .done, identifier: "upgradePassword") { focusedField = nil }
                    .id(Field.password)
                if let error = model.accountError { Notice(message: error) }
                Button {
                    Task {
                        focusedField = nil
                        if await model.upgradeGuestAccount(username: username, email: email, password: password) { dismiss() }
                    }
                } label: {
                    HStack { Text("Save my journey"); if model.busy { ProgressView().tint(Theme.canvas) } else { Image(systemName: "arrow.right") } }
                }.buttonStyle(CommitStyle()).disabled(model.busy || model.submitting)
            }
            Notice(message: "This converts your guest account in place. Your puzzle history stays with it; guest journal notes sync after the upgrade when you have Plus. Signing into another account does not merge progress or notes.")
        }
        .navigationTitle("Create account").navigationBarTitleDisplayMode(.inline)
    }
}
struct SignInView: View {
    @Environment(AppModel.self) private var model
    @Environment(\.dismiss) private var dismiss
    @State private var focusedField: Field?
    @State private var email = ""
    @State private var password = ""

    private enum Field { case email, password }

    var body: some View {
        Page(holdsField: true, inView: focusedField) {
            VStack(alignment: .leading, spacing: 10) { Text("Welcome back.").font(Theme.font(32, weight: .medium)); Text("Your daily practice, wherever you are.").font(Theme.font(16)).foregroundStyle(Theme.secondary) }
            VStack(alignment: .leading, spacing: 12) {
                Text("Email").font(Theme.font(14, weight: .medium))
                GameField(text: $email, focused: $focusedField.equals(.email), label: "Email", prompt: "you@example.com",
                          kind: .signInEmail, identifier: "signInEmail") { focusedField = .password }
                    .id(Field.email)
                Text("Password").font(Theme.font(14, weight: .medium)).padding(.top, 12)
                GameField(text: $password, focused: $focusedField.equals(.password), label: "Password", prompt: "Password",
                          kind: .password, returnKey: .go, identifier: "signInPassword", onReturn: signIn)
                    .id(Field.password)
                if let error = model.accountError { Notice(message: error) }
                Button { signIn() } label: {
                    HStack { Text("Sign in"); if model.busy { ProgressView().tint(Theme.canvas) } else { Image(systemName: "arrow.right") } }
                }.buttonStyle(CommitStyle()).disabled(model.busy || model.submitting)
                NavigationLink("Forgot your password?", value: RebuzzleRoute.forgotPassword)
                    .font(Theme.font(14)).frame(minHeight: 44)
            }
            Notice(message: "Guest progress and journal entries remain with your guest identity. Signing in switches to your account; it does not merge guest history.")
        }.navigationTitle("Sign in").navigationBarTitleDisplayMode(.inline)
    }
    private func signIn() {
        focusedField = nil
        Task { if await model.signIn(email: email, password: password) { dismiss() } }
    }
}
struct DeleteAccountView: View {
    @Environment(AppModel.self) private var model
    @Environment(\.dismiss) private var dismiss
    @State private var passwordFocused = false
    @State private var password = ""
    @State private var confirmation = false
    var body: some View {
        Page(holdsField: true, inView: passwordFocused ? "password" : nil) {
            Text("Leave with a clean slate.").font(Theme.font(30, weight: .medium))
            Text("Deleting your account permanently removes its gameplay history and personal account data, including synced journal notes and this account’s local journal. This cannot be undone. Your Apple purchase history is managed by Apple.").font(Theme.font(16))
            if !model.journal.entries.isEmpty { ShareLink(item: model.journal.exportText) { Label("Export journal first", systemImage: "square.and.arrow.up") } }
            if model.player?.guest == false {
                VStack(alignment: .leading, spacing: 12) {
                    Text("Confirm your password")
                    GameField(text: $password, focused: $passwordFocused, label: "Current password", prompt: "Current password",
                              kind: .password, returnKey: .done, identifier: "deletePassword") { passwordFocused = false }
                        .id("password")
                }
            }
            if let error = model.accountError { Notice(message: error) }
            Button("Delete my account", role: .destructive) { passwordFocused = false; confirmation = true }.buttonStyle(CommitStyle()).disabled(model.busy || model.submitting)
        }.navigationTitle("Delete account").navigationBarTitleDisplayMode(.inline)
            .alert("Permanently delete your account?", isPresented: $confirmation) {
                Button("Keep account", role: .cancel) {}
                Button("Delete account", role: .destructive) { Task { if await model.deleteAccount(password: password) { dismiss() } } }
            } message: { Text("Your account, progress, and journal notes will be removed from Rebuzzle and this device. This cannot be undone.") }
    }
}
struct ReminderView: View {
    @Environment(AppModel.self) private var model
    @Environment(\.scenePhase) private var phase
    @State private var time = Date()
    @State private var enabled = false
    @State private var saving = false
    @State private var ready = false
    @State private var emailEnabled = false
    @State private var emailAddress = ""
    @State private var emailPreference = "daily"
    @State private var emailSaving = false
    @State private var emailMessage: String?
    var body: some View {
        Form {
            Section {
                Label("Your daily invitation", systemImage: "bell.badge")
                    .font(Theme.font(22, weight: .semibold))
                Text("Choose a time on this device. You can turn reminders off here anytime.")
                    .foregroundStyle(Theme.secondary)
                Toggle("Daily reminder", isOn: $enabled)
                DatePicker("Local time", selection: $time, displayedComponents: .hourAndMinute).disabled(!enabled)
            } footer: { Text("Save to confirm. We skip today if you’ve already finished on this device.") }
            .disabled(!ready || saving)
            Section {
                Button(saving ? "Saving reminder…" : "Save reminder") {
                    saving = true
                    let wasEnabled = model.reminders.enabled
                    Task {
                        await model.reminders.configure(enabled: enabled, time: time, completedToday: model.completedCurrentPuzzle)
                        enabled = model.reminders.enabled
                        saving = false
                        if !wasEnabled, enabled, model.reminders.nextReminder != nil {
                            model.recordGrowthEvent(.reminderEnabled)
                        }
                    }
                }.disabled(!ready || saving || (enabled && model.reminders.permissionDenied))
                if let next = model.reminders.nextReminder {
                    LabeledContent("Next invitation", value: next.formatted(date: .abbreviated, time: .shortened))
                }
                if model.reminders.permissionDenied {
                    Text("Notifications are disabled in iOS. Allow them in Settings, then switch on your daily reminder and save.").font(.footnote)
                    Link("Open notification settings", destination: URL(string: UIApplication.openNotificationSettingsURLString)!)
                } else if let message = model.reminders.message {
                    Text(message).font(.footnote)
                }
            } footer: { Text("iOS asks permission when you save an enabled reminder. Focus and notification settings control delivery. Upcoming reminders refresh for the next 60 days whenever you play.") }
            Section {
                Picker("Email schedule", selection: $emailPreference) {
                    Text("Morning puzzle").tag("daily")
                    Text("Evening recap").tag("recap")
                    if model.player != nil { Text("Streak guard").tag("streak") }
                }
                TextField("you@example.com", text: $emailAddress)
                    .keyboardType(.emailAddress)
                    .textInputAutocapitalization(.never)
                    .autocorrectionDisabled()
                Button(emailSaving ? "Saving email…" : (emailEnabled ? "Update email reminder" : "Enable email reminder")) {
                    Task { await saveEmailReminder() }
                }
                .disabled(emailSaving || emailAddress.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
                if emailEnabled {
                    Button("Turn off email reminders", role: .destructive) {
                        Task { await disableEmailReminder() }
                    }
                    .disabled(emailSaving)
                }
                if let emailMessage {
                    Text(emailMessage).font(.footnote).foregroundStyle(Theme.secondary)
                }
            } header: {
                Text("Email reminder")
            } footer: {
                Text("Never more than one email a day.Synced with your Rebuzzle account across Web and iOS.".replacingOccurrences(of: "day.Synced", with: "day. Synced"))
            }
            Section("One tap back to your daily aha") {
                Label("Keep Rebuzzle on your Home Screen", systemImage: "square.grid.2x2")
                Text("Touch and hold your Home Screen, tap Edit → Add Widget, then search for Rebuzzle. The widget shows the next local daily reset and opens Play.").font(.footnote).foregroundStyle(Theme.secondary)
                Label("A little wonder on your Lock Screen", systemImage: "lock")
                Text("Touch and hold your Lock Screen, choose Customize, then add the Rebuzzle widget below the clock.").font(.footnote).foregroundStyle(Theme.secondary)
                SiriTipView(intent: PlayTodayIntent())
                ShortcutsLink()
            }
        }.scrollContentBackground(.hidden).background(Theme.canvas)
            .navigationTitle("A daily moment").navigationBarTitleDisplayMode(.inline)
            .task {
                await model.reminders.refreshAuthorization()
                enabled = model.reminders.enabled
                time = Calendar.current.date(bySettingHour: model.reminders.hour, minute: model.reminders.minute, second: 0, of: Date()) ?? Date()
                ready = true
                await loadEmailStatus()
            }
            .onChange(of: phase) { _, next in
                if next == .active {
                    Task {
                        await model.reminders.refreshAuthorization()
                        if model.reminders.permissionDenied { enabled = false }
                    }
                }
            }
    }

    @MainActor private func loadEmailStatus() async {
        guard let userID = model.player?.id else { return }
        if model.player?.guest == false, let acctEmail = model.player?.email, emailAddress.isEmpty {
            emailAddress = acctEmail
        }
        if let status = try? await model.api.fetchEmailNotificationStatus(userID: userID) {
            emailEnabled = status.enabled ?? false
            if let savedEmail = status.email, !savedEmail.isEmpty { emailAddress = savedEmail }
            if let pref = status.preference, ["daily", "recap", "streak"].contains(pref) {
                emailPreference = pref
            }
        }
    }

    @MainActor private func saveEmailReminder() async {
        let trimmed = emailAddress.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty, !emailSaving else { return }
        emailSaving = true
        emailMessage = nil
        defer { emailSaving = false }
        do {
            try await model.api.subscribeEmailNotifications(email: trimmed, preference: emailPreference)
            emailEnabled = true
            emailMessage = "Email reminders are active for \(trimmed)."
        } catch {
            emailMessage = error.localizedDescription
        }
    }

    @MainActor private func disableEmailReminder() async {
        guard let userID = model.player?.id, !emailSaving else { return }
        emailSaving = true
        emailMessage = nil
        defer { emailSaving = false }
        do {
            try await model.api.unsubscribeEmailNotifications(userID: userID)
            emailEnabled = false
            emailMessage = "Email reminders turned off."
        } catch {
            emailMessage = error.localizedDescription
        }
    }
}

struct CreateAccountView: View {
    @Environment(AppModel.self) private var model
    @Environment(\.dismiss) private var dismiss
    @State private var focusedField: Field?
    @State private var username = ""
    @State private var email = ""
    @State private var password = ""

    private enum Field { case username, email, password }

    var body: some View {
        Page(holdsField: true, inView: focusedField) {
            VStack(alignment: .leading, spacing: 10) {
                EveTile().frame(width: 40, height: 40)
                Eyebrow(text: "CREATE ACCOUNT")
                Text("Start your journey.").font(Theme.font(32, weight: .medium))
                Text("Keep your daily streak, medals, and Rebuzzle Plus access synced across iOS and the web.")
                    .font(Theme.font(16)).foregroundStyle(Theme.secondary)
            }
            VStack(alignment: .leading, spacing: 12) {
                Text("Username").font(Theme.font(14, weight: .medium))
                GameField(text: $username, focused: $focusedField.equals(.username), label: "Username", prompt: "Choose a username",
                          kind: .nickname, identifier: "signUpUsername") { focusedField = .email }
                    .id(Field.username)
                Text("Email").font(Theme.font(14, weight: .medium)).padding(.top, 8)
                GameField(text: $email, focused: $focusedField.equals(.email), label: "Email", prompt: "you@example.com",
                          kind: .email, identifier: "signUpEmail") { focusedField = .password }
                    .id(Field.email)
                Text("Password").font(Theme.font(14, weight: .medium)).padding(.top, 8)
                GameField(text: $password, focused: $focusedField.equals(.password), label: "Password", prompt: "At least 6 characters",
                          kind: .newPassword, returnKey: .done, identifier: "signUpPassword") { focusedField = nil }
                    .id(Field.password)
                if let error = model.accountError { Notice(message: error) }
                Button {
                    Task {
                        focusedField = nil
                        if await model.signUp(username: username, email: email, password: password) { dismiss() }
                    }
                } label: {
                    HStack { Text("Create account"); if model.busy { ProgressView().tint(Theme.canvas) } else { Image(systemName: "arrow.right") } }
                }.buttonStyle(CommitStyle()).disabled(model.busy || model.submitting)
            }
        }
        .navigationTitle("Create account").navigationBarTitleDisplayMode(.inline)
    }
}

struct ChangePasswordView: View {
    @Environment(AppModel.self) private var model
    @Environment(\.dismiss) private var dismiss
    @State private var focusedField: Field?
    @State private var currentPassword = ""
    @State private var newPassword = ""
    @State private var confirmPassword = ""
    @State private var localError: String?

    private enum Field { case current, next, confirm }

    var body: some View {
        Page(holdsField: true, inView: focusedField) {
            VStack(alignment: .leading, spacing: 8) {
                EveTile().frame(width: 40, height: 40)
                Eyebrow(text: "SECURITY")
                Text("Change password.").font(Theme.font(30, weight: .medium))
                Text("Choose a new password of at least 6 characters for your Rebuzzle account.")
                    .font(Theme.font(15)).foregroundStyle(Theme.secondary)
            }
            VStack(alignment: .leading, spacing: 12) {
                Text("Current password").font(Theme.font(14, weight: .medium))
                GameField(text: $currentPassword, focused: $focusedField.equals(.current), label: "Current password", prompt: "Current password",
                          kind: .password, identifier: "changeCurrentPassword") { focusedField = .next }
                    .id(Field.current)
                Text("New password").font(Theme.font(14, weight: .medium)).padding(.top, 8)
                GameField(text: $newPassword, focused: $focusedField.equals(.next), label: "New password", prompt: "At least 6 characters",
                          kind: .newPassword, identifier: "changeNewPassword") { focusedField = .confirm }
                    .id(Field.next)
                Text("Confirm new password").font(Theme.font(14, weight: .medium)).padding(.top, 8)
                GameField(text: $confirmPassword, focused: $focusedField.equals(.confirm), label: "Confirm new password", prompt: "Repeat new password",
                          kind: .newPassword, returnKey: .done, identifier: "changeConfirmPassword") { focusedField = nil }
                    .id(Field.confirm)
                if let message = localError ?? model.accountError { Notice(message: message) }
                Button {
                    focusedField = nil
                    localError = nil
                    guard newPassword.count >= 6 else {
                        localError = "New password must be at least 6 characters."
                        return
                    }
                    guard newPassword == confirmPassword else {
                        localError = "Passwords do not match."
                        return
                    }
                    Task {
                        if await model.changePassword(currentPassword: currentPassword, newPassword: newPassword) {
                            dismiss()
                        }
                    }
                } label: {
                    HStack { Text("Update password"); if model.busy { ProgressView().tint(Theme.canvas) } else { Image(systemName: "checkmark") } }
                }.buttonStyle(CommitStyle()).disabled(model.busy || model.submitting)
            }
        }
        .navigationTitle("Change password").navigationBarTitleDisplayMode(.inline)
    }
}

struct ForgotPasswordView: View {
    @Environment(AppModel.self) private var model
    @State private var emailFocused = false
    @State private var email = ""
    @State private var confirmationMessage: String?

    var body: some View {
        Page(holdsField: true, inView: emailFocused ? "resetEmail" : nil) {
            VStack(alignment: .leading, spacing: 8) {
                EveTile().frame(width: 40, height: 40)
                Eyebrow(text: "ACCOUNT RECOVERY")
                Text("Reset your password.").font(Theme.font(30, weight: .medium))
                Text("Enter your account email and we’ll send a reset link.")
                    .font(Theme.font(15)).foregroundStyle(Theme.secondary)
            }
            VStack(alignment: .leading, spacing: 12) {
                Text("Email").font(Theme.font(14, weight: .medium))
                GameField(text: $email, focused: $emailFocused, label: "Account email", prompt: "you@example.com",
                          kind: .email, returnKey: .done, identifier: "forgotPasswordEmail") { emailFocused = false }
                    .id("resetEmail")
                if let error = model.accountError { Notice(message: error) }
                if let confirmationMessage {
                    Label(confirmationMessage, systemImage: "envelope.badge")
                        .font(Theme.font(14)).foregroundStyle(Theme.success)
                }
                Button {
                    emailFocused = false
                    Task {
                        confirmationMessage = await model.requestPasswordReset(email: email)
                    }
                } label: {
                    HStack { Text("Send reset link"); if model.busy { ProgressView().tint(Theme.canvas) } else { Image(systemName: "paperplane") } }
                }.buttonStyle(CommitStyle()).disabled(model.busy || email.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
            }
        }
        .navigationTitle("Reset password").navigationBarTitleDisplayMode(.inline)
    }
}
