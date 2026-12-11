import SwiftUI

struct TicketsScreen: View {
    @State private var code = ""
    @State private var saved = Tickets.all
    @State private var answers: [String: String] = [:]

    var body: some View {
        NavigationStack {
            List {
                Section(header: Note("Look up a ticket")) {
                    TextField("TQ-4M9X", text: $code).font(.body.monospaced()).textInputAutocapitalization(.characters).autocorrectionDisabled()
                    Button("Look up") { look(code) }.disabled(code.isEmpty)
                    if let a = answers[key(code)], !code.isEmpty { Text(a) }
                }
                Section {
                    if saved.isEmpty { Text("None yet. When a person must review a message, its ticket appears here.").foregroundStyle(Color.ink2) }
                    ForEach(saved, id: \.self) { t in
                        Button { look(t) } label: {
                            VStack(alignment: .leading, spacing: 4) {
                                Text(t).font(.body.monospaced().bold())
                                Text(answers[t] ?? "Tap for the answer").font(.subheadline).foregroundStyle(Color.ink2)
                            }
                        }.tint(.ink)
                    }.onDelete { saved.remove(atOffsets: $0); Tickets.all = saved }
                } header: { Note("Saved on this phone") } footer: { Note("Only the code is saved, not your message. Swipe to delete.") }
            }
            .scrollContentBackground(.hidden).background(Color.bg).navigationTitle("Tickets")
            .onAppear { saved = Tickets.all }
        }
    }
    private func key(_ s: String) -> String { s.trimmingCharacters(in: .whitespacesAndNewlines).uppercased() }
    private func look(_ t: String) {
        let k = key(t)
        answers[k] = "Looking…"
        Task { @MainActor in
            do { answers[k] = try await Client.shared.ticket(k).sentence } catch { answers[k] = error.localizedDescription }
        }
    }
}

struct RegistryScreen: View {
    @State private var json: String?
    @State private var reg: Registry?
    @State private var tamper = false
    @State private var rewritten = false
    @State private var error: String?
    /// Set when the server could not be reached and the list shown is the copy saved on this phone.
    @State private var savedAt: Date?
    private let from = "20 February 2027", to = "27 February 2027"

    var body: some View {
        NavigationStack {
            List {
                Section {
                    if let error { Label(error, systemImage: "wifi.exclamationmark").foregroundStyle(Color.bad) }
                    else if let reg, reg.wrongKey {
                        Label("Wrong registry", systemImage: "xmark.shield.fill").font(.title3.bold()).foregroundStyle(Color.bad).accessibilityIdentifier("chain")
                        Text("This server's signed list was not started by the registry key built into this app. Do not trust its answers. Check the server address in Settings.")
                    } else if rewritten {
                        Label("The list was rewritten", systemImage: "exclamationmark.triangle.fill").font(.title3.bold()).foregroundStyle(Color.bad)
                        Text("An entry this phone saw before is gone or changed. This also happens when a demo server is reset.")
                        Button("Trust the new list", role: .destructive) { Pin.forget(server: Settings.server); Task { await load() } }
                    } else if let reg {
                        HStack(alignment: .firstTextBaseline) {
                            Image(systemName: reg.ok ? "checkmark.seal.fill" : "exclamationmark.triangle.fill").accessibilityHidden(true)
                            Text(reg.ok ? "Chain intact" : "Chain broken")
                        }.font(.title3.bold()).foregroundStyle(reg.ok ? Color.brand : Color.bad).accessibilityIdentifier("chain").fixedSize(horizontal: false, vertical: true)
                        if let savedAt {
                            Label("No connection. This is the copy saved on \(SavedList.show(savedAt)), checked again on this phone.\(SavedList.isStale(savedAt) ? " It is over 7 days old, so newer notices or withdrawals may be missing." : "")", systemImage: "wifi.slash")
                                .font(.subheadline).foregroundStyle(SavedList.isStale(savedAt) ? Color.warn : Color.ink2).accessibilityIdentifier("savedCopy")
                        }
                        Text(reg.ok ? "This phone checked all \(reg.entries.count) entries and signatures." : "\(tamper ? "Simulated. " : "")Entry #\(reg.problems[safe: 0]?.seq ?? 0): \(reg.problems.prefix(2).map(\.text).joined(separator: ", ")).")
                    } else { ProgressView() }
                } footer: { Note("Keys and issuers are invented for the demo. \(Self.pinNote)") }
                Section {
                    Toggle("Simulate tampering", isOn: $tamper)
                } footer: { Note("Changes “\(from)” to “\(to)” in this phone's copy only.") }
                Section(header: Note("Signed notices")) {
                    ForEach((reg?.notices ?? []).reversed()) { n in
                        DisclosureGroup {
                            Text(n.fields["text"] ?? "").textSelection(.enabled)
                            Text("\(n.fields["checkCode"] ?? "") · entry #\(n.seq) · signed \(Dates.show(n.ts))").font(.footnote).foregroundStyle(Color.ink2)
                        } label: {
                            VStack(alignment: .leading, spacing: 3) {
                                Text(n.fields["title"] ?? "").font(.headline)
                                Text("\(reg?.issuerName(n.actor) ?? n.actor) · \((reg?.status(n) ?? "").replacingOccurrences(of: "-", with: " "))").font(.footnote).foregroundStyle(Color.ink2)
                            }
                        }
                    }
                }
            }
            .scrollContentBackground(.hidden).background(Color.bg).navigationTitle("Registry")
            .refreshable { await load() }.task { await load() }
            .onChange(of: tamper) { _, _ in build() }
        }
    }

    /// Says whether this build carries the operator's public key.
    static var pinNote: String {
        if let k = Pinning.operatorKey { return "This app only accepts the registry whose key starts \(k.prefix(8))." }
        return "This test build has no registry key built in, so it trusts the key the server sends."
    }

    @MainActor private func load() async {
        do { json = try await Client.shared.registryJSON(); error = nil; savedAt = nil; build() }
        catch {
            // With no connection, show the saved copy. It is checked again here, never saved again.
            if let rules = try? PhoneRules(), let copy = SavedList.load(server: Settings.server, rules: rules) {
                json = copy.registry.source; savedAt = copy.savedAt; self.error = nil; build()
            } else { self.error = error.localizedDescription; reg = nil }
        }
    }
    private func build() {
        guard let json else { return }
        do {
            var j = json
            if tamper, let spot = j.range(of: from) { j.replaceSubrange(spot, with: to) }
            let r = try Registry(json: j, rules: PhoneRules())
            reg = r
            if !tamper && savedAt == nil {
                rewritten = !Pin.matches(r, server: Settings.server)
                if r.ok && !rewritten { Pin.save(r, server: Settings.server); SavedList.keep(r, server: Settings.server) }
            }
        } catch { self.error = error.localizedDescription }
    }
}

extension Array { subscript(safe i: Int) -> Element? { indices.contains(i) ? self[i] : nil } }

struct SettingsScreen: View {
    @Environment(AppState.self) private var app
    @State private var lang = Settings.defaultLang
    @State private var speak = Settings.speakAnswers
    @State private var server = Settings.server
    @State private var note: String?
    @State private var tickets = Tickets.all.count
    @State private var ask: String? // "tickets" or "pin"
    @State private var dataNote: String?
    private let version = Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? "?"

    var body: some View {
        @Bindable var app = app
        NavigationStack {
            List {
                Section(header: Note("Appearance")) {
                    Picker("Theme", selection: $app.theme) {
                        Text("System").tag("system"); Text("Light").tag("light"); Text("Dark").tag("dark")
                    }.pickerStyle(.segmented).onChange(of: app.theme) { _, t in Settings.theme = t }
                }
                Section {
                    Picker("Answer language", selection: $lang) {
                        Text("Auto").tag(Lang?.none)
                        ForEach(Lang.allCases) { l in Text(l.reviewed ? l.name : "\(l.name) (draft translation)").tag(Lang?.some(l)) }
                    }.onChange(of: lang) { _, l in Settings.defaultLang = l }
                    Toggle("Read answers aloud", isOn: $speak).onChange(of: speak) { _, v in Settings.speakAnswers = v }.tint(.brand)
                } header: { Note("Answers") } footer: { Note("Uses your phone's own voice.") }
                Section {
                    TextField("https://…", text: $server).textInputAutocapitalization(.never).autocorrectionDisabled().keyboardType(.URL)
                    Button("Save address") {
                        if let s = Settings.clean(server) { Settings.server = s; server = s; note = "Saved." }
                        else { note = "Use https. Plain http works only on your own network." }
                    }
                    Button("Reset to default") { Settings.server = Settings.defaultServer; server = Settings.defaultServer; note = "Reset to the default address." }.foregroundStyle(Color.ink2)
                    if let note { Text(note).font(.footnote) }
                } header: { Note("Server") } footer: { Note("Use only a server you trust. It sees every message you check.") }
                Section(header: Note("Data on this phone")) {
                    Text("Saved tickets: \(tickets)")
                    Button("Clear tickets", role: .destructive) { ask = "tickets" }.disabled(tickets == 0)
                    Button("Forget the trusted list", role: .destructive) { ask = "pin" }
                    if let dataNote { Text(dataNote).font(.footnote) }
                }
                Section {
                    Button("Show the introduction") { app.intro = true }
                }
                Section(header: Note("Photo credits")) {
                    ForEach(OnboardingCredits.full, id: \.1) { text, link in
                        Link(text, destination: URL(string: link)!).font(.footnote)
                    }
                }
                Section(header: Note("What this is")) {
                    Text("A hackathon prototype by 10x Brains. The notices, keys and the date 20 February 2027 are invented. INEC has not endorsed it. Do not use it for real voting decisions.")
                }
                Section(header: Note("How answers work")) {
                    Text("Only a signature can say official. Only a person can say a claim is false. If neither exists, the message goes to people.")
                    Text("Matching misses most known rumours: the final test found 11 of 144. “In review” does not mean true or false.")
                }
                Section {
                    Text("The text you check is sent to the server set above. Text that matches nothing is partly redacted and kept for 30 days by default. Names and addresses may remain. This phone keeps ticket codes, settings, a marker of the last signed list, and a copy of the last signed list that passed its checks, for checking with no connection. That list holds only public signed notices. It does not save messages.")
                } header: { Note("Privacy") } footer: {
                    VStack(alignment: .leading, spacing: 6) { Note("Tabbat \(version)"); DemoNotice() }.padding(.top, 8)
                }
            }
            .scrollContentBackground(.hidden).background(Color.bg).navigationTitle("Settings")
            .onAppear { tickets = Tickets.all.count; server = Settings.server }
            .alert(ask == "tickets" ? "Clear saved tickets?" : "Forget the trusted list?", isPresented: Binding(get: { ask != nil }, set: { if !$0 { ask = nil } })) {
                Button(ask == "tickets" ? "Clear" : "Forget", role: .destructive) {
                    if ask == "tickets" { Tickets.all = []; tickets = 0; dataNote = "Tickets cleared." }
                    else { Pin.forget(server: Settings.server); dataNote = "Trusted list forgotten." }
                }
                Button("Cancel", role: .cancel) {}
            } message: {
                Text(ask == "tickets" ? "The ticket codes on this phone will be deleted. You can still look a ticket up if you have its code." : "The phone will trust the next list it downloads from this server, as on first use. The saved copy for checking with no connection is deleted too.")
            }
        }
    }
}

/// Section titles and notes, dark enough to read on the off-white background.
struct Note: View {
    let text: String
    init(_ t: String) { text = t }
    var body: some View { Text(text).font(.footnote).foregroundStyle(Color.ink2).textCase(nil) }
}
