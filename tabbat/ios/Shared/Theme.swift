import SwiftUI
import UIKit

extension Color {
    private static func pair(_ light: UInt, _ dark: UInt) -> Color {
        Color(UIColor { t in
            let h = t.userInterfaceStyle == .dark ? dark : light
            return UIColor(red: CGFloat(h >> 16 & 255) / 255, green: CGFloat(h >> 8 & 255) / 255, blue: CGFloat(h & 255) / 255, alpha: 1)
        })
    }
    // Same values as src/app/globals.css.
    static let bg = pair(0xF3F3EE, 0x0A0A0B)
    static let tile = pair(0xFFFFFF, 0x131315)
    static let tile2 = pair(0xF0F0EA, 0x1D1D21)
    static let ink = pair(0x0A0A0B, 0xF4F4F2)
    static let ink2 = pair(0x4A4A50, 0xA8A8AD)
    static let brand = pair(0x4E6E00, 0xC6FF3D)
    static let warn = pair(0x92400E, 0xFFC266)
    static let bad = pair(0xA8142E, 0xFF8F8F)
    static let indigo2 = pair(0x4C3DB3, 0xC4BAFF)
    static let lime = pair(0xC6FF3D, 0xC6FF3D)
    static let onLime = pair(0x0B0F00, 0x0B0F00)
}

extension View {
    func tile() -> some View {
        padding(18).frame(maxWidth: .infinity, alignment: .leading).background(Color.tile, in: RoundedRectangle(cornerRadius: 22))
    }
}

struct LimeButton: ButtonStyle {
    @Environment(\.isEnabled) private var on
    func makeBody(configuration c: Configuration) -> some View {
        c.label.font(.headline).foregroundStyle(on ? Color.onLime : Color.ink2)
            .frame(maxWidth: .infinity, minHeight: 50)
            .background(on ? Color.lime : Color.tile2, in: Capsule()).opacity(c.isPressed ? 0.75 : 1)
    }
}

struct DemoNotice: View {
    var body: some View {
        Label("Demo with invented data. Not an INEC service.", systemImage: "info.circle").font(.footnote).foregroundStyle(Color.ink2)
    }
}
