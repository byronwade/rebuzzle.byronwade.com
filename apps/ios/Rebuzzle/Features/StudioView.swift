import SwiftUI
import RebuzzleCore

struct StudioBoardPiece: Identifiable, Equatable {
    let id = UUID()
    let visualLayer: VisualLayer
    var kind: String { visualLayer.kind }
    var text: String {
        if kind == "pictogram", let concept = visualLayer.concept { return concept }
        return visualLayer.text
    }

    init(layer: VisualLayer) {
        // Keep the authored visual intact, including 0% coordinates and pictogram fallbacks.
        visualLayer = layer
    }

    init(kind: String, text: String, pictogramID: String? = nil, svg: String? = nil) {
        switch kind {
        case "pictogram":
            let letters = String(text.filter { $0.isLetter || $0.isNumber }.prefix(2)).uppercased()
            visualLayer = VisualLayer(kind: kind, concept: text, assetId: pictogramID,
                                      emojiFallback: letters.isEmpty ? "◆" : letters, svg: svg)
        case "operator":
            visualLayer = VisualLayer(kind: kind, symbol: text)
        default:
            visualLayer = VisualLayer(kind: "text", content: text, emphasis: "normal")
        }
    }
}

extension PuzzleVisual {
    /// Studio saves the very same layers that were previewed. An invalid layer must fail the save.
    func studioFields() throws -> [String: Any] {
        let encoded = try JSONEncoder().encode(layers ?? [])
        var fields: [String: Any] = [
            "layout": layout ?? "row",
            "layers": try JSONSerialization.jsonObject(with: encoded),
        ]
        if layout == "free", let freeCanvasHeight { fields["freeCanvasHeight"] = freeCanvasHeight }
        if let caption { fields["caption"] = caption }
        return fields
    }
}

/// A board can be opened again while its previous save is still in flight.
struct StudioDraftState {
    let selection = UUID()
    var draftID: String?
    var error: String?
    var statusBanner: String?
    var grade: StudioGrade?
    var review: StudioEveReview?

    mutating func finish(_ response: Result<StudioSaveResponse, Error>, for selection: UUID, submitted: Bool) {
        guard selection == self.selection else { return }
        switch response {
        case .failure(let failure):
            error = failure.localizedDescription
        case .success(let result):
            grade = result.grade
            review = result.review
            if let saved = result.submission { draftID = saved.id }
            if let message = result.error {
                error = message
            } else if submitted {
                statusBanner = result.grade?.ok == false
                    ? "Saved, but Eve found items to revise."
                    : "Submitted! Eve approved your board."
            } else {
                statusBanner = "Draft saved to your account."
            }
        }
    }
}

struct StudioView: View {
    @Environment(AppModel.self) private var model
    @State private var step = 1
    @State private var catalog: StudioCatalogResponse?
    @State private var submissions: [StudioSubmission] = []
    @State private var loading = false
    @State private var saving = false

    // Draft fields
    @State private var draft = StudioDraftState()
    @State private var layout = "row"
    @State private var freeCanvasHeight: Int?
    @State private var caption: String?
    @State private var pieces: [StudioBoardPiece] = [
        StudioBoardPiece(kind: "text", text: "SUN"),
        StudioBoardPiece(kind: "operator", text: "+"),
        StudioBoardPiece(kind: "text", text: "FLOWER"),
    ]
    @State private var newWord = ""
    @State private var wordFocused = false
    @State private var showingPictogramPicker = false
    @State private var pictogramSearch = ""

    @State private var title = ""
    @State private var answer = ""
    @State private var explanation = ""
    @State private var hint1 = ""
    @State private var hint2 = ""
    @State private var hint3 = ""
    @State private var techniqueID = ""
    @State private var difficulty = 5
    @State private var fieldFocus: AnswerField?
    @FocusState private var explanationFocused: Bool

    private enum AnswerField: Hashable { case title, answer, hint1, hint2, hint3 }

    private var previewVisual: PuzzleVisual {
        PuzzleVisual(
            mode: "composed",
            layout: layout,
            freeCanvasHeight: layout == "free" ? freeCanvasHeight : nil,
            caption: caption,
            unicodeFallback: pieces.map(\.text).joined(separator: " "),
            layers: pieces.map(\.visualLayer)
        )
    }

    var body: some View {
        Page(holdsField: true, inView: fieldFocus, focusedNote: explanationFocused ? "studioExplanation" : nil) {
            VStack(alignment: .leading, spacing: 8) {
                Eyebrow(text: "REBUZZLE STUDIO")
                Text("Craft a puzzle.")
                    .font(Theme.display(32)).tracking(-0.8)
                Text("Compose visual clues, explain the aha moment, and send your board to Eve for review.")
                    .font(Theme.font(15)).foregroundStyle(Theme.secondary)
            }

            if model.player?.guest != false {
                guestGate
            } else {
                stepTabs

                if loading && catalog == nil {
                    ProgressView("Loading Studio catalog…")
                        .frame(maxWidth: .infinity, minHeight: 140)
                } else {
                    switch step {
                    case 1: boardStep
                    case 2: answerStep
                    default: publishStep
                    }
                }

                if let error = draft.error { Notice(message: error) }
                if let statusBanner = draft.statusBanner {
                    Label(statusBanner, systemImage: "checkmark.seal.fill")
                        .font(Theme.font(14, weight: .medium))
                        .foregroundStyle(Theme.success)
                }
            }
        }
        .doneKey(showing: explanationFocused, identifier: "dismissStudioExplanation") {
            explanationFocused = false
        }
        .navigationTitle("Studio")
        .navigationBarTitleDisplayMode(.inline)
        .sheet(isPresented: $showingPictogramPicker) { pictogramPickerSheet }
        .task {
            if model.player?.guest == false {
                await loadStudio()
            }
        }
    }

    private var guestGate: some View {
        VStack(alignment: .leading, spacing: 14) {
            Image(systemName: "paintbrush.pointed")
                .font(.system(size: 28))
                .foregroundStyle(Theme.accent)
            Text("Create a free account to open Studio")
                .font(Theme.display(22))
            Text("Player boards carry creator attribution on your public Rebuzzle profile. Save your account or sign in to start building.")
                .font(Theme.font(14))
                .foregroundStyle(Theme.secondary)
            HStack(spacing: 10) {
                if model.player?.guest == true {
                    NavigationLink("Save my account", value: RebuzzleRoute.guestUpgrade)
                        .buttonStyle(CommitStyle(primary: true))
                        .accessibilityIdentifier("studioUpgradeGuest")
                } else {
                    NavigationLink("Create account", value: RebuzzleRoute.createAccount)
                        .buttonStyle(CommitStyle(primary: true))
                }
                NavigationLink("Sign in", value: RebuzzleRoute.signIn)
                    .buttonStyle(CommitStyle())
            }
        }
        .gameCard()
        .accessibilityIdentifier("studioGuestGate")
    }

    private var stepTabs: some View {
        let items = [(1, "1 · Board"), (2, "2 · Answer"), (3, "3 · Publish")]
        return HStack(spacing: 6) {
            ForEach(items, id: \.0) { number, label in
                let active = step == number
                Button {
                    fieldFocus = nil
                    explanationFocused = false
                    wordFocused = false
                    step = number
                } label: {
                    Text(label)
                        .font(Theme.font(13, weight: .semibold))
                        .foregroundStyle(active ? .white : Theme.ink)
                        .frame(maxWidth: .infinity, minHeight: 44)
                        .background(active ? Theme.cobalt : Theme.panel, in: RoundedRectangle(cornerRadius: 11))
                        .overlay(RoundedRectangle(cornerRadius: 11).strokeBorder(Theme.line, lineWidth: 1))
                }
                .buttonStyle(.plain)
                .accessibilityIdentifier("studioStep.\(number)")
            }
        }
    }

    @ViewBuilder private var boardStep: some View {
        VStack(alignment: .leading, spacing: 14) {
            SectionHeading(title: "Live board preview")
            PuzzleBoard(clue: pieces.map(\.text).joined(separator: " "), visual: previewVisual)
                .padding(14)
                .background(Theme.panel, in: RoundedRectangle(cornerRadius: 18))
                .overlay(RoundedRectangle(cornerRadius: 18).strokeBorder(Theme.outline, lineWidth: 1.5))

            Picker("Layout", selection: $layout) {
                Text("Row").tag("row")
                Text("Stack").tag("stack")
                Text("Grid").tag("grid")
                if layout == "overlay" { Text("Overlay").tag("overlay") }
                if layout == "free" { Text("Free").tag("free") }
            }
            .pickerStyle(.segmented)

            VStack(alignment: .leading, spacing: 10) {
                Text("Add clue pieces").font(Theme.font(15, weight: .semibold))
                HStack(spacing: 8) {
                    GameField(
                        text: $newWord,
                        focused: $wordFocused,
                        label: "Word or letters",
                        prompt: "Add word or letters…",
                        returnKey: .done,
                        identifier: "studioNewWord",
                        onReturn: addWordPiece
                    )
                    Button("Add", action: addWordPiece)
                        .buttonStyle(CommitStyle(wide: false))
                }

                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 8) {
                        ForEach(["+", "−", "→", "=", "&", "/"], id: \.self) { mark in
                            Button(mark) {
                                pieces.append(StudioBoardPiece(kind: "operator", text: mark))
                            }
                            .buttonStyle(KeyStyle())
                        }
                        if let catalog, !catalog.pictograms.isEmpty {
                            Button {
                                showingPictogramPicker = true
                            } label: {
                                Label("Add pictogram", systemImage: "photo.on.rectangle.angled")
                            }
                            .buttonStyle(KeyStyle(width: nil))
                            .accessibilityIdentifier("studioOpenPictograms")
                        }
                    }
                }
            }

            if !pieces.isEmpty {
                VStack(alignment: .leading, spacing: 8) {
                    Text("Pieces on board (\(pieces.count))")
                        .font(Theme.font(14, weight: .semibold))
                    ForEach(Array(pieces.enumerated()), id: \.element.id) { index, piece in
                        HStack {
                            Text("\(index + 1). \(piece.kind.capitalized): \(piece.text)")
                                .font(Theme.font(14))
                            Spacer()
                            Button {
                                pieces.remove(at: index)
                            } label: {
                                Image(systemName: "trash")
                                    .foregroundStyle(Theme.error)
                                    .frame(width: 40, height: 40)
                            }
                            .buttonStyle(.plain)
                            .accessibilityLabel("Remove \(piece.text)")
                        }
                        .padding(.horizontal, 12).padding(.vertical, 4)
                        .background(Theme.panel, in: RoundedRectangle(cornerRadius: 10))
                    }
                }
            }

            Button {
                step = 2
            } label: {
                Label("Continue to Answer", systemImage: "arrow.right")
            }
            .buttonStyle(CommitStyle(primary: true))
            .disabled(pieces.isEmpty)
        }
    }

    @ViewBuilder private var answerStep: some View {
        VStack(alignment: .leading, spacing: 14) {
            Text("Answer").font(Theme.font(14, weight: .semibold))
            GameField(
                text: $answer,
                focused: $fieldFocus.equals(.answer),
                label: "Puzzle answer",
                prompt: "e.g. Sunflower",
                identifier: "studioAnswer"
            ) { fieldFocus = .hint1 }
            .id(AnswerField.answer)

            VStack(alignment: .leading, spacing: 6) {
                HStack {
                    Text("Why it clicks (min 24 chars)").font(Theme.font(14, weight: .semibold))
                    Spacer()
                    Text("\(explanation.trimmingCharacters(in: .whitespacesAndNewlines).count)/24+")
                        .font(Theme.font(12)).monospacedDigit()
                        .foregroundStyle(Theme.secondary)
                }
                TextField("Explain how each clue leads to the answer…", text: $explanation, axis: .vertical)
                    .lineLimit(3...6)
                    .focused($explanationFocused)
                    .modifier(NoteStyle(focused: explanationFocused) { explanationFocused = true })
                    .accessibilityIdentifier("studioExplanation")
                    .id("studioExplanation")
            }

            if let techniques = catalog?.techniques, !techniques.isEmpty {
                VStack(alignment: .leading, spacing: 6) {
                    Text("Wordplay technique").font(Theme.font(14, weight: .semibold))
                    Picker("Technique", selection: $techniqueID) {
                        ForEach(techniques) { item in
                            Text(item.name).tag(item.id)
                        }
                    }
                    .pickerStyle(.menu)
                    .padding(.horizontal, 12).padding(.vertical, 8)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .background(Theme.panel, in: RoundedRectangle(cornerRadius: 10))
                }
            }

            Stepper("Difficulty: \(difficulty) of 10", value: $difficulty, in: 1...10)
                .font(Theme.font(15, weight: .medium))
                .panel()

            Text("Hint 1").font(Theme.font(14, weight: .semibold))
            GameField(
                text: $hint1,
                focused: $fieldFocus.equals(.hint1),
                label: "First hint",
                prompt: "Gentle nudge without giving it away…",
                identifier: "studioHint1"
            ) { fieldFocus = .hint2 }
            .id(AnswerField.hint1)

            Text("Hint 2").font(Theme.font(14, weight: .semibold))
            GameField(
                text: $hint2,
                focused: $fieldFocus.equals(.hint2),
                label: "Second hint",
                prompt: "Stronger second nudge…",
                identifier: "studioHint2"
            ) { fieldFocus = .hint3 }
            .id(AnswerField.hint2)

            Text("Hint 3").font(Theme.font(14, weight: .semibold))
            GameField(
                text: $hint3,
                focused: $fieldFocus.equals(.hint3),
                label: "Third hint",
                prompt: "Direct final nudge before solving…",
                identifier: "studioHint3"
            ) { fieldFocus = .title }
            .id(AnswerField.hint3)

            Text("Board title (optional)").font(Theme.font(14, weight: .semibold))
            GameField(
                text: $title,
                focused: $fieldFocus.equals(.title),
                label: "Board title",
                prompt: "Spoiler-free title…",
                returnKey: .done,
                identifier: "studioTitle"
            ) { fieldFocus = nil }
            .id(AnswerField.title)

            Button {
                step = 3
            } label: {
                Label("Continue to Publish", systemImage: "arrow.right")
            }
            .buttonStyle(CommitStyle(primary: true))
        }
    }

    @ViewBuilder private var publishStep: some View {
        VStack(alignment: .leading, spacing: 16) {
            VStack(alignment: .leading, spacing: 10) {
                Eyebrow(text: "READY FOR REVIEW")
                Text(title.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty ? "Untitled Rebus" : title)
                    .font(Theme.display(24))
                PuzzleBoard(clue: pieces.map(\.text).joined(separator: " "), visual: previewVisual)
                    .padding(12)
                    .background(Theme.canvas, in: RoundedRectangle(cornerRadius: 14))
                Text("Answer: \(answer.isEmpty ? "—" : answer)")
                    .font(Theme.font(14, weight: .semibold))
            }
            .gameCard()

            HStack(spacing: 10) {
                Button {
                    Task { await save(submitForReview: false) }
                } label: {
                    Text(saving ? "Saving…" : "Save draft")
                }
                .buttonStyle(CommitStyle())
                .disabled(saving)
                .accessibilityIdentifier("studioSaveDraft")

                Button {
                    Task { await save(submitForReview: true) }
                } label: {
                    Text(saving ? "Reviewing…" : "Submit to Eve")
                }
                .buttonStyle(CommitStyle(primary: true))
                .disabled(saving)
                .accessibilityIdentifier("studioSubmitReview")
            }

            if let grade = draft.grade {
                VStack(alignment: .leading, spacing: 8) {
                    Eyebrow(text: "EVE STUDIO CHECK")
                    Text(grade.ok ? "Board passed Studio checks" : "Needs another pass")
                        .font(Theme.font(16, weight: .semibold))
                        .foregroundStyle(grade.ok ? Theme.success : Theme.reward)
                    if let score = grade.score {
                        Text("Clarity score: \(score)/100")
                            .font(Theme.font(13)).monospacedDigit()
                            .foregroundStyle(Theme.secondary)
                    }
                    if let summary = draft.review?.summary {
                        Text(summary).font(Theme.font(14))
                    }
                    ForEach(grade.issues ?? [], id: \.self) { issue in
                        Label(issue, systemImage: "exclamationmark.circle")
                            .font(Theme.font(13))
                            .foregroundStyle(Theme.secondary)
                    }
                }
                .panel()
            }

            if !submissions.isEmpty {
                VStack(alignment: .leading, spacing: 10) {
                    SectionHeading(title: "Your Studio boards")
                    ForEach(submissions) { sub in
                        Button {
                            loadSubmissionIntoEditor(sub)
                        } label: {
                            HStack {
                                VStack(alignment: .leading, spacing: 4) {
                                    Text(sub.title?.isEmpty == false ? sub.title! : sub.answer)
                                        .font(Theme.font(15, weight: .semibold))
                                    Text("Status: \(sub.status.replacingOccurrences(of: "_", with: " "))")
                                        .font(Theme.font(12)).foregroundStyle(Theme.secondary)
                                }
                                Spacer()
                                Text("Edit")
                                    .font(Theme.font(13, weight: .semibold))
                                    .foregroundStyle(Theme.accent)
                            }
                            .panel()
                        }
                        .buttonStyle(.plain)
                    }
                }
            }
        }
    }

    private var pictogramPickerSheet: some View {
        NavigationStack {
            let all = catalog?.pictograms ?? []
            let filtered = pictogramSearch.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
                ? all
                : all.filter { $0.concept.localizedCaseInsensitiveContains(pictogramSearch) }
            List(filtered) { item in
                Button {
                    pieces.append(StudioBoardPiece(
                        kind: "pictogram",
                        text: item.concept,
                        pictogramID: item.id,
                        svg: item.svg
                    ))
                    showingPictogramPicker = false
                } label: {
                    HStack(spacing: 12) {
                        PictogramVectorView(source: item.svg, fallback: "🖼️")
                            .frame(width: 40, height: 40)
                        Text(item.concept.capitalized)
                            .font(Theme.font(15, weight: .medium))
                            .foregroundStyle(Theme.ink)
                    }
                }
            }
            .searchable(text: $pictogramSearch, prompt: "Search pictograms…")
            .navigationTitle("Ink pictograms")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    Button("Close") { showingPictogramPicker = false }
                }
            }
        }
    }

    private func addWordPiece() {
        let trimmed = newWord.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty else { return }
        pieces.append(StudioBoardPiece(kind: "text", text: trimmed))
        newWord = ""
        wordFocused = false
    }

    private func loadSubmissionIntoEditor(_ sub: StudioSubmission) {
        draft = StudioDraftState(draftID: sub.id)
        title = sub.title ?? ""
        answer = sub.answer
        explanation = sub.explanation
        hint1 = sub.hints.first ?? ""
        hint2 = sub.hints.dropFirst().first ?? ""
        hint3 = sub.hints.dropFirst(2).first ?? ""
        techniqueID = sub.techniqueId
        difficulty = sub.difficulty
        layout = sub.visual?.layout ?? "row"
        freeCanvasHeight = sub.visual?.freeCanvasHeight
        caption = sub.visual?.caption
        pieces = (sub.visual?.layers ?? []).map { StudioBoardPiece(layer: $0) }
        step = 1
    }

    @MainActor private func loadStudio() async {
        loading = true
        draft.error = nil
        defer { loading = false }
        do {
            async let cat = model.api.fetchStudioCatalog()
            async let subs = model.api.fetchStudioSubmissions()
            let (loadedCat, loadedSubs) = try await (cat, subs)
            catalog = loadedCat
            submissions = loadedSubs.submissions
            if techniqueID.isEmpty, let first = loadedCat.techniques.first {
                techniqueID = first.id
            }
        } catch {
            draft.error = error.localizedDescription
        }
    }

    @MainActor private func save(submitForReview: Bool) async {
        guard !saving else { return }
        let trimmedAnswer = answer.trimmingCharacters(in: .whitespacesAndNewlines)
        let trimmedExplanation = explanation.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !pieces.isEmpty, !trimmedAnswer.isEmpty else {
            draft.error = "Add at least one clue piece and an answer first."
            return
        }
        if submitForReview && trimmedExplanation.count < 24 {
            draft.error = "Add at least 24 characters explaining how the board clicks before submitting."
            return
        }
        let chosenTechnique = techniqueID.isEmpty ? (catalog?.techniques.first?.id ?? "compound_rebus") : techniqueID
        let hints = [hint1, hint2, hint3]
            .map { $0.trimmingCharacters(in: .whitespacesAndNewlines) }
            .filter { !$0.isEmpty }
        if submitForReview && hints.count < 3 {
            draft.error = "Add three progressive hints in Step 2 before submitting to Eve."
            return
        }

        saving = true
        let selection = draft.selection
        draft.error = nil
        draft.statusBanner = nil
        defer { saving = false }

        var payload: [String: Any] = [
            "answer": trimmedAnswer,
            "explanation": trimmedExplanation,
            "hints": hints,
            "techniqueId": chosenTechnique,
            "difficulty": difficulty,
            "submit": submitForReview,
        ]
        if let draftID = draft.draftID { payload["id"] = draftID }
        if !title.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
            payload["title"] = title.trimmingCharacters(in: .whitespacesAndNewlines)
        }

        do {
            payload.merge(try previewVisual.studioFields()) { _, visual in visual }
            let result = try await model.api.saveStudioSubmission(body: payload)
            // The library still owns the saved row even if another board is now open.
            if let saved = result.submission {
                if let idx = submissions.firstIndex(where: { $0.id == saved.id }) {
                    submissions[idx] = saved
                } else {
                    submissions.insert(saved, at: 0)
                }
            }
            draft.finish(.success(result), for: selection, submitted: submitForReview)
        } catch {
            draft.finish(.failure(error), for: selection, submitted: submitForReview)
        }
    }
}
