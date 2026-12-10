import Foundation

enum Lang: String, Codable, CaseIterable, Identifiable {
    case en, pcm, ha, yo, ig
    var id: String { rawValue }
    var name: String { ["en": "English", "pcm": "Pidgin", "ha": "Hausa", "yo": "Yorùbá", "ig": "Igbo"][rawValue]! }
    /// Only English has been approved by a native speaker (see docs/language-review.md).
    var reviewed: Bool { self == .en }
}

enum Outcome: String, Codable { case verified, altered, outdated, factcheck, unverified }

struct PublicIssuer: Codable, Equatable { let id, name, shortName: String }

struct PublicMessage: Codable, Equatable {
    let messageId, checkCode: String
    let issuer: PublicIssuer
    let title, text, validFrom, validUntil, signedAt, status: String
    let seq: Int
}

struct DiffOp: Codable { let op, text: String }

struct FactCheck: Codable {
    struct Source: Codable { let name: String; let url: String? }
    let claim, rating, summary: String
    let source: Source
    let publishedAt: String
}

struct VerifyResult: Codable {
    struct Detected: Codable { let lang: Lang; let certain, chosen: Bool }
    struct Step: Codable { let layer: Int; let step, result: String }
    let outcome: Outcome
    let lang: Lang
    let detected: Detected
    let headline, body: String
    let checkCode: String?
    let message, current: PublicMessage?
    let outdatedReason: String?
    let diff: [DiffOp]?
    let factCheck: FactCheck?
    let ticket, claimedIssuer: String?
    let trace: [Step]
    let disclaimer: String
}

struct TicketResult: Codable {
    let found: Bool
    let status: String?
    let answer: FactCheck?

    var sentence: String {
        if !found { return "No ticket with that code." }
        if let a = answer { return "Fact-checked: \(a.rating.replacingOccurrences(of: "-", with: " ")). \(a.summary) (\(a.source.name))" }
        if status == "dismissed" { return "Reviewed. No verdict was published." }
        return "Still with fact-checkers. Rely on official INEC channels until then."
    }
}

enum BigWords {
    /// Copied from BIG_WORDS in src/lib/i18n.ts. Change both together.
    private static let table: [Lang: [String: String]] = [
        .en: ["verified": "Official", "altered": "Altered", "outdated": "Outdated", "factcheck": "Fact-checked", "unverified": "In review", "revoked": "Withdrawn", "not-yet-valid": "Not yet valid", "no-match": "No match"],
        .pcm: ["verified": "Na official", "altered": "Dem change am", "outdated": "E don old", "factcheck": "Dem don check am", "unverified": "Dem dey check am", "revoked": "Dem withdraw am", "not-yet-valid": "E never start", "no-match": "We no see am"],
        .ha: ["verified": "Na gaske, an sa hannu", "altered": "An canza", "outdated": "Ya tsufa", "factcheck": "An tantance", "unverified": "Ana dubawa", "revoked": "An janye", "not-yet-valid": "Bai fara ba", "no-match": "Ba a samu ba"],
        .yo: ["verified": "Ojúlówó, a fọwọ́ sí i", "altered": "Wọ́n yí i padà", "outdated": "Ó ti pẹ́", "factcheck": "A ti yẹ̀ ẹ́ wò", "unverified": "À ń yẹ̀ ẹ́ wò", "revoked": "Wọ́n fà á sẹ́yìn", "not-yet-valid": "Kò tíì bẹ̀rẹ̀", "no-match": "A kò rí i"],
        .ig: ["verified": "Ezigbo, e binyere aka", "altered": "A gbanwere ya", "outdated": "Oge ya agafeela", "factcheck": "E nyochara ya", "unverified": "A na-enyocha ya", "revoked": "E wepụrụ ya", "not-yet-valid": "Ọ malitebeghị", "no-match": "Ahụghị ya"],
    ]
    static func word(for r: VerifyResult) -> String {
        var key = r.outcome.rawValue
        if r.outcome == .unverified && r.ticket == nil { key = "no-match" }
        if r.outcome == .outdated, let why = r.outdatedReason, why == "revoked" || why == "not-yet-valid" { key = why }
        return table[r.lang]?[key] ?? r.headline
    }
}

enum Dates {
    static func parse(_ s: String) -> Date? {
        let f = ISO8601DateFormatter()
        if let d = f.date(from: s) { return d }
        f.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        return f.date(from: s)
    }
    static func show(_ s: String) -> String {
        guard let d = parse(s) else { return s }
        let f = DateFormatter()
        f.locale = Locale(identifier: "en_NG")
        f.timeZone = TimeZone(identifier: "Africa/Lagos")
        f.dateFormat = "d MMM yyyy"
        return f.string(from: d)
    }
}
