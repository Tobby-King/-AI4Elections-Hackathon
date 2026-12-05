import SwiftUI
import UIKit

/// Closes the keyboard when the person taps anywhere outside a text field. Taps still reach buttons.
struct KeyboardDismisser: UIViewRepresentable {
    func makeUIView(context: Context) -> UIView {
        let v = Probe()
        v.isUserInteractionEnabled = false
        return v
    }
    func updateUIView(_ v: UIView, context: Context) {}

    private final class Probe: UIView, UIGestureRecognizerDelegate {
        private weak var installed: UIWindow?
        override func didMoveToWindow() {
            super.didMoveToWindow()
            guard let w = window, installed !== w else { return }
            installed = w
            let tap = UITapGestureRecognizer(target: self, action: #selector(dismiss))
            tap.cancelsTouchesInView = false
            tap.delegate = self
            w.addGestureRecognizer(tap)
        }
        @objc private func dismiss() { window?.endEditing(true) }
        func gestureRecognizer(_ g: UIGestureRecognizer, shouldReceive t: UITouch) -> Bool {
            var v = t.view
            while let x = v { if x is UITextField || x is UITextView { return false }; v = x.superview }
            return true
        }
        func gestureRecognizer(_ g: UIGestureRecognizer, shouldRecognizeSimultaneouslyWith o: UIGestureRecognizer) -> Bool { true }
    }
}

extension View {
    /// Tap outside a field or drag the content to close the keyboard.
    func closesKeyboard() -> some View {
        background(KeyboardDismisser().allowsHitTesting(false)).scrollDismissesKeyboard(.interactively)
    }
}
