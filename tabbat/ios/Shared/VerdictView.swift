import SwiftUI

struct VerdictView: View {
    let c: Checked
    /// Show Read aloud and Share.
    var actions = false
    private var r: VerifyResult { c.result }

    private var failure: String? { c.failure }

    private var color: Color {
        if failure != nil || c.proof == .codeOnly { return .warn }
        // An old saved list may be missing a withdrawal, so its "Official" is not shown in the all-clear colour.
        if c.stale && r.outcome == .verified { return .warn }
        switch r.outcome {
        case .verified: return .brand
        case .altered: return .bad
        case .outdated: return .warn
        case .factcheck: return .indigo2
        case .unverified: return .ink
        }
    }
    private var icon: String {
        if failure != nil || c.proof == .codeOnly { return "exclamationmark.shield" }
        switch r.outcome {
        case .verified: return "checkmark.seal.fill"
        case .altered: return "exclamationmark.triangle.fill"
        case .outdated: return "clock.fill"
        case .factcheck: return "magnifyingglass"
        case .unverified: return r.ticket == nil ? "questionmark.circle" : "tray.fill"
        }
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            Image(systemName: icon).font(.title).foregroundStyle(color).accessibilityHidden(true)
            // A code proves that a notice exists, not that the message is that notice.
            Text(failure != nil ? "Not confirmed." : c.proof == .codeOnly ? "Compare the words." : BigWords.word(for: r) + ".")
                .font(.system(.largeTitle, design: .rounded, weight: .bold)).foregroundStyle(color)
                .accessibilityAddTraits(.isHeader).accessibilityIdentifier("verdict")
            if let at = c.savedAt { SavedCopyNote(savedAt: at) }
            if let failure {
                Text("\(failure) Do not treat this message as official.").font(.body)
            } else {
                if r.lang != .en && c.proof != .codeOnly { Text(r.headline).font(.headline) }
                if c.proof != .codeOnly { Text(r.body).font(.body).textSelection(.enabled) }
                if !r.lang.reviewed && c.proof != .codeOnly { Text("Draft translation, not yet reviewed").font(.footnote).foregroundStyle(Color.ink2) }
                proofLine
                if r.outcome == .altered, let d = r.diff { DiffView(diff: d) }
                if let m = r.message { NoticeView(m: m, label: r.outcome == .outdated ? "Old notice" : "Signed notice") }
                if let m = r.current { NoticeView(m: m, label: "Current notice") }
                if let f = r.factCheck { factCheck(f) }
            }
            if let t = r.ticket {
                HStack {
                    Text("Ticket").foregroundStyle(Color.ink2)
                    Text(t).font(.body.monospaced().bold()).textSelection(.enabled).accessibilityIdentifier("ticket")
                }
                Text("Saved on this phone. Look in Tickets for the answer.").font(.footnote).foregroundStyle(Color.ink2)
            }
            if actions { ActionRow(c: c) }
            DisclosureGroup("Why") {
                VStack(alignment: .leading, spacing: 8) {
                    ForEach(Array(r.trace.enumerated()), id: \.offset) { _, s in
                        Text("\(s.layer). \(s.step): \(s.result)").font(.footnote).foregroundStyle(Color.ink2)
                    }
                    Text(r.disclaimer).font(.footnote)
                }.frame(maxWidth: .infinity, alignment: .leading).padding(.top, 8)
            }.tint(.ink)
        }
        .tile()
    }

    @ViewBuilder private var proofLine: some View {
        switch c.proof {
        case .confirmed: proof("Signature and wording checked on this phone", "checkmark.shield.fill")
        case .codeOnly: proof("This code belongs to the signed notice below. It does not prove your message. Compare every word.", "exclamationmark.shield")
        case .noticeConfirmed: proof("The notice below was checked on this phone", "checkmark.shield.fill")
        default: EmptyView()
        }
    }
    private func proof(_ s: String, _ i: String) -> some View {
        Label(s, systemImage: i).font(.subheadline.weight(.semibold)).foregroundStyle(c.proof == .codeOnly ? Color.warn : Color.brand).accessibilityIdentifier("proof")
    }
    private func factCheck(_ f: FactCheck) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            Text("“\(f.claim)”").font(.headline)
            Text("Rated \(f.rating.replacingOccurrences(of: "-", with: " ")) by \(f.source.name), \(Dates.show(f.publishedAt))").font(.subheadline)
            // The outlet's own article: real fact-checkers ask for credit and a link.
            if let u = f.source.url, u.hasPrefix("https://"), let url = URL(string: u) {
                Link("Read it on \(f.source.name) ↗", destination: url).font(.subheadline.weight(.semibold)).accessibilityIdentifier("factCheckLink")
            }
            Text("The wording was matched by computer. Check that the claim is the same.").font(.footnote).foregroundStyle(Color.ink2)
        }.padding(14).frame(maxWidth: .infinity, alignment: .leading).background(Color.tile2, in: RoundedRectangle(cornerRadius: 14))
    }
}

/// Says the answer came from the signed list saved on this phone, and how old that list is.
struct SavedCopyNote: View {
    let savedAt: Date
    var body: some View {
        let stale = SavedList.isStale(savedAt)
        VStack(alignment: .leading, spacing: 6) {
            Label("No connection. Checked against the signed list saved on \(SavedList.show(savedAt)).", systemImage: "wifi.slash")
                .font(.subheadline.weight(.semibold))
            if stale {
                Text("This saved list is \(SavedList.days(savedAt)) days old. Newer notices, corrections or withdrawals may be missing. Check again when you are online before you rely on it.")
                    .font(.subheadline)
            }
        }
        .foregroundStyle(stale ? Color.warn : Color.ink)
        .padding(12).frame(maxWidth: .infinity, alignment: .leading)
        .background(Color.tile2, in: RoundedRectangle(cornerRadius: 12))
        .accessibilityElement(children: .combine).accessibilityIdentifier("savedCopy")
    }
}

struct NoticeView: View {
    let m: PublicMessage
    let label: String
    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            Text(label).font(.caption.weight(.semibold)).foregroundStyle(Color.ink2)
            Text(m.title).font(.headline)
            Text(m.text).textSelection(.enabled)
            Text("\(m.issuer.name) · \(m.checkCode) · signed \(Dates.show(m.signedAt)) · valid \(Dates.show(m.validFrom)) to \(Dates.show(m.validUntil))").font(.footnote).foregroundStyle(Color.ink2)
        }.padding(14).frame(maxWidth: .infinity, alignment: .leading).background(Color.tile2, in: RoundedRectangle(cornerRadius: 14))
    }
}

struct DiffView: View {
    let diff: [DiffOp]
    private var text: Text {
        diff.reduce(Text("")) { acc, d in
            let w = Text(d.text + " ")
            switch d.op {
            case "removed": return acc + w.strikethrough().foregroundColor(.brand)
            case "added": return acc + w.bold().underline().foregroundColor(.bad)
            default: return acc + w
            }
        }
    }
    private var spoken: String {
        diff.map { $0.op == "removed" ? "Signed: \($0.text)." : $0.op == "added" ? "Received: \($0.text)." : $0.text }.joined(separator: " ")
    }
    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            Text("What changed").font(.headline)
            HStack(spacing: 14) {
                Text("Signed").strikethrough().foregroundStyle(Color.brand)
                Text("Received").bold().underline().foregroundStyle(Color.bad)
            }.font(.footnote)
            text.accessibilityLabel(spoken)
        }.padding(14).frame(maxWidth: .infinity, alignment: .leading).background(Color.tile2, in: RoundedRectangle(cornerRadius: 14))
    }
}

struct ActionRow: View {
    let c: Checked
    var body: some View {
        HStack(spacing: 10) {
            Button { Speaker.say(c.spoken, lang: c.result.lang) } label: { Label("Read aloud", systemImage: "speaker.wave.2.fill").frame(maxWidth: .infinity) }
            ShareLink(item: c.shareText) { Label("Share", systemImage: "square.and.arrow.up").frame(maxWidth: .infinity) }
        }.buttonStyle(.bordered).tint(.ink).controlSize(.large)
    }
}
