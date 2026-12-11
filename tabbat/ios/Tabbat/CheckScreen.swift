import SwiftUI

struct CheckScreen: View {
    @Environment(AppState.self) private var app
    @State private var text = ""
    @State private var lang: Lang? = Settings.defaultLang
    @State private var shared = false
    @State private var busy = false
    @State private var checked: Checked?
    @State private var error: String?
    @FocusState private var typing: Bool

    private var trimmed: String { text.trimmingCharacters(in: .whitespacesAndNewlines) }
    private var tooLong: Bool { trimmed.utf16.count > Settings.maxLength }

    var body: some View {
        NavigationStack {
            ScrollViewReader { scroll in
                ScrollView {
                    VStack(alignment: .leading, spacing: 12) {
                        DemoNotice()
                        VStack(alignment: .leading, spacing: 14) {
                            Text("Did INEC really send this?").font(.system(.title, design: .rounded, weight: .bold)).accessibilityAddTraits(.isHeader)
                            TextField("Paste message or code", text: $text, axis: .vertical)
                                .lineLimit(3...10).focused($typing).disabled(busy).padding(14)
                                .background(Color.tile2, in: RoundedRectangle(cornerRadius: 14))
                                .accessibilityLabel("Message to check")
                                .onChange(of: text) { _, _ in if checked?.sent != trimmed { checked = nil; error = nil } }
                            HStack {
                                PasteButton(payloadType: String.self) { s in Task { @MainActor in text = s.first ?? text } }.buttonBorderShape(.capsule).tint(.ink2)
                                if !text.isEmpty { Button("Clear") { text = ""; checked = nil; error = nil }.foregroundStyle(Color.ink2) }
                                Spacer()
                                Picker("Answer language", selection: $lang) {
                                    Text("Auto").tag(Lang?.none)
                                    ForEach(Lang.allCases) { Text($0.name).tag(Lang?.some($0)) }
                                }.tint(.ink)
                            }
                            if shared { Text("Pasted text. Nothing is sent until you tap Check.").font(.footnote).foregroundStyle(Color.ink2) }
                            if tooLong { Text("Too long. The limit is 4,000 characters.").font(.footnote).foregroundStyle(Color.bad) }
                            Button { run() } label: { if busy { ProgressView() } else { Text("Check") } }
                                .buttonStyle(LimeButton()).disabled(trimmed.isEmpty || busy || tooLong).accessibilityIdentifier("check")
                            Text("Your message is sent to the Tabbat server. Unmatched messages go to fact-checkers, so remove private details first. With no connection, the phone checks it against its saved signed list and sends nothing.")
                                .font(.footnote).foregroundStyle(Color.ink2)
                        }.tile()
                        if let error { Label(error, systemImage: "wifi.exclamationmark").foregroundStyle(Color.bad).tile() }
                        if let checked { VerdictView(c: checked, actions: true).id("answer") }
                    }.padding(16)
                }
                .scrollDismissesKeyboard(.interactively)
                .onChange(of: checked?.result.headline) { _, v in if v != nil { withAnimation { scroll.scrollTo("answer", anchor: .top) } } }
            }
            .background(Color.bg).navigationTitle("Tabbat").navigationBarTitleDisplayMode(.inline)
            .onChange(of: lang) { _, l in again(l) }
            .onAppear { take() }
            .onChange(of: app.incoming) { _, _ in take() }
        }
    }

    /// Text sent from Home or a launch argument. Only a launch argument runs it.
    private func take() {
        guard let t = app.incoming else { return }
        app.incoming = nil
        text = t; checked = nil; error = nil; shared = !app.autoRun
        if app.autoRun { app.autoRun = false; run() }
    }

    private func run() {
        guard !busy else { return }
        typing = false; busy = true; error = nil; checked = nil; shared = false
        let t = trimmed, l = lang
        Task { @MainActor in
            do { checked = try await Client.shared.check(t, lang: l) } catch { self.error = error.localizedDescription }
            busy = false
            if let c = checked, Settings.speakAnswers { Speaker.say(c.spoken, lang: c.result.lang) }
            else { AccessibilityNotification.Announcement(checked.map { c in c.failure != nil ? "Not confirmed" : c.proof == .codeOnly ? "Compare the words" : c.result.headline } ?? error ?? "").post() }
        }
    }

    /// Shows the last answer in another language without counting it twice.
    private func again(_ l: Lang?) {
        guard !busy, let l, let old = checked, old.sent == trimmed else { return }
        busy = true
        Task { @MainActor in
            do { checked = try await Client.shared.check(old.sent, lang: l, again: .some(old.result.ticket)) } catch { self.error = error.localizedDescription }
            busy = false
        }
    }
}
