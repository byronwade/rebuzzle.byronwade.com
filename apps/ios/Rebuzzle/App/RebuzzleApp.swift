import SwiftUI

@main struct RebuzzleApp: App {
    init() { NotificationDelegate.shared.install() }
    var body: some Scene {
        WindowGroup {
            #if DEBUG
            if ProcessInfo.processInfo.environment["XCTestConfigurationFilePath"] != nil {
                // Hosted unit tests create their own models and StoreKit listeners.
                Color.clear
            } else {
                ApplicationView()
            }
            #else
            ApplicationView()
            #endif
        }
    }
}
private struct ApplicationView: View {
    @State private var model = AppModelFactory.make()
    @AppStorage("appearance") private var appearance = "system"
    @AppStorage("uiFixtureDailySolvePulseRequestCount") private var solvePulseRequestCount = 0
    var body: some View {
        RootView().environment(model)
            .preferredColorScheme(appearance == "dark" ? .dark : appearance == "light" ? .light : nil)
            .tint(Theme.accent)
            #if DEBUG
            .overlay {
                if ProcessInfo.processInfo.arguments.contains("--ui-fixture") {
                    Text(String(solvePulseRequestCount))
                        .accessibilityIdentifier("fixtureDailySolvePulseRequestCount")
                        .accessibilityElement()
                        .frame(width: 1, height: 1)
                        .opacity(0.01)
                        .allowsHitTesting(false)
                }
            }
            #endif
    }
}
enum AppTab: Hashable { case play, journey, community, leaders, you }

enum RebuzzleRoute: Hashable {
    case journal
    case plus(source: PlusOfferSource)
    case reminder
    case help
    case signIn
    case createAccount
    case guestUpgrade
    case changePassword
    case forgotPassword
    case deleteAccount
    case archive
    case studio
    case communityPuzzle(slug: String)
    case creator(username: String)
    case journalEntry(entryID: String, accountID: String?)
    /// Opens at one group of medals, or at the top.
    case medals(ladder: String? = nil)
    case ranks
}

struct RootView: View {
    @Environment(AppModel.self) private var model
    @Environment(\.scenePhase) private var phase
    @State private var playPath = NavigationPath()
    @State private var journeyPath = NavigationPath()
    @State private var communityPath = NavigationPath()
    @State private var leadersPath = NavigationPath()
    @State private var youPath = NavigationPath()
    @State private var returnRouter = ReturnRouter.shared
    @State private var tabsHeight: CGFloat = 106
    var body: some View {
        @Bindable var model = model
        ZStack(alignment: .bottom) {
            // Let the system retain each stack's destination state (drafts, hints and
            // active practice rounds). Only our game controls draw the tab bar.
            TabView(selection: $model.selectedTab) {
                NavigationStack(path: $playPath) {
                    TodayView().aboveTabs()
                        .navigationDestination(for: RebuzzleRoute.self) { destination(for: $0).aboveTabs() }
                }
                .toolbarVisibility(.hidden, for: .tabBar)
                .tag(AppTab.play)
                NavigationStack(path: $journeyPath) {
                    ProgressViewScreen().aboveTabs()
                        .navigationDestination(for: RebuzzleRoute.self) { destination(for: $0).aboveTabs() }
                }
                .toolbarVisibility(.hidden, for: .tabBar)
                .tag(AppTab.journey)
                NavigationStack(path: $communityPath) {
                    CommunityView().aboveTabs()
                        .navigationDestination(for: RebuzzleRoute.self) { destination(for: $0).aboveTabs() }
                }
                .toolbarVisibility(.hidden, for: .tabBar)
                .tag(AppTab.community)
                NavigationStack(path: $leadersPath) {
                    LeadersView().aboveTabs()
                        .navigationDestination(for: RebuzzleRoute.self) { destination(for: $0).aboveTabs() }
                }
                .toolbarVisibility(.hidden, for: .tabBar)
                .tag(AppTab.leaders)
                NavigationStack(path: $youPath) {
                    SettingsView().aboveTabs()
                        .navigationDestination(for: RebuzzleRoute.self) { destination(for: $0).aboveTabs() }
                }
                .toolbarVisibility(.hidden, for: .tabBar)
                .tag(AppTab.you)
            }
            .environment(\.tabsHeight, tabsHeight)
            GameNavigation(selection: $model.selectedTab)
                .onGeometryChange(for: CGFloat.self) { $0.size.height + $0.safeAreaInsets.bottom } action: { tabsHeight = $0 }
        }
        // The keyboard slides over the tabs, and each page makes its own room for it.
        .ignoresSafeArea(.keyboard, edges: .bottom)
        .background(Theme.canvas)
        .onOpenURL { returnRouter.open($0) }
        .fullScreenCover(item: $model.heroMoment) { HeroMomentView(moment: $0) }
        // The moment is simply there: only its art and bar move.
        .transaction(value: model.heroMoment?.id) { $0.disablesAnimations = true }
        .onChange(of: model.player?.id) {
            playPath = NavigationPath()
            journeyPath = NavigationPath()
            communityPath = NavigationPath()
            leadersPath = NavigationPath()
            youPath = NavigationPath()
        }
        .onChange(of: returnRouter.request) { _, request in
            guard let request else { return }
            let source = returnRouter.entrySource
            model.saveDraft()
            model.selectedTab = .play
            playPath = NavigationPath()
            Task { @MainActor in
                await model.load(entrySource: source)
                if returnRouter.request == request { returnRouter.request = nil }
            }
        }
        .task {
            await model.reminders.refreshAuthorization()
            await model.load()
            await model.purchases.load()
            await model.retryJournalSyncIfNeeded()
        }
        .task(id: model.daily?.nextPuzzleTime) {
            guard !ProcessInfo.processInfo.arguments.contains("--ui-expired-reset-manual") else { return }
            guard let raw = model.daily?.nextPuzzleTime, let next = ResultView.date(raw) else { return }
            while !Task.isCancelled {
                let seconds = next.timeIntervalSinceNow + 1
                if seconds > 0 {
                    do { try await Task.sleep(for: .seconds(min(seconds, 86_400))) } catch { return }
                    continue
                }
                if model.busy || model.submitting {
                    do { try await Task.sleep(for: .seconds(1)) } catch { return }
                    continue
                }
                await model.load()
                guard model.daily?.nextPuzzleTime == raw else { return }
                // Keep trying after a transient failure or a server still publishing yesterday.
                do { try await Task.sleep(for: .seconds(30)) } catch { return }
            }
        }
        .onChange(of: phase) { _, next in
            if next == .active {
                Task {
                    await model.reminders.refreshAuthorization()
                    await model.load()
                    await model.purchases.refreshEntitlements()
                    await model.retryJournalSyncIfNeeded()
                }
            }
            if next == .background { model.saveDraft() }
        }
    }

    @ViewBuilder
    private func destination(for route: RebuzzleRoute) -> some View {
        switch route {
        case .journal:
            JournalView()
        case let .plus(source):
            PlusView(source: source)
        case .reminder:
            ReminderView()
        case .help:
            HelpView()
        case .signIn:
            SignInView()
        case .createAccount:
            CreateAccountView()
        case .guestUpgrade:
            GuestUpgradeView()
        case .changePassword:
            ChangePasswordView()
        case .forgotPassword:
            ForgotPasswordView()
        case .deleteAccount:
            DeleteAccountView()
        case .archive:
            ArchiveView()
        case .studio:
            StudioView()
        case let .communityPuzzle(slug):
            CommunityPuzzleView(slug: slug)
        case let .creator(username):
            CreatorProfileView(username: username)
        case let .medals(ladder):
            MedalsView(ladder: ladder)
        case .ranks:
            RanksView()
        case let .journalEntry(entryID, accountID):
            if model.player?.id == accountID,
               let entry = model.journal.entries.first(where: { $0.id == entryID }) {
                JournalDetail(entry: entry, accountID: accountID)
            } else {
                ContentUnavailableView(
                    "Journal entry unavailable",
                    systemImage: "book.closed",
                    description: Text("This entry isn't available for the current Rebuzzle account.")
                )
            }
        }
    }
}
