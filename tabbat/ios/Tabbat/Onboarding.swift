import SwiftUI

/// Three pages shown on first launch. Settings can show them again.
struct Onboarding: View {
    let done: () -> Void
    @State private var page = 0

    struct Page { let image, title, body, credit: String }
    static let pages = [
        Page(image: "Onboard1", title: "Check before you forward",
             body: "Fake election notices spread fast. Paste any message, and Tabbat tells you whether it really came from the body it names.",
             credit: OnboardingCredits.one),
        Page(image: "Onboard2", title: "Only a signature says official",
             body: "Official bodies sign their notices. Your phone checks every signature itself, so nobody can fake an “Official” answer.",
             credit: OnboardingCredits.two),
        Page(image: "Onboard3", title: "Not sure? A person checks",
             body: "If Tabbat can’t prove a message, trained fact-checkers review it. You get a ticket to follow, and Tabbat never guesses.",
             credit: OnboardingCredits.three),
    ]

    var body: some View {
        VStack(spacing: 0) {
            TabView(selection: $page) {
                ForEach(Self.pages.indices, id: \.self) { i in card(Self.pages[i]).tag(i) }
            }
            .tabViewStyle(.page(indexDisplayMode: .never))
            .animation(.easeInOut, value: page)

            VStack(spacing: 18) {
                pills
                Button(page == Self.pages.count - 1 ? "Get started" : "Next") {
                    if page == Self.pages.count - 1 { done() } else { withAnimation { page += 1 } }
                }.buttonStyle(LimeButton()).accessibilityIdentifier("onboard-next")
                DemoNotice()
            }.padding(.horizontal, 20).padding(.bottom, 12)
        }
        .background(Color.bg.ignoresSafeArea())
        .overlay(alignment: .topTrailing) {
            if page < Self.pages.count - 1 {
                Button("Skip", action: done).font(.headline).foregroundStyle(.white).padding(.horizontal, 16).padding(.vertical, 8)
                    .background(.black.opacity(0.35), in: Capsule()).padding(.trailing, 20).padding(.top, 8)
                    .accessibilityIdentifier("onboard-skip")
            }
        }
    }

    /// Progress as three pills: the current one is long and lime.
    private var pills: some View {
        HStack(spacing: 8) {
            ForEach(Self.pages.indices, id: \.self) { i in
                Capsule().fill(i == page ? Color.lime : Color.ink2.opacity(0.3))
                    .frame(width: i == page ? 32 : 10, height: 10)
                    .overlay(Capsule().stroke(i == page ? Color.onLime.opacity(0.15) : .clear))
            }
        }
        .animation(.spring(duration: 0.35), value: page)
        .accessibilityElement().accessibilityLabel("Page \(page + 1) of \(Self.pages.count)")
    }

    private func card(_ p: Page) -> some View {
        VStack(alignment: .leading, spacing: 14) {
            GeometryReader { g in
                Image(p.image).resizable().scaledToFill().frame(width: g.size.width, height: g.size.height).clipped()
                    .overlay(alignment: .bottomLeading) {
                        if !p.credit.isEmpty { Text(p.credit).font(.caption2).foregroundStyle(.white.opacity(0.9)).padding(.horizontal, 8).padding(.vertical, 4)
                            .background(.black.opacity(0.45), in: Capsule()).padding(10) }
                    }
                    .clipShape(RoundedRectangle(cornerRadius: 28))
            }
            .accessibilityHidden(true)
            Text(p.title).font(.system(.largeTitle, design: .rounded, weight: .bold)).foregroundStyle(Color.ink).accessibilityAddTraits(.isHeader)
                .fixedSize(horizontal: false, vertical: true)
            Text(p.body).font(.title3).foregroundStyle(Color.ink2).fixedSize(horizontal: false, vertical: true)
        }
        .padding(.horizontal, 20).padding(.top, 8).padding(.bottom, 8)
    }
}
