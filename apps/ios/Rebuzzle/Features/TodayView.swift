import SwiftUI
import UIKit
import RebuzzleCore

struct TodayView: View {
    @Environment(AppModel.self) private var model
    @AppStorage("haptics") private var haptics = true
    @Environment(\.scenePhase) private var phase
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @Environment(\.dynamicTypeSize) private var typeSize
    @Environment(\.horizontalSizeClass) private var widthClass
    @State private var help = false
    @State private var quickStartUsesIntro = false
    @AppStorage("hasSeenFirstSessionQuickStart") private var hasSeenFirstSessionQuickStart = false
    @State private var study: PuzzleStudy?
    @State private var dailyShareRequest: DailyResultShareRequest?
    @State private var showingExpiredReviewFor: String?
    @State private var hintFeedback = 0
    @State private var dailyThoughtEditor = false
    @State private var answerFocus = AnswerFocus<String>()
    @State private var revisitingClue = false
    @AppStorage("gameSounds") private var gameSounds = false
    @State private var sounds = GameSounds()
    var body: some View {
        @Bindable var model = model
        ScrollViewReader { scroll in
        Page(spacing: 14, inView: revisitingClue ? nil : answerFocus.keptInView) {
            if let daily = model.daily {
                if model.game?.gameOver == true {
                    Text("Daily puzzle · " + dateLabel)
                        .font(Theme.font(13, weight: .medium)).foregroundStyle(Theme.secondary)
                        .id("dailyHeader")
                    ResultView(shareRequest: $dailyShareRequest)
                    conversation
                } else {
                    let compactBoard = widthClass == .compact && !typeSize.isAccessibilitySize
                    VStack(spacing: 0) {
                        let stageHeader = typeSize.isAccessibilitySize
                            ? AnyLayout(VStackLayout(alignment: .leading, spacing: 8))
                            : AnyLayout(HStackLayout(alignment: .center, spacing: 8))
                        stageHeader {
                            VStack(alignment: .leading, spacing: 3) {
                                Text("Daily puzzle · " + dateLabel)
                                    .font(Theme.font(12, weight: .semibold, relativeTo: .caption))
                                    .foregroundStyle(Theme.accent)
                                    .fixedSize(horizontal: false, vertical: true)
                                Text(daily.puzzle.typeName)
                                    .font(Theme.display(25)).tracking(-0.6)
                                    .fixedSize(horizontal: false, vertical: true)
                                    .accessibilityAddTraits(.isHeader)
                            }
                            if !typeSize.isAccessibilitySize { Spacer(minLength: 0) }
                            HStack(spacing: 4) {
                                DifficultyBadge(difficulty: daily.puzzle.difficulty)
                                    .padding(.horizontal, 9).padding(.vertical, 6)
                                    .background(Theme.canvas, in: RoundedRectangle(cornerRadius: 8))
                                    .accessibilityIdentifier("dailyDifficultyTier")
                                Button {
                                    answerFocus.focused = false
                                    study = PuzzleStudy(puzzle: daily.puzzle)
                                } label: {
                                    Image(systemName: "arrow.up.left.and.arrow.down.right")
                                        .font(.system(size: 17, weight: .bold))
                                        .frame(minWidth: 44, minHeight: 44)
                                        .contentShape(Rectangle())
                                }
                                .buttonStyle(KeyStyle(width: 44))
                                .accessibilityLabel("Study puzzle")
                                .accessibilityIdentifier("studyPuzzle")
                            }
                        }
                        .padding(.leading, 16).padding(.trailing, 6).padding(.vertical, compactBoard ? 8 : 12)
                        Rectangle().fill(Theme.line).frame(height: 1)
                        // Fit the turns and hint above the keyboard by trimming whitespace
                        // before focus changes. The artwork keeps its intrinsic size.
                        PuzzleBoard(puzzle: daily.puzzle, compactSpacing: compactBoard)
                            .padding(.horizontal, 16).padding(.vertical, compactBoard ? 4 : 8)
                        Rectangle().fill(Theme.line).frame(height: 1)
                        DailyMarks(game: model.game)
                            .padding(.horizontal, 16).padding(.vertical, compactBoard ? 8 : 12)
                            .background(Theme.keyTint)
                    }
                    .id("dailyHeader")
                    .background(Theme.panel)
                    .clipShape(RoundedRectangle(cornerRadius: 20))
                    .overlay(RoundedRectangle(cornerRadius: 20).strokeBorder(Theme.keyEdge, lineWidth: 1.75))
                    .background(RoundedRectangle(cornerRadius: 20).fill(Theme.keyEdge).offset(y: 4))
                    .padding(.bottom, 4)
                    VStack(alignment: .leading, spacing: 10) {
                        if model.game?.attempts.isEmpty == false || !model.nudgeReveals.isEmpty { conversation }
                        if model.game?.gameOver != true, model.hintsShown < daily.puzzle.hints.count {
                            Button {
                                answerFocus.focused = false
                                let previous = model.hintsShown
                                model.revealHint()
                                if model.hintsShown > previous {
                                    hintFeedback += 1
                                    if gameSounds { sounds.play(.nudge) }
                                }
                            } label: {
                                Group {
                                    if typeSize.isAccessibilitySize {
                                        VStack(alignment: .leading, spacing: 10) {
                                            nudgeButtonCopy
                                                .frame(maxWidth: .infinity, alignment: .leading)
                                            Text("A hint appears in your conversation")
                                                .font(Theme.font(12)).foregroundStyle(Theme.secondary)
                                                .fixedSize(horizontal: false, vertical: true)
                                                .frame(maxWidth: .infinity, alignment: .leading)
                                            Text("\(daily.puzzle.hints.count - model.hintsShown) left")
                                                .font(Theme.font(12, weight: .medium))
                                                .foregroundStyle(Theme.secondary)
                                        }
                                        .frame(maxWidth: .infinity, alignment: .leading)
                                        .padding(12)
                                    } else {
                                        HStack(spacing: 12) {
                                            nudgeButtonCopy
                                            Spacer(minLength: 6)
                                            Text("\(daily.puzzle.hints.count - model.hintsShown) left")
                                                .font(Theme.font(11, weight: .medium))
                                                .foregroundStyle(Theme.secondary)
                                        }
                                        .frame(minHeight: 46)
                                        .padding(.horizontal, 4)
                                    }
                                }
                                .contentShape(Rectangle())
                            }
                            .buttonStyle(KeyStyle(width: nil))
                            .disabled(!model.sessionReady)
                            .accessibilityLabel("Ask Eve for a nudge")
                            .accessibilityHint("Reveals the next hint in your conversation")
                            .accessibilityIdentifier("askEveForNudge")
                        }
                        if model.game?.scoreLocked == true {
                            scoreLockCard.id("scoreLockCard")
                        }
                        // At every other size the answer bar shows this.
                        if typeSize.isAccessibilitySize, !awaitingScoreLockDecision, let error = model.error {
                            Notice(message: error).id("answerNotice")
                        }
                        if let review = model.game?.expiredReview, model.dismissedReview != model.dailyChoice(for: review.puzzleId) {
                            expiredReviewCard(review)
                        }
                    }.id("answerSection")
                    if model.canSaveDailyThought {
                        Button {
                            answerFocus.focused = false
                            dailyThoughtEditor = true
                        } label: {
                            HStack(spacing: 10) {
                                dailyThoughtIcon
                                VStack(alignment: .leading, spacing: 2) {
                                    Text("Save a thought").font(Theme.font(14, weight: .semibold))
                                    Text(dailyThoughtSubtitle).font(Theme.font(12)).foregroundStyle(Theme.secondary)
                                }
                                Spacer(minLength: 0)
                                Image(systemName: "chevron.right").font(.caption).foregroundStyle(Theme.secondary)
                            }
                            .frame(maxWidth: .infinity, minHeight: 48, alignment: .leading)
                            .contentShape(Rectangle())
                        }
                        .buttonStyle(.plain)
                        .accessibilityLabel("Save a thought")
                        .accessibilityHint("Write a private note and return to it later. It is not sent to Eve or submitted as an answer.")
                        .accessibilityIdentifier("saveDailyThought")
                    }
                }
            } else if model.busy {
                VStack(spacing: 16) { ProgressView(); Text("Finding today’s puzzle…").font(Theme.font(15)) }.frame(maxWidth: .infinity, minHeight: 280)
            } else {
                ContentUnavailableView("A puzzle worth waiting for", systemImage: "wifi.slash", description: Text(model.error ?? "Connect to load today’s puzzle."))
                Button("Try again") { Task { await model.load() } }.buttonStyle(CommitStyle())
            }
            if let error = model.storageError { Notice(message: error) }
        }
        .onScrollPhaseChange { old, phase, context in
            // A compact board can show the entire reply, even after the player
            // scrolls back to the clue. Only a player scroll changes that choice.
            guard phase == .idle, old == .interacting || old == .decelerating else { return }
            let geometry = context.geometry
            revisitingClue = geometry.contentOffset.y + geometry.contentInsets.top <= 1
        }
        .onChange(of: model.acceptedTurn) { _, turn in
            guard turn != nil else { return }
            revisitingClue = false
            let destination = model.game?.gameOver == true
                ? "dailyHeader"
                : awaitingScoreLockDecision
                    ? "scoreLockCard"
                    : "answerSection"
            let anchor: UnitPoint = model.game?.gameOver == true || awaitingScoreLockDecision
                ? .top
                : .bottom
            Task { @MainActor in
                await Task.yield()
                withAnimation(reduceMotion ? nil : .easeOut(duration: 0.12)) {
                    scroll.scrollTo(destination, anchor: anchor)
                }
            }
        }
        .onChange(of: hintFeedback) { old, new in
            guard new > old else { return }
            revisitingClue = false
            Task { @MainActor in
                await Task.yield()
                withAnimation(reduceMotion ? nil : .easeOut(duration: 0.12)) {
                    scroll.scrollTo("answerSection", anchor: .bottom)
                }
            }
        }
        .onChange(of: model.error) { _, error in
            guard error != nil, typeSize.isAccessibilitySize else { return }
            Task { @MainActor in
                await Task.yield()
                withAnimation(reduceMotion ? nil : .easeOut(duration: 0.12)) {
                    scroll.scrollTo("answerNotice", anchor: .bottom)
                }
            }
        }
        .onChange(of: model.game?.gameOver) { wasOver, isOver in
            // A reveal ends the game without issuing a scored turn.
            guard wasOver == false, isOver == true, model.game?.wasSuccessful != true else { return }
            Task { @MainActor in
                await Task.yield()
                scroll.scrollTo("dailyHeader", anchor: .top)
            }
        }
        }
        .toolbar(.hidden, for: .navigationBar)
        .safeAreaInset(edge: .top, spacing: 0) {
            GameHeader(title: "Rebuzzle") {
                answerFocus.focused = false
                quickStartUsesIntro = false
                help = true
            }
        }
        .safeAreaInset(edge: .bottom, spacing: 0) { answerBar }
        .sheet(isPresented: $help, onDismiss: {
            hasSeenFirstSessionQuickStart = true
            quickStartUsesIntro = false
        }) {
            HelpView(firstSession: quickStartUsesIntro)
        }
        .sheet(item: $study) { selection in
            PuzzleStudyView(puzzle: selection.puzzle)
        }
        .sheet(isPresented: $dailyThoughtEditor) {
            DailyThoughtSheet()
        }
        .refreshable { await model.load() }
        .onChange(of: model.game?.expiredReview.flatMap { model.dailyChoice(for: $0.puzzleId) }) { _, _ in
            showingExpiredReviewFor = nil
        }
        .onChange(of: model.canSaveDailyThought) { _, canSave in
            if !canSave { dailyThoughtEditor = false }
        }
        .task(id: model.daily?.puzzle.id) {
            revisitingClue = false
            guard model.daily != nil, !hasSeenFirstSessionQuickStart, !help else { return }
            quickStartUsesIntro = true
            help = true
        }
        .overlay { CelebrationBurst(turn: model.acceptedTurn) }
        .onChange(of: model.acceptedTurn) { _, turn in
            guard let turn, gameSounds, phase == .active else { return }
            sounds.play(turn.mark == .solved ? .click : .stamp)
        }
        .sensoryFeedback(.selection, trigger: hintFeedback) { _, _ in haptics }
        .sensoryFeedback(.success, trigger: model.acceptedTurn) { _, turn in
            phase == .active && haptics && turn?.mark == .solved
        }
        .sensoryFeedback(.impact(weight: .light), trigger: model.acceptedTurn) { _, turn in
            phase == .active && haptics && turn != nil && turn?.mark != .solved
        }
    }
    /// Kept out of `body`, which is already near the type checker's time budget.
    @ViewBuilder private var answerBar: some View {
        @Bindable var model = model
        if model.daily != nil, model.game?.gameOver != true, !awaitingScoreLockDecision {
            AnswerBar(text: $model.draft, focused: $answerFocus.focused, message: model.error,
                      fieldIdentifier: "answerField", hideIdentifier: "dismissAnswerKeyboard", submit: submitAnswer) {
                if needsRefresh {
                    AnswerKey(title: "Refresh", icon: "arrow.clockwise", label: "Refresh progress", primary: false,
                              busy: model.busy, action: submitAnswer)
                        .disabled(model.busy)
                } else {
                    AnswerKey(label: model.submitting ? "Checking…" : "Check answer", busy: model.submitting, action: submitAnswer)
                        .disabled(model.submitting || model.busy || !model.sessionReady)
                        .accessibilityIdentifier("checkAnswer")
                }
            }
            .onChange(of: model.draft) { _, _ in model.saveDraft() }
        }
    }
    private var needsRefresh: Bool { model.needsReconciliation || (!model.sessionReady && !model.busy) }
    /// The key beside the box and the return key do the same.
    private func submitAnswer() {
        guard !model.submitting, !model.busy else { return }
        if needsRefresh { Task { await model.load() }; return }
        // The keyboard makes way for the reply. With something to put right first it stays, or opens.
        answerFocus.focused = model.draftProblem != nil
        Task { await model.submit() }
    }
    private var awaitingScoreLockDecision: Bool {
        guard let game = model.game else { return false }
        return game.scoreLocked == true && game.phase == "score_locked" && model.continuedDaily != model.dailyChoice(for: game.puzzleId)
    }
    private var scoreLockCard: some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack(alignment: .top, spacing: 10) {
                Image(systemName: "scope").font(.system(size: 17, weight: .semibold)).foregroundStyle(Theme.accent)
                VStack(alignment: .leading, spacing: 5) {
                    Text("Your scored round is complete.")
                        .font(Theme.font(15, weight: .semibold))
                        .accessibilityIdentifier("scoreLockedMessage")
                    Text("Your three guesses are saved. Keep solving for free or see the answer when you’re ready.")
                        .font(Theme.font(13)).foregroundStyle(Theme.secondary)
                        .fixedSize(horizontal: false, vertical: true)
                }
            }
            if awaitingScoreLockDecision, let error = model.error { Notice(message: error) }
            if awaitingScoreLockDecision {
                let actions = typeSize.isAccessibilitySize
                    ? AnyLayout(VStackLayout(alignment: .leading, spacing: 12))
                    : AnyLayout(HStackLayout(spacing: 10))
                actions {
                    Button {
                        if let puzzleID = model.game?.puzzleId {
                            model.continuedDaily = model.dailyChoice(for: puzzleID)
                        }
                        answerFocus.focused = false
                    } label: {
                        Label("Keep solving", systemImage: "arrow.right")
                            .frame(maxWidth: .infinity, minHeight: 44)
                    }
                    .buttonStyle(CommitStyle())
                    .disabled(model.submitting || model.busy)
                    .accessibilityIdentifier("continueSolving")
                    Button {
                        answerFocus.focused = false
                        Task { await model.revealAnswer() }
                    } label: {
                        HStack(spacing: 6) {
                            if model.submitting { ProgressView().tint(Theme.ink) }
                            Text("Reveal")
                        }
                        .frame(minWidth: 82, minHeight: 44)
                    }
                    .buttonStyle(.plain)
                    .foregroundStyle(Theme.ink)
                    .padding(.horizontal, 12)
                    .background(Theme.panel, in: RoundedRectangle(cornerRadius: 10))
                    .overlay(RoundedRectangle(cornerRadius: 10).strokeBorder(Theme.secondary.opacity(0.25), lineWidth: 1))
                    .disabled(model.submitting || model.busy)
                    .accessibilityIdentifier("revealAnswer")
                }
            } else {
                HStack {
                    Text("Score locked · puzzle still open")
                        .font(Theme.font(12, weight: .medium)).foregroundStyle(Theme.secondary)
                    Spacer(minLength: 8)
                    Button("Reveal answer") { answerFocus.focused = false; Task { await model.revealAnswer() } }
                        .font(Theme.font(12, weight: .semibold)).foregroundStyle(Theme.accent)
                        .disabled(model.submitting || model.busy)
                        .accessibilityIdentifier("revealAnswer")
                }
            }
        }
        .padding(14)
        .background(Theme.field, in: RoundedRectangle(cornerRadius: 16))
        .overlay(RoundedRectangle(cornerRadius: 16).strokeBorder(Theme.accent.opacity(0.28), lineWidth: 1))
    }
    private func expiredReviewCard(_ review: ExpiredDailyReview) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack(alignment: .top, spacing: 10) {
                Image(systemName: "clock.arrow.circlepath").foregroundStyle(Theme.accent)
                VStack(alignment: .leading, spacing: 4) {
                    Text("Yesterday’s puzzle")
                        .font(Theme.font(14, weight: .semibold))
                    Text("Your new daily is ready. Review the connection from yesterday whenever you like.")
                        .font(Theme.font(12)).foregroundStyle(Theme.secondary)
                        .fixedSize(horizontal: false, vertical: true)
                }
                Spacer(minLength: 0)
                Button {
                    model.dismissedReview = model.dailyChoice(for: review.puzzleId)
                    showingExpiredReviewFor = nil
                } label: {
                    Image(systemName: "xmark.circle.fill").font(.system(size: 18)).foregroundStyle(Theme.secondary)
                }
                .accessibilityLabel("Dismiss yesterday’s puzzle review")
                .accessibilityIdentifier("dismissExpiredReview")
            }
            if showingExpiredReviewFor == review.puzzleId {
                Text(review.answer)
                    .font(Theme.display(24)).tracking(-0.5)
                    .accessibilityIdentifier("expiredReviewAnswer")
                if !review.explanation.isEmpty {
                    Text(review.explanation).font(Theme.font(13)).foregroundStyle(Theme.secondary)
                }
            } else {
                Button("Review yesterday’s answer") {
                    showingExpiredReviewFor = review.puzzleId
                }
                .font(Theme.font(13, weight: .semibold)).foregroundStyle(Theme.accent)
                .accessibilityIdentifier("reviewExpiredAnswer")
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(14)
        .background(Theme.field, in: RoundedRectangle(cornerRadius: 16))
    }
    private var conversation: some View {
        let entries = DailyConversationTimeline.entries(attempts: model.game?.attempts ?? [], reveals: model.nudgeReveals)
        return VStack(alignment: .leading, spacing: 24) {
            ForEach(entries) { entry in
                // The ForEach builds either a guess or a hint. Give the scroll reader a
                // single, explicit destination for the whole turn, including Eve's reply.
                turn(entry).id(entry.id).onScrollVisibilityChange(threshold: 0.95) { visible in
                    if entry.id == entries.last?.id { answerFocus.newestInView = visible ? entry.id : nil }
                }
            }
        }
    }
    @ViewBuilder private func turn(_ entry: DailyConversationEntry) -> some View {
        switch entry {
        case .guess(let guess):
            GuessTurnView(guess: guess, reply: model.eve.replies[guess.attemptNumber],
                          pending: model.eve.pendingAttempts.contains(guess.attemptNumber),
                          failed: model.eve.failedAttempts.contains(guess.attemptNumber),
                          canRetry: !model.eve.pendingAttempts.contains(guess.attemptNumber),
                          latest: guess.id == model.game?.attempts.last?.id,
                          onRetry: { _ = model.eve.retry(guess: guess) })
        case .nudge(let reveal):
            if let daily = model.daily, daily.puzzle.hints.indices.contains(reveal.hintIndex) {
                EveNudgeTurnView(number: reveal.hintIndex + 1, hint: daily.puzzle.hints[reveal.hintIndex])
            }
        }
    }
    private var dailyThoughtIcon: some View {
        Image(systemName: "pencil.and.list.clipboard")
            .font(.system(size: 17, weight: .semibold))
            .foregroundStyle(Theme.accent)
            .frame(width: 42, height: 42)
            .background(Theme.accent.opacity(0.10), in: RoundedRectangle(cornerRadius: 13))
    }
    private var dailyThoughtSubtitle: String {
        model.dailyThought.isEmpty ? "Leave yourself a clue for later" : "Your thought is saved on this device"
    }
    private static let puzzleDateParser: DateFormatter = {
        let formatter = DateFormatter()
        formatter.locale = Locale(identifier: "en_US_POSIX")
        formatter.dateFormat = "yyyy-MM-dd"
        return formatter
    }()
    private var dateLabel: String {
        guard let date = model.daily?.puzzleDate else { return Date().formatted(.dateTime.weekday(.wide).month(.wide).day()) }
        guard let parsed = Self.puzzleDateParser.date(from: date) else { return date }
        return parsed.formatted(.dateTime.weekday(.abbreviated).month(.abbreviated).day())
    }
    private var nudgeButtonCopy: some View {
        HStack(alignment: .center, spacing: 10) {
            EveTile().frame(width: 32, height: 32)
            Text("Ask Eve for a nudge")
                .font(Theme.font(14, weight: .semibold))
                .fixedSize(horizontal: false, vertical: true)
                .frame(maxWidth: .infinity, alignment: .leading)
        }
    }
}

private struct DailyThoughtSheet: View {
    @Environment(AppModel.self) private var model
    @Environment(\.dismiss) private var dismiss
    @Environment(\.dynamicTypeSize) private var typeSize
    @FocusState private var editorFocused: Bool
    @State private var thought = ""

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 18) {
                    VStack(alignment: .leading, spacing: 8) {
                        Text("Pick up where you left off.")
                            .font(Theme.display(30))
                            .tracking(-0.6)
                            .fixedSize(horizontal: false, vertical: true)
                        Text("Jot down a connection, a hunch, or what you want to try next.")
                            .font(Theme.font(15))
                            .foregroundStyle(Theme.secondary)
                            .fixedSize(horizontal: false, vertical: true)
                    }

                    VStack(alignment: .leading, spacing: 10) {
                        HStack {
                            Text("TODAY’S THOUGHT")
                                .font(Theme.font(11, weight: .semibold))
                                .tracking(1.1)
                                .foregroundStyle(Theme.secondary)
                            Spacer()
                            Text("\(thought.count)/600")
                                .font(Theme.font(12, weight: .medium))
                                .monospacedDigit()
                                .foregroundStyle(Theme.secondary)
                                .accessibilityLabel("\(thought.count) of 600 characters")
                        }
                        ZStack(alignment: .topLeading) {
                            if thought.isEmpty {
                                Text("What have you noticed so far?")
                                    .font(.body)
                                    .foregroundStyle(Theme.secondary.opacity(0.78))
                                    .padding(.horizontal, 8)
                                    .padding(.vertical, 9)
                                    .allowsHitTesting(false)
                            }
                            TextEditor(text: $thought)
                                .font(.body)
                                .foregroundStyle(Theme.ink)
                                .scrollContentBackground(.hidden)
                                .focused($editorFocused)
                                .accessibilityLabel("Private thought for today’s puzzle")
                                .accessibilityHint("Saved on this device and never sent to Eve or submitted as a guess.")
                                .accessibilityIdentifier("dailyThoughtEditor")
                        }
                        .frame(minHeight: 176)
                        .padding(8)
                        .background(Theme.panel, in: RoundedRectangle(cornerRadius: 10))
                        .overlay(RoundedRectangle(cornerRadius: 10)
                            .strokeBorder(editorFocused ? Theme.accent : Theme.outline.opacity(0.55), lineWidth: editorFocused ? 2 : 1.5))
                        Text("Saved on this device for today’s puzzle. It is never sent to Eve, submitted as a guess, or shared.")
                            .font(Theme.font(12))
                            .foregroundStyle(Theme.secondary)
                            .fixedSize(horizontal: false, vertical: true)
                    }

                    if !thought.isEmpty {
                        Button("Clear thought", systemImage: "trash") {
                            thought = ""
                            editorFocused = false
                            model.saveDailyThought("")
                        }
                        .font(Theme.font(14, weight: .semibold))
                        .foregroundStyle(Theme.secondary)
                        .frame(minHeight: 44, alignment: .leading)
                        .accessibilityIdentifier("clearDailyThought")
                    }
                }
                .padding(20)
                .frame(maxWidth: .infinity, alignment: .leading)
            }
            .scrollDismissesKeyboard(.interactively)
            .doneKey(showing: editorFocused, identifier: "dismissDailyThoughtKeyboard") { editorFocused = false }
            .background(Theme.canvas.ignoresSafeArea())
            .navigationTitle("Save a thought")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    Button("Done") {
                        editorFocused = false
                        dismiss()
                    }
                    .fontWeight(.semibold)
                    .accessibilityIdentifier("closeDailyThought")
                }
            }
            .onAppear { thought = model.dailyThought }
            .onChange(of: model.dailyThought) { _, updated in
                if thought != updated { thought = updated }
            }
            .onChange(of: model.canSaveDailyThought) { _, canSave in
                guard !canSave else { return }
                thought = ""
                editorFocused = false
                dismiss()
            }
            .onChange(of: thought) { _, updated in
                let bounded = String(updated.prefix(600))
                if bounded != updated { thought = bounded }
                model.saveDailyThought(bounded)
            }
        }
        .presentationDetents(typeSize.isAccessibilitySize ? [.large] : [.medium, .large])
        .presentationDragIndicator(.visible)
    }
}

private struct PuzzleStudy: Identifiable {
    let id = UUID()
    let puzzle: Puzzle
}

private struct PuzzleStudyView: View {
    @Environment(\.dismiss) private var dismiss
    let puzzle: Puzzle

    var body: some View {
        NavigationStack {
            Page {
                Text("Take your time. Your guesses stay here.")
                    .font(Theme.font(16)).foregroundStyle(Theme.secondary)
                    .fixedSize(horizontal: false, vertical: true)
                PuzzleBoard(puzzle: puzzle)
                    .padding(16)
                    .background(Theme.panel, in: RoundedRectangle(cornerRadius: 20))
                    .overlay(RoundedRectangle(cornerRadius: 20).strokeBorder(Theme.secondary.opacity(0.20), lineWidth: 1))
            }
            .navigationTitle("Study puzzle")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    Button("Close", systemImage: "xmark") { dismiss() }
                        .accessibilityIdentifier("closeStudyPuzzle")
                }
            }
        }
    }
}

struct PuzzleBoard: View {
    let clue: String
    let visual: PuzzleVisual?
    private let minimumHeight: CGFloat
    init(puzzle: Puzzle, compactSpacing: Bool = false) {
        self.init(clue: puzzle.clue, visual: puzzle.visual, compactSpacing: compactSpacing)
    }
    init(clue: String, visual: PuzzleVisual?, compactSpacing: Bool = false) {
        self.clue = clue
        self.visual = visual
        // Only a minimum. Tall layouts, long text and the reviewed raster keep their full size.
        self.minimumHeight = compactSpacing ? 108 : 190
    }
    var body: some View {
        Group {
            if let canonical = visual?.canonicalBoard {
                CanonicalBoardView(board: canonical, clue: clue)
            } else {
                Group {
                    if let visual, visual.mode != "unicode", let layers = visual.layers, !layers.isEmpty {
                        VisualBoard(visual: visual, layers: layers, minimumHeight: minimumHeight)
                    } else {
                        Text(clue).font(Theme.font(clue.count > 40 ? 26 : 44, weight: .medium, relativeTo: .largeTitle))
                            .multilineTextAlignment(.center).lineSpacing(12).textSelection(.enabled)
                            .frame(maxWidth: .infinity, minHeight: minimumHeight).padding(.vertical, 12)
                    }
                }.accessibilityLabel("Puzzle: \(clue)")
            }
        }
    }
}
struct ResultView: View {
    @Environment(AppModel.self) private var model
    @Environment(\.dynamicTypeSize) private var typeSize
    @Binding var shareRequest: DailyResultShareRequest?
    @State private var renderedShareSummary: DailyShareSummary?
    @State private var renderedSharePNG: Data?
    var body: some View {
        if let game = model.game {
            let continuationGuessCount = max(0, game.attempts.count - game.maxAttempts)
            let hasContinuationGuesses = continuationGuessCount > 0
            let resultOutcome = game.wasSuccessful == true ? "solved" : "answer revealed"
            let attemptHistoryAccessibilityLabel = hasContinuationGuesses
                ? "\(game.maxAttempts) scored guesses, \(continuationGuessCount) continuation \(continuationGuessCount == 1 ? "guess" : "guesses"), \(resultOutcome)"
                : "\(game.attempts.count) of \(game.maxAttempts) guesses, \(resultOutcome)"
            VStack(alignment: .leading, spacing: 14) {
                VStack(alignment: .leading, spacing: 10) {
                    let lateSolve = game.wasSuccessful == true && game.scoreLocked == true && game.attempts.count > game.maxAttempts
                    HStack(alignment: .center, spacing: 10) {
                        Text(game.wasSuccessful == true ? "Aha!" : "The reveal.")
                            .font(Theme.display(game.wasSuccessful == true ? 44 : 34)).tracking(-1.5)
                            .foregroundStyle(game.wasSuccessful == true ? Theme.accent : Theme.ink)
                            .fixedSize(horizontal: false, vertical: true)
                            .accessibilityAddTraits(.isHeader)
                        if game.wasSuccessful == true && !typeSize.isAccessibilitySize {
                            Spacer(minLength: 0)
                            EveTile(celebrating: true).frame(width: 46, height: 46)
                        }
                    }
                    Label(game.wasSuccessful == true ? "You found it." : "Here’s the connection.", systemImage: game.wasSuccessful == true ? "checkmark.seal.fill" : "eye")
                        .font(Theme.font(14, weight: .medium)).foregroundStyle(game.wasSuccessful == true ? Theme.reward : Theme.secondary)
                    Text(game.revealedAnswer ?? "Puzzle complete")
                        .font(Theme.display(32)).tracking(-0.8).textSelection(.enabled)
                        .fixedSize(horizontal: false, vertical: true)
                    DailyMarks(game: game, resultLabel: attemptHistoryAccessibilityLabel)
                    if let explanation = game.explanation, !explanation.isEmpty {
                        Text(explanation).font(Theme.font(16)).foregroundStyle(Theme.secondary).fixedSize(horizontal: false, vertical: true)
                    }
                    if lateSolve {
                        Text("Your official score was set after three guesses. This solve still counts toward today’s streak and Journey progress.")
                            .font(Theme.font(13, weight: .medium)).foregroundStyle(Theme.reward)
                            .fixedSize(horizontal: false, vertical: true)
                            .accessibilityIdentifier("lateSolveMessage")
                    }
                }
                .gameCard()
                if let summary = game.dailyShareSummary {
                    dailyShareAction(summary)
                } else {
                    ShareLink(item: game.shareText) { Label("Challenge a friend", systemImage: "square.and.arrow.up") }
                        .buttonStyle(CommitStyle())
                        .accessibilityIdentifier("dailyResultShare")
                }
                Text("Same puzzle. Your answer stays a secret.").font(Theme.font(12)).foregroundStyle(Theme.secondary)
                DailyReturnCard()
                DailyStreakCard(presentation: model.streakPresentation(for: game), context: .result)
                JourneyRewards(game: game)
                NavigationLink(value: RebuzzleRoute.archive) {
                    HStack {
                        Label(model.purchases.hasPlus ? "Practice a past puzzle" : "Try a free practice puzzle",
                              systemImage: "puzzlepiece")
                        Spacer(minLength: 6)
                        Image(systemName: "chevron.right").font(.caption)
                    }
                    .font(Theme.font(15, weight: .semibold)).frame(minHeight: 44)
                }
                .accessibilityHint("Unscored practice keeps today’s result intact.")
                .accessibilityIdentifier("resultPractice")
                if let daily = model.daily,
                   game.puzzleId == daily.puzzle.id,
                   game.puzzleDate == daily.puzzleDate {
                    DailySolvePulseCard(
                        puzzleID: daily.puzzle.id,
                        solvedAttemptNumber: game.attempts.first(where: \.correct)?.attemptNumber,
                        isSolved: game.wasSuccessful == true,
                        api: model.api,
                        onViewed: { model.recordGrowthEvent(.dailySolvePulseViewed) }
                    )
                }
                let metrics = typeSize.isAccessibilitySize ? AnyLayout(VStackLayout(alignment: .leading, spacing: 20)) : AnyLayout(HStackLayout(spacing: 32))
                metrics {
                    resultMetric(
                        hasContinuationGuesses ? "\(game.attempts.count)" : "\(game.attempts.count)/\(game.maxAttempts)",
                        hasContinuationGuesses ? "Total guesses" : "Guesses"
                    )
                    resultMetric("\(model.hintsShown)", "Hints")
                    resultMetric("\(model.journal.entries.count)", "Days played here")
                }
                if let daily = model.daily {
                    let deadline = DailyReturnTiming.deadline(daily.nextPuzzleTime) ?? .distantPast
                    // Eligibility only changes at the server reset. The countdown owns the second ticks.
                    TimelineView(.explicit([Date.now, deadline].sorted())) { _ in
                        if DailyQualityFeedbackEligibility.canRate(
                            resultPuzzleDate: game.puzzleDate,
                            dailyPuzzleDate: daily.puzzleDate,
                            nextPuzzleTime: daily.nextPuzzleTime,
                            now: Date()
                        ) {
                            DailyQualityPulse { rating in
                                model.recordGrowthEvent(
                                    .dailyQualityFeedback(rating, puzzleDate: game.puzzleDate)
                                )
                            }
                        }
                    }
                }
                if let puzzle = model.daily?.puzzle {
                    DisclosureGroup("See the puzzle") {
                        PuzzleBoard(puzzle: puzzle).padding(.top, 12)
                    }.font(Theme.font(14)).tint(Theme.ink)
                }
                if model.journal.entries.contains(where: { $0.id == game.puzzleId }) {
                    NavigationLink(value: RebuzzleRoute.journal) {
                        Label(model.purchases.hasPlus ? "Add a thought to your journal" : "Keep this connection", systemImage: "book.closed")
                    }.font(Theme.font(14)).frame(minHeight: 44).accessibilityIdentifier("keepConnection")
                }
            }
            .task(id: game.dailyShareSummary) {
                guard let summary = game.dailyShareSummary else {
                    renderedShareSummary = nil
                    renderedSharePNG = nil
                    return
                }
                let image = await MainActor.run {
                    DailyResultShareCardRenderer.renderPNG(summary: summary)
                }
                guard !Task.isCancelled, model.game?.dailyShareSummary == summary else { return }
                renderedSharePNG = image
                renderedShareSummary = image == nil ? nil : summary
            }
        }
    }
    @ViewBuilder
    private func dailyShareAction(_ summary: DailyShareSummary) -> some View {
        Button {
            model.recordGrowthEvent(.dailyShareStarted)
            shareRequest = DailyResultShareRequest(
                summary: summary,
                pngData: DailyResultShareCardRenderer.matchingPNG(
                    renderedSharePNG,
                    renderedFor: renderedShareSummary,
                    current: summary
                )
            )
        } label: {
            Label("Challenge a friend", systemImage: "square.and.arrow.up")
        }
        .buttonStyle(CommitStyle())
        .accessibilityLabel("Challenge a friend")
        .accessibilityHint("Share today's puzzle result without revealing your answer.")
        .accessibilityIdentifier("dailyResultShare")
        .popover(item: $shareRequest, attachmentAnchor: .rect(.bounds), arrowEdge: .bottom) { request in
            DailyResultActivitySheet(pngData: request.pngData, shareText: request.summary.shareText) { completed in
                guard let event = GrowthEvent.dailyShareCompletionEvent(completed: completed) else { return }
                model.recordGrowthEvent(event)
            }
        }
    }
    private func resultMetric(_ value: String, _ label: String) -> some View {
        VStack(alignment: .leading, spacing: 4) { Text(value).font(Theme.font(22, weight: .medium)).monospacedDigit(); Text(label).font(Theme.font(11)).foregroundStyle(Theme.secondary) }
    }
    static func date(_ raw: String) -> Date? {
        DailyReturnTiming.deadline(raw)
    }
}

private struct DailyQualityPulse: View {
    @State private var selectedRating: DailyQualityRating?
    let onSelect: (DailyQualityRating) -> Void

    private let columns = [GridItem(.flexible(), spacing: 8), GridItem(.flexible(), spacing: 8)]

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            VStack(alignment: .leading, spacing: 4) {
                Text("How did today’s puzzle feel?")
                    .font(Theme.font(16, weight: .medium, relativeTo: .headline))
                    .accessibilityAddTraits(.isHeader)
                Text("A quick read helps us shape future dailies.")
                    .font(Theme.font(13, relativeTo: .subheadline))
                    .foregroundStyle(Theme.secondary)
            }

            LazyVGrid(columns: columns, spacing: 8) {
                ForEach(DailyQualityRating.allCases) { rating in
                    let isSelected = selectedRating == rating
                    Button {
                        selectedRating = rating
                        onSelect(rating)
                    } label: {
                        HStack(spacing: 8) {
                            Image(systemName: isSelected ? "checkmark.circle.fill" : rating.symbol)
                                .font(.system(size: 15, weight: .medium))
                            Text(rating.title)
                                .font(Theme.font(13, weight: .medium, relativeTo: .subheadline))
                                .multilineTextAlignment(.leading)
                                .fixedSize(horizontal: false, vertical: true)
                            Spacer(minLength: 0)
                        }
                        .foregroundStyle(isSelected ? Theme.canvas : Theme.ink)
                        .frame(maxWidth: .infinity, minHeight: 48, alignment: .leading)
                        .padding(.horizontal, 10)
                        .background(isSelected ? Theme.ink : Theme.field, in: RoundedRectangle(cornerRadius: 12))
                        .overlay(RoundedRectangle(cornerRadius: 12).strokeBorder(Theme.secondary.opacity(isSelected ? 0.35 : 0.16), lineWidth: 1))
                        .contentShape(RoundedRectangle(cornerRadius: 12))
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel(rating.title)
                    .accessibilityValue(isSelected ? "Selected" : "")
                    .accessibilityHint("Share how the daily puzzle felt.")
                    .accessibilityIdentifier("qualityRating.\(rating.rawValue)")
                }
            }

            if selectedRating != nil {
                Label("Thanks for the read. It helps us shape future dailies.", systemImage: "checkmark.seal.fill")
                    .font(Theme.font(13, weight: .medium, relativeTo: .subheadline))
                    .foregroundStyle(Theme.success)
                    .fixedSize(horizontal: false, vertical: true)
                    .accessibilityIdentifier("qualityFeedbackThanks")
            }
        }
        .padding(16)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Theme.panel, in: RoundedRectangle(cornerRadius: 18))
        .overlay(RoundedRectangle(cornerRadius: 18).strokeBorder(Theme.secondary.opacity(0.18), lineWidth: 1))
    }
}

private extension DailyQualityRating {
    var title: String {
        switch self {
        case .tooEasy: "Too easy"
        case .justRight: "Just right"
        case .toughButFair: "Tough but fair"
        case .unclear: "The clues didn’t click"
        }
    }

    var symbol: String {
        switch self {
        case .tooEasy: "sun.max"
        case .justRight: "sparkle"
        case .toughButFair: "brain.head.profile"
        case .unclear: "questionmark.circle"
        }
    }
}

struct HelpView: View {
    @Environment(\.dismiss) private var dismiss
    let firstSession: Bool

    init(firstSession: Bool = false) {
        self.firstSession = firstSession
    }

    var body: some View {
        NavigationStack {
            Page {
                if firstSession {
                    Text("Make it click.").font(Theme.font(30, weight: .medium))
                    Text("Pictures, words, and patterns can combine to make a familiar word or phrase.")
                        .font(Theme.font(17)).fixedSize(horizontal: false, vertical: true)
                    VStack(spacing: 12) {
                        Eyebrow(text: "EXAMPLE")
                        Text("☀️ + 🌼").font(.system(size: 42)).accessibilityLabel("Sun plus flower")
                        Text("Sun + flower = sunflower").font(Theme.font(16, weight: .medium))
                    }
                    .frame(maxWidth: .infinity).padding(20)
                    .background(Theme.panel, in: RoundedRectangle(cornerRadius: 14))
                    Text("Three scored guesses. Then keep solving until it clicks.")
                        .font(Theme.font(16, weight: .medium)).fixedSize(horizontal: false, vertical: true)
                } else {
                    Text("Small puzzle. Big aha.").font(Theme.font(30, weight: .medium))
                    Text("A few clues. One hidden connection. Read the pictures, words or patterns, then try the word or phrase that clicks.").font(Theme.font(17))
                    VStack(spacing: 12) {
                        Eyebrow(text: "EXAMPLE")
                        Text("☀️ + 🌼").font(.system(size: 42)).accessibilityLabel("Sun plus flower")
                        Text("Sun + flower = sunflower").font(Theme.font(16, weight: .medium))
                        Text("That’s the aha. Today’s connection is yours to find.").font(Theme.font(13)).foregroundStyle(Theme.secondary)
                    }.frame(maxWidth: .infinity).padding(20).background(Theme.panel, in: RoundedRectangle(cornerRadius: 14))
                    VStack(alignment: .leading, spacing: 24) {
                        Label("Three scored guesses. Then keep solving.", systemImage: "circle.grid.3x1")
                        Label("Eve reacts to each guess. Hints offer a nudge.", systemImage: "sparkles")
                        Label("A new puzzle at your local midnight.", systemImage: "sunrise")
                        Label("Earn XP, collect medals, challenge a friend.", systemImage: "star")
                    }.font(Theme.font(16))
                    Text("Daily play is free. Plus adds a personal journal and deeper insights, never an advantage.").font(Theme.font(14)).foregroundStyle(Theme.secondary)
                    Button("Let’s play") { dismiss() }.buttonStyle(CommitStyle())
                }
            }
            .safeAreaInset(edge: .bottom, spacing: 0) {
                if firstSession {
                    Button { dismiss() } label: {
                        Label("Let’s play", systemImage: "arrow.right")
                    }
                    .buttonStyle(CommitStyle())
                    .accessibilityLabel("Let’s play")
                    .accessibilityIdentifier("quickStartStartPlaying")
                    .padding(.horizontal, 24)
                    .padding(.top, 12)
                    .padding(.bottom, 10)
                    .background(Theme.canvas)
                }
            }
            .navigationTitle(firstSession ? "Your first puzzle" : "How to play")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    Button("Close", systemImage: "xmark") { dismiss() }
                        .accessibilityIdentifier(firstSession ? "quickStartClose" : "closeHelp")
                }
            }
        }
    }
}

/// Conversation uses confirmed guesses and server feedback, never the hidden answer.
struct GuessTurnView: View {
    let guess: Guess
    let reply: String?
    let pending: Bool
    let failed: Bool
    let canRetry: Bool
    let latest: Bool
    let onRetry: () -> Void
    private var title: String {
        switch guess.reaction?.tier {
        case "correct": "Connection made"
        case "out": "The final reveal"
        case "close": "You’re close."
        case "warm": "A promising direction."
        case "cold": "Try another angle."
        default: "Keep looking."
        }
    }
    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            VStack(alignment: .trailing, spacing: 6) {
                Text("YOU · GUESS \(guess.attemptNumber)")
                    .font(Theme.font(10, weight: .semibold)).tracking(1).foregroundStyle(Theme.secondary)
                Text(guess.guess).font(Theme.font(17, weight: .medium)).textSelection(.enabled)
                    .padding(.horizontal, 16).padding(.vertical, 12)
                    .background(Theme.field, in: RoundedRectangle(cornerRadius: 16))
            }.frame(maxWidth: .infinity, alignment: .trailing).padding(.leading, 28)
            HStack(alignment: .top, spacing: 10) {
                EveAvatar(celebrating: guess.correct).accessibilityHidden(true)
                VStack(alignment: .leading, spacing: 10) {
                    Text("Eve · AI puzzle author")
                        .font(Theme.font(12, weight: .medium)).foregroundStyle(Theme.secondary)
                        .fixedSize(horizontal: false, vertical: true)
                    VStack(alignment: .leading, spacing: 10) {
                        Text(title).font(Theme.display(20))
                            .accessibilityIdentifier(latest ? "guessFeedback" : "guessFeedback-\(guess.id)")
                        if !guess.correct, let similarity = guess.similarity, (0...100).contains(similarity) {
                            Text("Similarity · \(Int(similarity.rounded()))%")
                                .font(Theme.font(13, weight: .semibold)).monospacedDigit()
                                .foregroundStyle(guess.mark == .warm || guess.mark == .close ? Theme.reward : Theme.secondary)
                                .accessibilityIdentifier("guessSimilarity-\(guess.id)")
                        }
                        if let reaction = guess.reaction {
                            Text(reaction.line).font(Theme.font(15)).foregroundStyle(Theme.secondary)
                        }
                        if let reply, !reply.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
                            Text(reply).font(Theme.font(15)).fixedSize(horizontal: false, vertical: true)
                                .accessibilityIdentifier("eveReply-\(guess.id)")
                        }
                        if pending {
                            HStack(spacing: 8) {
                                ProgressView().controlSize(.mini)
                                Text("Eve is thinking…").font(Theme.font(12)).foregroundStyle(Theme.secondary)
                            }.accessibilityLabel("Eve is thinking")
                        } else if failed {
                            VStack(alignment: .leading, spacing: 4) {
                                Text("Eve couldn't reply just now. Your guess is saved.")
                                    .font(Theme.font(13)).foregroundStyle(Theme.secondary)
                                    .fixedSize(horizontal: false, vertical: true)
                                    .accessibilityIdentifier("eveReplyFailure-\(guess.id)")
                                if canRetry {
                                    Button(action: onRetry) {
                                        Label("Ask Eve again", systemImage: "arrow.clockwise")
                                            .font(Theme.font(13, weight: .semibold))
                                            .frame(minHeight: 44, alignment: .leading)
                                            .contentShape(Rectangle())
                                    }
                                    .buttonStyle(.plain).foregroundStyle(Theme.accent)
                                    .accessibilityLabel("Ask Eve to retry the reply for guess \(guess.attemptNumber)")
                                    .accessibilityIdentifier("retryEveReply-\(guess.id)")
                                }
                            }
                        }
                        if let words = guess.wordResults, words.count > 1,
                           words.contains(where: { $0.correct || ($0.similarity ?? 0) >= 70 }) {
                            LazyVGrid(columns: [GridItem(.adaptive(minimum: 120), alignment: .leading)], alignment: .leading, spacing: 8) {
                                ForEach(Array(words.enumerated()), id: \.offset) { _, word in
                                    let near = !word.correct && (word.similarity ?? 0) >= 70
                                    Label(word.word, systemImage: word.correct ? "checkmark" : near ? "approximate" : "minus")
                                        .font(Theme.font(13, weight: .medium))
                                        .foregroundStyle(word.correct ? Theme.success : Theme.secondary)
                                        .padding(8).background(Theme.field, in: RoundedRectangle(cornerRadius: 6))
                                        .accessibilityLabel("\(word.word), \(word.correct ? "exact match" : near ? "near match" : "not matched")")
                                }
                            }
                            Text("✓ Exact match   ≈ Near match").font(Theme.font(11)).foregroundStyle(Theme.secondary)
                        }
                    }.padding(16).frame(maxWidth: .infinity, alignment: .leading)
                        .background(Theme.panel, in: RoundedRectangle(cornerRadius: 16))
                        .overlay(RoundedRectangle(cornerRadius: 16).strokeBorder(Theme.secondary.opacity(0.12), lineWidth: 1))
                }
            }
        }.accessibilityElement(children: .contain)
    }
}

private struct EveNudgeTurnView: View {
    let number: Int
    let hint: String

    var body: some View {
        HStack(alignment: .top, spacing: 10) {
            EveAvatar().accessibilityHidden(true)
            VStack(alignment: .leading, spacing: 10) {
                Text("Eve · A nudge")
                    .font(Theme.font(12, weight: .medium)).foregroundStyle(Theme.secondary)
                VStack(alignment: .leading, spacing: 8) {
                    Eyebrow(text: "NUDGE \(number)")
                    Text(hint).font(Theme.font(15)).fixedSize(horizontal: false, vertical: true)
                        .accessibilityIdentifier("eveNudge-\(number)")
                }
                .padding(16).frame(maxWidth: .infinity, alignment: .leading)
                .background(Theme.panel, in: RoundedRectangle(cornerRadius: 16))
                .overlay(RoundedRectangle(cornerRadius: 16).strokeBorder(Theme.secondary.opacity(0.12), lineWidth: 1))
            }
        }
        .accessibilityElement(children: .contain)
    }
}

struct EveAvatar: View {
    var celebrating = false
    var body: some View {
        EveTile(celebrating: celebrating).frame(width: 38, height: 38)
            .accessibilityElement(children: .ignore)
            .accessibilityLabel("Eve")
    }
}
