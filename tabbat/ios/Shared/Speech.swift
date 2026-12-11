import AVFoundation
import Foundation

/// Reads answers aloud with the phone's own voice. Nothing leaves the phone.
@MainActor enum Speaker {
    private static let synth = AVSpeechSynthesizer()

    static func say(_ text: String, lang: Lang) {
        synth.stopSpeaking(at: .immediate)
        let u = AVSpeechUtterance(string: text)
        // Nigerian English first; Hausa, Yorùbá and Igbo voices are rare, so fall back to the phone's voice.
        let want = lang == .en || lang == .pcm ? "en-NG" : lang.rawValue
        u.voice = AVSpeechSynthesisVoice(language: want) ?? AVSpeechSynthesisVoice(language: "en-GB")
        synth.speak(u)
    }

    static func stop() { synth.stopSpeaking(at: .immediate) }
}

extension Checked {
    var failure: String? { if case .failed(let why) = proof { return why } else { return nil } }

    /// Where the answer came from, when there was no connection.
    var savedNote: String? {
        guard let at = savedAt else { return nil }
        let base = "No connection. Checked against the signed list saved on \(SavedList.show(at))."
        return stale ? base + " That list is \(SavedList.days(at)) days old, so newer notices or withdrawals may be missing." : base
    }

    /// What the answer says, in plain sentences, for reading aloud and sharing.
    var spoken: String { [answerText, savedNote].compactMap { $0 }.joined(separator: " ") }

    private var answerText: String {
        if let why = failure { return "Not confirmed. \(why) Do not treat this message as official." }
        if proof == .codeOnly { return "Compare the words. This code belongs to a signed notice. It does not prove your message." }
        return [BigWords.word(for: result) + ".", result.lang != .en ? result.headline : nil, result.body].compactMap { $0 }.joined(separator: " ")
    }

    /// The text shared from the answer. The checked message itself is not included.
    var shareText: String {
        var s = "Tabbat says: \(spoken)"
        if let m = result.message { s += "\n\nSigned notice: \(m.title) (\(m.checkCode), \(m.issuer.name))" }
        if let t = result.ticket { s += "\nTicket: \(t)" }
        if let f = result.factCheck, let u = f.source.url, u.hasPrefix("https://") { s += "\nFact-check by \(f.source.name): \(u)" }
        return s + "\n\nDemo with invented data. Not an INEC service."
    }
}
