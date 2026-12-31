import SwiftUI
import RebuzzleCore

struct CommunityView: View {
    @Environment(AppModel.self) private var model
    @State private var puzzles: [CommunityPuzzleSummary] = []
    @State private var loading = false
    @State private var loaded = false
    @State private var error: String?

    var body: some View {
        Page(spacing: 20) {
            VStack(alignment: .leading, spacing: 10) {
                Eyebrow(text: "COMMUNITY")
                Text("Player puzzles.")
                    .font(Theme.display(34)).tracking(-0.9)
                    .fixedSize(horizontal: false, vertical: true)
                Text("Rebus boards crafted by players and reviewed by Eve. Try one for fun or open Studio to build your own.")
                    .font(Theme.font(15)).foregroundStyle(Theme.secondary)
                    .fixedSize(horizontal: false, vertical: true)

                NavigationLink(value: RebuzzleRoute.studio) {
                    Label("Open Rebuzzle Studio", systemImage: "paintbrush.pointed")
                }
                .buttonStyle(CommitStyle(primary: true))
                .padding(.top, 4)
                .accessibilityIdentifier("openStudio")
            }

            if loading && puzzles.isEmpty {
                ProgressView("Loading player puzzles…")
                    .frame(maxWidth: .infinity, minHeight: 140)
                    .accessibilityIdentifier("communityLoading")
            } else if let error, puzzles.isEmpty {
                VStack(alignment: .leading, spacing: 12) {
                    Notice(message: error)
                    Button("Try again") { Task { await load() } }
                        .buttonStyle(CommitStyle())
                }
                .gameCard()
            } else if puzzles.isEmpty && loaded {
                VStack(alignment: .leading, spacing: 10) {
                    Image(systemName: "sparkles.rectangle.stack")
                        .font(.system(size: 28))
                        .foregroundStyle(Theme.secondary)
                    Text("No community boards yet")
                        .font(Theme.display(22))
                    Text("Open Studio to craft the first featured player board.")
                        .font(Theme.font(14)).foregroundStyle(Theme.secondary)
                }
                .gameCard()
                .accessibilityIdentifier("communityEmpty")
            } else {
                VStack(spacing: 16) {
                    ForEach(puzzles) { item in
                        communityCard(item)
                    }
                }
            }
        }
        .toolbar(.hidden, for: .navigationBar)
        .safeAreaInset(edge: .top, spacing: 0) { GameHeader(title: "Community") }
        .task { if !loaded { await load() } }
        .refreshable { await load() }
    }

    private func communityCard(_ item: CommunityPuzzleSummary) -> some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack(spacing: 8) {
                if item.status == "featured" {
                    Label("Featured", systemImage: "star.fill")
                        .font(Theme.font(11, weight: .bold))
                        .foregroundStyle(Theme.reward)
                        .padding(.horizontal, 8).padding(.vertical, 4)
                        .background(Theme.reward.opacity(0.14), in: Capsule())
                }
                Text(item.title?.isEmpty == false ? item.title! : "Player Rebus")
                    .font(Theme.font(17, weight: .semibold))
                    .lineLimit(1)
                Spacer(minLength: 4)
                NavigationLink(value: RebuzzleRoute.creator(username: item.username)) {
                    Text("@\(item.username)")
                        .font(Theme.font(13, weight: .medium))
                        .foregroundStyle(Theme.accent)
                }
                .buttonStyle(.plain)
            }

            PuzzleBoard(clue: item.rebusPuzzle, visual: item.visual)
                .padding(12)
                .background(Theme.canvas, in: RoundedRectangle(cornerRadius: 14))
                .overlay(RoundedRectangle(cornerRadius: 14).strokeBorder(Theme.line, lineWidth: 1))

            NavigationLink(value: RebuzzleRoute.communityPuzzle(slug: item.slug)) {
                HStack {
                    Text("Solve this board")
                        .font(Theme.font(15, weight: .semibold))
                    Spacer()
                    Image(systemName: "arrow.right")
                        .font(.system(size: 14, weight: .bold))
                }
                .foregroundStyle(Theme.ink)
                .padding(.vertical, 6)
                .frame(minHeight: 44)
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityIdentifier("communityPuzzle.\(item.slug)")
        }
        .gameCard()
    }

    @MainActor private func load() async {
        guard !loading else { return }
        loading = true
        error = nil
        defer { loading = false; loaded = true }
        do {
            let res = try await model.api.fetchCommunity()
            puzzles = res.puzzles
        } catch {
            self.error = error.localizedDescription
        }
    }
}

struct CommunityPuzzleView: View {
    @Environment(AppModel.self) private var model
    let slug: String

    var body: some View {
        let memberID = model.player.flatMap { $0.guest ? nil : $0.id }
        // Changing accounts must discard the draft and all private guesses,
        // including a reply that is still in flight for the previous player.
        CommunityBoard(slug: slug, memberID: memberID)
            .id(memberID)
            .id(slug)
    }
}

private extension CommunityPuzzleDetail {
    var playableHints: [String] {
        hints.filter { !$0.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty }
    }
}

private struct CommunityBoard: View {
    private enum ReadingTarget: Hashable {
        case guess(Int)
        case hint(Int)
    }

    @Environment(AppModel.self) private var model
    let slug: String
    let memberID: String?

    @State private var detail: CommunityPuzzleDetail?
    @State private var loading = false
    @State private var loadError: String?
    @State private var draft = ""
    @State private var answerFocus = AnswerFocus<ReadingTarget>()
    @State private var run: GameSession?
    @State private var revealedHintCount = 0
    @State private var submitting = false
    @State private var guessError: String?
    @State private var started = Date()

    private var canSubmit: Bool {
        memberID != nil && memberID == model.player?.id && model.player?.guest == false
            && run?.gameOver == false && !loading && loadError == nil
    }

    var body: some View {
        // As with the note editor, align the whole item after UIKit settles
        // the keyboard inset. On iOS 18 the first change can arrive too soon.
        Page(focusedNote: answerFocus.keptInView) {
            if detail == nil && loadError == nil {
                ProgressView("Opening board…")
                    .frame(maxWidth: .infinity, minHeight: 160)
            } else if let loadError {
                VStack(alignment: .leading, spacing: 12) {
                    Notice(message: loadError)
                    Button("Try again") { Task { await load() } }
                        .buttonStyle(CommitStyle())
                }
                .gameCard()
            } else if let detail {
                VStack(alignment: .leading, spacing: 6) {
                    Eyebrow(text: detail.status == "featured" ? "FEATURED PLAYER BOARD" : "COMMUNITY BOARD")
                    Text(detail.title?.isEmpty == false ? detail.title! : "Player Rebus")
                        .font(Theme.display(30)).tracking(-0.7)
                    NavigationLink(value: RebuzzleRoute.creator(username: detail.username)) {
                        Text("Created by @\(detail.username)")
                            .font(Theme.font(14, weight: .medium))
                            .foregroundStyle(Theme.accent)
                    }
                    .buttonStyle(.plain)
                }

                PuzzleBoard(clue: detail.rebusPuzzle, visual: detail.visual)
                    .padding(16)
                    .background(Theme.panel, in: RoundedRectangle(cornerRadius: 20))
                    .overlay(RoundedRectangle(cornerRadius: 20).strokeBorder(Theme.outline, lineWidth: 1.5))

                if let run, run.gameOver {
                    let roundWon = run.wasSuccessful == true
                    VStack(alignment: .leading, spacing: 10) {
                        Eyebrow(text: roundWon ? "SOLVED" : "ROUND COMPLETE")
                        if let finalAnswer = run.revealedAnswer, !finalAnswer.isEmpty {
                            Text(finalAnswer)
                                .font(Theme.display(28))
                                .accessibilityIdentifier("communitySolvedAnswer")
                        } else {
                            Text(roundWon ? "Connection made." : "Out of guesses.")
                                .font(Theme.display(24))
                        }
                        if let finalExplanation = run.explanation, !finalExplanation.isEmpty {
                            Text(finalExplanation)
                                .font(Theme.font(15))
                                .foregroundStyle(Theme.secondary)
                        }
                    }
                    .gameCard()
                }

                if let guesses = run?.attempts, !guesses.isEmpty {
                    VStack(alignment: .leading, spacing: 10) {
                        Text("Your guesses").font(Theme.font(16, weight: .semibold))
                        ForEach(guesses) { item in
                            VStack(alignment: .leading, spacing: 4) {
                                HStack {
                                    Text(item.guess).font(Theme.font(15, weight: .semibold))
                                    Spacer()
                                    Text(item.correct ? "Aha" : "Guess \(item.attemptNumber)")
                                        .font(Theme.font(12, weight: .medium))
                                        .foregroundStyle(item.correct ? Theme.success : Theme.secondary)
                                }
                                Text(item.reaction?.line ?? (item.correct ? "You found the connection." : "Try looking at the clues from another angle."))
                                    .font(Theme.font(13))
                                    .foregroundStyle(Theme.secondary)
                            }
                            .panel()
                            .id(ReadingTarget.guess(item.attemptNumber))
                            .onScrollVisibilityChange(threshold: 0.5) { visible in
                                if item.attemptNumber == guesses.last?.attemptNumber {
                                    track(.guess(item.attemptNumber), visible: visible)
                                }
                            }
                        }
                    }
                }

                let validHints = detail.playableHints
                if !validHints.isEmpty {
                    VStack(alignment: .leading, spacing: 10) {
                        Text("Hints").font(Theme.font(16, weight: .semibold))
                        ForEach(Array(validHints.prefix(revealedHintCount).enumerated()), id: \.offset) { idx, hint in
                            HStack(alignment: .top, spacing: 10) {
                                Text("\(idx + 1)")
                                    .font(Theme.font(13, weight: .bold))
                                    .foregroundStyle(Theme.reward)
                                    .frame(width: 24, height: 24)
                                    .background(Theme.reward.opacity(0.14), in: Circle())
                                Text(hint).font(Theme.font(14))
                            }
                            .panel()
                            .id(ReadingTarget.hint(idx + 1))
                            .onScrollVisibilityChange(threshold: 0.5) { visible in
                                if idx + 1 == revealedHintCount {
                                    track(.hint(idx + 1), visible: visible)
                                }
                            }
                        }
                        if revealedHintCount < validHints.count {
                            Button {
                                revealedHintCount += 1
                                answerFocus.newestInView = .hint(revealedHintCount)
                            } label: {
                                Label("Reveal hint \(revealedHintCount + 1)", systemImage: "lightbulb")
                                    .frame(maxWidth: .infinity, minHeight: 48)
                                    .foregroundStyle(Theme.ink)
                                    .background(Theme.field, in: RoundedRectangle(cornerRadius: 12))
                            }
                            .buttonStyle(.plain)
                            .accessibilityIdentifier("revealCommunityHint")
                        }
                    }
                }

                if loading {
                    ProgressView("Checking saved guesses…")
                } else if model.player?.guest != false {
                    VStack(alignment: .leading, spacing: 10) {
                        Text("Sign in to check answers")
                            .font(Theme.font(16, weight: .semibold))
                        Text("Save your journey or sign in with a free Rebuzzle account to solve player-made boards.")
                            .font(Theme.font(14)).foregroundStyle(Theme.secondary)
                        HStack(spacing: 10) {
                            if model.player?.guest == true {
                                NavigationLink("Create account", value: RebuzzleRoute.guestUpgrade)
                                    .buttonStyle(CommitStyle(primary: true))
                            } else {
                                NavigationLink("Create account", value: RebuzzleRoute.createAccount)
                                    .buttonStyle(CommitStyle(primary: true))
                            }
                            NavigationLink("Sign in", value: RebuzzleRoute.signIn)
                                .buttonStyle(CommitStyle())
                        }
                    }
                    .panel()
                }
            }
        }
        .safeAreaInset(edge: .bottom, spacing: 0) {
            if canSubmit {
                AnswerBar(
                    text: $draft,
                    focused: $answerFocus.focused,
                    message: guessError,
                    fieldIdentifier: "communityAnswerField",
                    hideIdentifier: "dismissCommunityKeyboard",
                    submit: { Task { await checkGuess() } }
                ) {
                    AnswerKey(busy: submitting) { Task { await checkGuess() } }
                        .disabled(submitting)
                        .accessibilityIdentifier("checkCommunityAnswer")
                }
            }
        }
        .navigationTitle("Community board")
        .navigationBarTitleDisplayMode(.inline)
        .task { if detail == nil { await load() } }
    }

    private func track(_ target: ReadingTarget, visible: Bool) {
        if visible {
            answerFocus.newestInView = target
        } else if answerFocus.newestInView == target {
            answerFocus.newestInView = nil
        }
    }

    @MainActor private func load() async {
        guard !loading else { return }
        loading = true
        loadError = nil
        defer { loading = false }
        do {
            let board: CommunityPuzzleDetail
            if let detail {
                board = detail
            } else {
                board = try await model.api.fetchCommunityPuzzle(slug: slug).submission
            }
            if let memberID, let id = board.puzzleId {
                guard model.player?.id == memberID, !Task.isCancelled else { return }
                let restored = try await model.api.fetchCommunitySession(puzzleID: id)
                guard model.player?.id == memberID, !Task.isCancelled else { return }
                run = restored
                revealedHintCount = min(board.playableHints.count, max(revealedHintCount, restored.hintsUsed))
                if restored.gameOver { answerFocus.focused = false }
            }
            if detail == nil { started = Date() }
            detail = board
        } catch {
            guard !Task.isCancelled else { return }
            loadError = error.localizedDescription
        }
    }

    @MainActor private func checkGuess() async {
        guard canSubmit, !submitting, var current = run else { return }
        let submittedDraft = draft
        let trimmed = submittedDraft.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty else {
            guessError = "Write your answer first, then check it."
            answerFocus.focused = true
            return
        }
        submitting = true
        guessError = nil
        defer { submitting = false }
        do {
            let elapsed = max(0, Int(Date().timeIntervalSince(started)))
            let result = try await model.api.submitCommunityGuess(
                puzzleID: current.puzzleId,
                guess: trimmed,
                hintsUsed: revealedHintCount,
                timeSpentSeconds: elapsed
            )
            guard memberID == model.player?.id else { return }
            // The field stays editable while the previous guess is being checked.
            if result.success && draft == submittedDraft { draft = "" }
            guard result.attemptNumber == current.attempts.count + 1,
                  current.apply(result, guess: trimmed) != nil else {
                await load()
                return
            }
            run = current
            if current.gameOver { answerFocus.focused = false }
        } catch let apiError as APIError where apiError.status == 409 {
            // Another device may have solved the board or taken the next slot.
            // Only the saved session knows whether this round is over.
            await load()
            if run?.gameOver == false { guessError = apiError.message }
        } catch {
            guessError = error.localizedDescription
        }
    }
}

struct CreatorProfileView: View {
    @Environment(AppModel.self) private var model
    let username: String

    @State private var data: CreatorResponse?
    @State private var loading = true
    @State private var error: String?

    var body: some View {
        Page(spacing: 20) {
            if loading && data == nil {
                ProgressView("Loading creator…")
                    .frame(maxWidth: .infinity, minHeight: 160)
            } else if let error, data == nil {
                VStack(alignment: .leading, spacing: 12) {
                    Notice(message: error)
                    Button("Try again") { Task { await load() } }
                        .buttonStyle(CommitStyle())
                }
                .gameCard()
            } else if let data {
                let rank = RankCatalog.rank(forLevel: data.creator.stats.level)
                HStack(spacing: 14) {
                    RankEmblem(emblem: rank.emblem, size: 64)
                    VStack(alignment: .leading, spacing: 4) {
                        Eyebrow(text: "CREATOR")
                        Text("@\(data.creator.username)")
                            .font(Theme.display(26))
                        Text("\(rank.name) · Level \(grouped(data.creator.stats.level))")
                            .font(Theme.font(14))
                            .foregroundStyle(Theme.secondary)
                    }
                }
                .gameCard()

                HStack(spacing: 12) {
                    statBox(grouped(data.creator.stats.points), "Points")
                    statBox(grouped(data.creator.stats.wins), "Solved")
                    statBox(grouped(data.creator.stats.streak), "Streak")
                    statBox(grouped(data.creator.stats.puzzlesCreated), "Boards")
                }

                SectionHeading(title: "Published boards")
                if data.puzzles.isEmpty {
                    Text("No published boards yet.")
                        .font(Theme.font(14)).foregroundStyle(Theme.secondary)
                } else {
                    VStack(spacing: 12) {
                        ForEach(data.puzzles) { item in
                            NavigationLink(value: RebuzzleRoute.communityPuzzle(slug: item.slug)) {
                                VStack(alignment: .leading, spacing: 10) {
                                    HStack {
                                        Text(item.title?.isEmpty == false ? item.title! : "Player Rebus")
                                            .font(Theme.font(16, weight: .semibold))
                                        Spacer()
                                        Image(systemName: "arrow.right")
                                            .font(.caption.weight(.bold))
                                            .foregroundStyle(Theme.accent)
                                    }
                                    PuzzleBoard(clue: item.rebusPuzzle, visual: item.visual)
                                        .padding(10)
                                        .background(Theme.canvas, in: RoundedRectangle(cornerRadius: 12))
                                }
                                .foregroundStyle(Theme.ink)
                                .panel()
                            }
                            .buttonStyle(.plain)
                        }
                    }
                }
            }
        }
        .navigationTitle("@\(username)")
        .navigationBarTitleDisplayMode(.inline)
        .task { await load() }
    }

    private func statBox(_ value: String, _ label: String) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            Text(value).font(Theme.font(20, weight: .semibold)).monospacedDigit()
            Text(label).font(Theme.font(12)).foregroundStyle(Theme.secondary)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .panel()
    }

    @MainActor private func load() async {
        loading = true
        error = nil
        defer { loading = false }
        do {
            data = try await model.api.fetchCreator(username: username)
        } catch {
            self.error = error.localizedDescription
        }
    }
}
