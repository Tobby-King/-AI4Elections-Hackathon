import SwiftUI

enum Tab: Int { case home, check, tickets, registry, settings }

/// What the tabs share: the open tab and text waiting to be checked.
@MainActor @Observable final class AppState {
    var tab: Tab
    var incoming: String?
    var autoRun = false
    var theme = Settings.theme
    var intro: Bool

    init() {
        let d = UserDefaults.standard
        // "-server <address>" at launch is saved, so a phone can be pointed at a demo server once.
        if let s = d.volatileDomain(forName: UserDefaults.argumentDomain)["server"] as? String, let c = Settings.clean(s) { Settings.server = c }
        // "-tab 3" and "-check <text>" open a screen directly, for demos and screenshots.
        tab = Tab(rawValue: d.integer(forKey: "tab")) ?? .home
        // "-intro YES" shows the introduction again; "-intro NO" skips it, for tests and screenshots.
        intro = d.object(forKey: "intro") != nil ? d.bool(forKey: "intro") : !Settings.onboarded
        if let t = d.string(forKey: "check") { open(t, run: true) }
    }

    func open(_ text: String, run: Bool) { incoming = text; autoRun = run; tab = .check }

    var scheme: ColorScheme? { theme == "light" ? .light : theme == "dark" ? .dark : nil }
}

@main
struct TabbatApp: App {
    @State private var app = AppState()
    var body: some Scene {
        WindowGroup {
            TabView(selection: $app.tab) {
                HomeScreen().tabItem { Label("Home", systemImage: "house") }.tag(Tab.home)
                CheckScreen().tabItem { Label("Check", systemImage: "checkmark.seal") }.tag(Tab.check)
                TicketsScreen().tabItem { Label("Tickets", systemImage: "tray") }.tag(Tab.tickets)
                RegistryScreen().tabItem { Label("Registry", systemImage: "link") }.tag(Tab.registry)
                SettingsScreen().tabItem { Label("Settings", systemImage: "gearshape") }.tag(Tab.settings)
            }
            .tint(.brand)
            .closesKeyboard()
            .fullScreenCover(isPresented: $app.intro) {
                Onboarding { Settings.onboarded = true; app.intro = false }.preferredColorScheme(app.scheme)
            }
            .environment(app)
            .preferredColorScheme(app.scheme)
        }
    }
}
