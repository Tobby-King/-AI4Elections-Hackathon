import SafariServices
import SwiftUI
import UIKit

struct HomeScreen: View {
    @Environment(AppState.self) private var app
    @State private var reg: Registry?
    @State private var rewritten = false
    @State private var error: String?
    /// When the server cannot be reached: when the signed list saved on this phone was fetched.
    @State private var savedAt: Date?
    @State private var web: WebPage?

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(spacing: 14) {
                    VStack(spacing: 10) {
                        Image("Logo").resizable().frame(width: 88, height: 88).accessibilityLabel("Tabbat")
                        Text("Did INEC really send this?").font(.system(.title, design: .rounded, weight: .bold)).multilineTextAlignment(.center).accessibilityAddTraits(.isHeader)
                        Text("Check before you forward.").foregroundStyle(Color.ink2)
                    }.padding(.top, 8)

                    Button("Check a message") { app.tab = .check }.buttonStyle(LimeButton()).accessibilityIdentifier("home-check")
                    Button {
                        // Reading the clipboard is a tap away, so iOS asks the person first.
                        if let s = UIPasteboard.general.string, !s.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty { app.open(s, run: false) } else { app.tab = .check }
                    } label: {
                        Text("Paste and check").font(.headline).foregroundStyle(Color.ink).frame(maxWidth: .infinity, minHeight: 50)
                            .overlay(Capsule().stroke(Color.ink2, lineWidth: 1))
                    }

                    Button { app.tab = .registry } label: { status }.buttonStyle(.plain)

                    if !Tickets.all.isEmpty {
                        Button { app.tab = .tickets } label: {
                            HStack {
                                Image(systemName: "tray").foregroundStyle(Color.ink2)
                                Text("\(Tickets.all.count) waiting for fact-checkers").fontWeight(.semibold)
                                Spacer()
                                Image(systemName: "chevron.right").foregroundStyle(Color.ink2)
                            }.tile()
                        }.buttonStyle(.plain)
                    }

                    HStack(spacing: 10) {
                        step("square.and.pencil", "Paste")
                        step("magnifyingglass", "Compare")
                        step("lock.shield", "Verify on phone")
                    }

                    HStack(spacing: 10) {
                        Image(systemName: "info.circle.fill").foregroundStyle(Color.warn).accessibilityHidden(true)
                        Text("INEC never asks for your PVC number, BVN or money by message.")
                    }.tile()

                    website
                    DemoNotice().frame(maxWidth: .infinity, alignment: .leading)
                }.padding(16)
            }
            .background(Color.bg).toolbar(.hidden, for: .navigationBar)
            .task(id: app.tab) { if app.tab == .home { await load() } }
            .sheet(item: $web) { p in Browser(url: p.url).ignoresSafeArea() }
        }
    }

    @ViewBuilder private var status: some View {
        HStack(spacing: 10) {
            if let error, let savedAt {
                VStack(alignment: .leading, spacing: 4) {
                    line("Offline · signed list saved \(SavedList.show(savedAt))", "wifi.slash", SavedList.isStale(savedAt) ? .warn : .ink)
                    Text(SavedList.isStale(savedAt) ? "Over 7 days old. Checks still work, but may miss newer notices." : "Checks still work with this copy.")
                        .font(.footnote).foregroundStyle(Color.ink2)
                }
                Spacer()
                Button("Retry") { self.error = nil; Task { await load() } }.foregroundStyle(Color.ink2).accessibilityHint(error)
            } else if let error {
                line("Can't reach the server", "exclamationmark.triangle.fill", .bad)
                Spacer()
                Button("Retry") { self.error = nil; Task { await load() } }.foregroundStyle(Color.ink2).accessibilityHint(error)
            } else if let reg {
                if reg.wrongKey { line("Signed list is from another registry", "xmark.shield.fill", .bad) }
                else if rewritten { line("Signed list was rewritten", "exclamationmark.triangle.fill", .bad) }
                else if reg.ok { line("Signed list checked · \(reg.notices.filter { reg.status($0) == "current" }.count) notices", "checkmark.seal.fill", .brand) }
                else { line("Signed list is broken", "exclamationmark.triangle.fill", .bad) }
                Spacer()
                Image(systemName: "chevron.right").foregroundStyle(Color.ink2)
            } else { ProgressView(); Spacer() }
        }.tile().accessibilityElement(children: .combine).accessibilityHint("Opens the signed list")
    }

    private func line(_ s: String, _ icon: String, _ c: Color) -> some View {
        Label(s, systemImage: icon).font(.headline).foregroundStyle(c)
    }

    private func step(_ icon: String, _ label: String) -> some View {
        VStack(spacing: 8) {
            Image(systemName: icon).font(.title2).foregroundStyle(Color.brand).accessibilityHidden(true)
            Text(label).font(.subheadline.weight(.medium)).multilineTextAlignment(.center)
        }.frame(maxWidth: .infinity, minHeight: 84).padding(.horizontal, 6).background(Color.tile, in: RoundedRectangle(cornerRadius: 18))
    }

    /// Every page of the website, grouped as in its sidebar. Home, Check and Registry are built into the app.
    private var website: some View {
        VStack(alignment: .leading, spacing: 10) {
            Text("On the website").font(.headline).accessibilityAddTraits(.isHeader)
            ForEach(WebPage.sections, id: \.0) { section, pages in
                VStack(alignment: .leading, spacing: 0) {
                    Text(section).font(.footnote.weight(.semibold)).foregroundStyle(Color.ink2).padding(.bottom, 6)
                    ForEach(pages) { p in
                        Button {
                            if let t = p.native { app.tab = t } else { web = p }
                        } label: {
                            HStack(spacing: 12) {
                                Image(systemName: p.icon).foregroundStyle(Color.brand).frame(width: 24).accessibilityHidden(true)
                                VStack(alignment: .leading, spacing: 2) {
                                    Text(p.title).foregroundStyle(Color.ink)
                                    Text(p.native == nil ? p.path : "In this app").font(.caption).foregroundStyle(Color.ink2)
                                }
                                Spacer()
                                Image(systemName: p.native == nil ? "arrow.up.right.square" : "chevron.right").foregroundStyle(Color.ink2).accessibilityHidden(true)
                            }.padding(.vertical, 9).contentShape(Rectangle())
                        }.buttonStyle(.plain).accessibilityIdentifier("web-\(p.path)")
                    }
                }
            }
            Text("Pages for teams need a staff sign-in. They are closed on the public demo.").font(.footnote).foregroundStyle(Color.ink2)
        }.tile()
    }

    @MainActor private func load() async {
        do {
            let r = try Registry(json: try await Client.shared.registryJSON(), rules: PhoneRules())
            rewritten = !Pin.matches(r, server: Settings.server) // the Registry screen saves the pin
            SavedList.keep(r, server: Settings.server) // only if it passed every check, for checking with no connection
            reg = r; error = nil; savedAt = nil
        } catch {
            reg = nil; self.error = error.localizedDescription
            savedAt = (try? PhoneRules()).flatMap { SavedList.load(server: Settings.server, rules: $0) }?.savedAt
        }
    }
}

struct WebPage: Identifiable {
    let title, path, icon: String
    var native: Tab? = nil
    var id: String { path }
    var url: URL { URL(string: Settings.server + path)! }

    static let sections: [(String, [WebPage])] = [
        ("For voters", [
            WebPage(title: "Home", path: "/", icon: "house", native: .home),
            WebPage(title: "Check a Message", path: "/check", icon: "checkmark.seal", native: .check),
            WebPage(title: "Basic Phone", path: "/phone", icon: "phone"),
            WebPage(title: "Social Feed", path: "/social", icon: "at"),
        ]),
        ("For teams", [
            WebPage(title: "Monitoring", path: "/monitor", icon: "dot.radiowaves.left.and.right"),
            WebPage(title: "Fact-Checkers", path: "/review", icon: "tray.full"),
            WebPage(title: "Issuer Console", path: "/issuer", icon: "signature"),
        ]),
        ("Public record", [
            WebPage(title: "Ask Tabbat", path: "/ai", icon: "sparkles"),
            WebPage(title: "Dashboard", path: "/dashboard", icon: "chart.bar"),
            WebPage(title: "Registry", path: "/registry", icon: "link", native: .registry),
            WebPage(title: "Transparency", path: "/transparency", icon: "doc.text"),
        ]),
    ]
}

/// Safari inside the app, with its own address bar so the page's origin is always visible.
struct Browser: UIViewControllerRepresentable {
    let url: URL
    func makeUIViewController(context: Context) -> SFSafariViewController {
        let c = SFSafariViewController(url: url)
        c.preferredControlTintColor = UIColor(Color.brand)
        return c
    }
    func updateUIViewController(_ c: SFSafariViewController, context: Context) {}
}
