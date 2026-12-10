import SwiftUI
import UIKit
import UniformTypeIdentifiers

/// "Share to Tabbat" from WhatsApp, Messages and other apps.
@objc(ShareViewController)
final class ShareViewController: UIViewController {
    override func viewDidLoad() {
        super.viewDidLoad()
        let host = UIHostingController(rootView: ShareScreen(load: { [weak self] in await self?.sharedText() ?? "" }, close: { [weak self] in
            self?.extensionContext?.completeRequest(returningItems: nil)
        }))
        addChild(host)
        host.view.frame = view.bounds
        host.view.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        view.addSubview(host.view)
        host.didMove(toParent: self)
    }

    private func sharedText() async -> String {
        let items = (extensionContext?.inputItems as? [NSExtensionItem]) ?? []
        for p in items.flatMap({ $0.attachments ?? [] }) {
            for type in [UTType.plainText, UTType.url] where p.hasItemConformingToTypeIdentifier(type.identifier) {
                let v = try? await p.loadItem(forTypeIdentifier: type.identifier)
                if let s = v as? String { return s }
                if let u = v as? URL { return u.isFileURL ? (try? String(contentsOf: u, encoding: .utf8)) ?? "" : u.absoluteString }
                if let d = v as? Data { return String(decoding: d, as: UTF8.self) }
            }
        }
        return items.compactMap { $0.attributedContentText?.string }.first ?? ""
    }
}

struct ShareScreen: View {
    let load: () async -> String
    let close: () -> Void
    @State private var text = ""
    @State private var busy = false
    @State private var checked: Checked?
    @State private var error: String?

    private var trimmed: String { text.trimmingCharacters(in: .whitespacesAndNewlines) }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 12) {
                    DemoNotice()
                    if let checked { VerdictView(c: checked, actions: true) }
                    else {
                        VStack(alignment: .leading, spacing: 14) {
                            TextField("No text was shared", text: $text, axis: .vertical).lineLimit(3...12).accessibilityLabel("Message to check")
                            if trimmed.utf16.count > Settings.maxLength { Text("Too long. The limit is 4,000 characters.").font(.footnote).foregroundStyle(Color.bad) }
                            Button { run() } label: { if busy { ProgressView() } else { Text("Check") } }
                                .buttonStyle(LimeButton()).accessibilityIdentifier("check").disabled(trimmed.isEmpty || busy || trimmed.utf16.count > Settings.maxLength)
                            Text("Nothing is sent until you tap Check. Remove private details first.").font(.footnote).foregroundStyle(Color.ink2)
                        }.tile()
                    }
                    if let error { Text(error).foregroundStyle(Color.bad).tile() }
                }.padding(16)
            }
            .background(Color.bg).navigationTitle("Tabbat").navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .confirmationAction) { Button("Done", action: close) } }
        }
        .tint(.brand).closesKeyboard().task { text = await load() }
    }

    private func run() {
        busy = true; error = nil
        let t = trimmed
        Task { @MainActor in
            do { checked = try await Client.shared.check(t) } catch { self.error = error.localizedDescription }
            busy = false
        }
    }
}
