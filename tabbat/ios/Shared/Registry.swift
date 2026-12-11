import CryptoKit
import Foundation
import JavaScriptCore

/// Runs phone-rules.js, the server's own text rules, inside the app.
final class PhoneRules {
    private let js: JSContext
    init() throws {
        guard let url = Bundle(for: PhoneRules.self).url(forResource: "phone-rules", withExtension: "js"),
              let code = try? String(contentsOf: url, encoding: .utf8), let c = JSContext() else { throw TabbatError("Phone rules are missing.") }
        c.evaluateScript(code)
        guard c.exception == nil else { throw TabbatError("Phone rules could not start.") }
        js = c
    }
    private func call(_ name: String, _ args: [Any]) throws -> JSValue {
        js.exception = nil
        guard let v = js.objectForKeyedSubscript(name)?.call(withArguments: args), js.exception == nil else { throw TabbatError("Phone check failed.") }
        return v
    }
    func prepare(_ json: String) throws -> [Entry] {
        guard let s = try call("prepareRegistry", [json]).toString() else { throw TabbatError("Phone check failed.") }
        return try JSONDecoder().decode([Entry].self, from: Data(s.utf8))
    }
    func harmlessCopy(signed: String, raw: String, code: String) throws -> Bool { try call("harmlessCopy", [signed, raw, code]).toBool() }
    func bareCode(_ raw: String) throws -> String? {
        let v = try call("bareCode", [raw])
        return v.isString ? v.toString() : nil
    }
    /// The cleaned text the server fingerprints (normalize in src/lib/normalize.ts).
    func normalize(_ raw: String) throws -> String {
        guard let s = try call("normalizeText", [raw]).toString() else { throw TabbatError("Phone check failed.") }
        return s
    }
    /// Index of the closest cleaned text scoring at least the threshold, or nil.
    func nearest(_ query: String, in list: [String], threshold: Double) throws -> Int? {
        let data = try JSONSerialization.data(withJSONObject: list)
        let i = Int(try call("nearest", [query, String(decoding: data, as: UTF8.self), threshold]).toInt32())
        return i >= 0 && i < list.count ? i : nil
    }
    /// The words changed between a signed text and a received one.
    func diffWords(_ signed: String, _ received: String) throws -> [DiffOp] {
        guard let s = try call("diffWords", [signed, received]).toString() else { throw TabbatError("Phone check failed.") }
        return try JSONDecoder().decode([DiffOp].self, from: Data(s.utf8))
    }
    /// The first check code written in the text, as the server reads it.
    func findCode(_ raw: String) throws -> String? {
        let v = try call("findCode", [raw])
        return v.isString ? v.toString() : nil
    }
}

struct Entry: Codable, Identifiable {
    let seq: Int
    let ts, type, actor, keyId, prevHash, sig, hash, bytes: String
    let fields: [String: String]
    let normalized: String?
    var id: Int { seq }
}

struct Problem: Identifiable, Equatable {
    let seq: Int
    let text: String
    var id: String { "\(seq)-\(text)" }
}

/// What the phone thinks of a notice the server named.
enum LocalProof: Equatable {
    case confirmed          // same words, signed, in force
    case codeOnly           // only a code was sent, so the words were not compared
    case noticeConfirmed    // the notice it was compared with is really signed
    case failed(String)
    case notNeeded
}

/// The registry operator's public key, built into the app from Config/Pinning.xcconfig.
/// Only a public key is ever built in. With none, the app trusts the key the server sends.
enum Pinning {
    static let infoKey = "TabbatOperatorKey"
    static var operatorKey: String? { clean(Bundle.main.object(forInfoDictionaryKey: infoKey) as? String) }
    static func clean(_ s: String?) -> String? {
        let t = (s ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        return t.isEmpty ? nil : t
    }
}

/// The list replayed in order, keeping what messageStatus in src/lib/registry.ts needs (see buildIndex there).
/// An issuer can replace or withdraw only its own notices, and a replacement counts only from its start.
struct StatusIndex {
    private var notices: [String: Entry] = [:]       // messageId -> latest notice signed with it
    private var revokedAt: [Int: String] = [:]       // notice seq -> when its own issuer withdrew it
    private var replacements: [String: [Entry]] = [:] // messageId -> same-issuer notices replacing it, oldest first
    private var keyStatus: [String: [String: String]] = [:] // issuerId -> keyId -> active, rotated or revoked
    private var keyRevokedAt: [String: String] = [:] // keyId -> when it was revoked

    init(_ entries: [Entry]) {
        for e in entries {
            let f = e.fields
            switch e.type {
            case "issuer.register":
                if let iss = f["issuerId"] { keyStatus[iss] = f["keyId"].map { [$0: "active"] } ?? [:] }
            case "key.rotate":
                guard let iss = f["issuerId"], var keys = keyStatus[iss] else { break }
                if let old = f["oldKeyId"], keys[old] != nil { keys[old] = "rotated" }
                if let new = f["newKeyId"], keys[new] == nil { keys[new] = "active" }
                keyStatus[iss] = keys
            case "key.revoke":
                guard let id = f["keyId"] else { break }
                if let iss = f["issuerId"], keyStatus[iss]?[id] != nil { keyStatus[iss]?[id] = "revoked" }
                keyRevokedAt[id] = e.ts
            case "message.sign":
                guard let id = f["messageId"] else { break }
                notices[id] = e
                if let target = f["supersedes"], let old = notices[target], old.actor == e.actor { replacements[target, default: []].append(e) }
            case "message.revoke":
                if let id = f["messageId"], let m = notices[id], m.actor == e.actor { revokedAt[m.seq] = e.ts }
            default: break
            }
        }
    }

    /// Before or at, as the server compares times. A time that does not read is never before.
    private static func atOrBefore(_ a: String?, _ b: Date) -> Bool {
        guard let a, let d = Dates.parse(a) else { return false }
        return d <= b
    }

    /// The newest replacement that has taken effect. One withdrawn, or whose key was revoked, before its start never did.
    func replacedBy(_ m: Entry, now: Date) -> Entry? {
        guard let id = m.fields["messageId"] else { return nil }
        return replacements[id]?.last { r in
            guard let starts = Dates.parse(r.fields["validFrom"] ?? ""), starts <= now else { return false }
            return !Self.atOrBefore(revokedAt[r.seq], starts) && !Self.atOrBefore(keyRevokedAt[r.keyId], starts)
        }
    }

    /// Same order as messageStatus in src/lib/registry.ts. Dates that do not read count as expired.
    func status(_ m: Entry, now: Date = Date()) -> String {
        if revokedAt[m.seq] != nil { return "revoked" }
        // A notice signed with a key that was later revoked is treated as revoked: the key may be compromised.
        if keyStatus[m.actor]?[m.keyId] == "revoked" { return "revoked" }
        if replacedBy(m, now: now) != nil { return "superseded" }
        guard let until = Dates.parse(m.fields["validUntil"] ?? ""), let from = Dates.parse(m.fields["validFrom"] ?? "") else { return "expired" }
        if until < now { return "expired" }
        return from > now ? "not-yet-valid" : "current"
    }
}

struct Registry {
    /// The signed list exactly as the server sent it, so a verified copy can be saved and checked again.
    let source: String
    let entries: [Entry]
    let problems: [Problem]
    let rules: PhoneRules
    /// The operator key this list must start with, or nil when the build has none.
    let pinnedKey: String?
    /// The list replayed for notice status, as buildIndex does on the server.
    let statusIndex: StatusIndex

    static let wrongKeyProblem = "registry key is not the one built into this app"

    /// Same checks as verifyChain in src/lib/registry.ts, plus the built-in operator key.
    init(json: String, rules: PhoneRules, pinnedKey: String? = Pinning.operatorKey) throws {
        self.source = json
        self.rules = rules
        self.pinnedKey = Pinning.clean(pinnedKey)
        entries = try rules.prepare(json)
        problems = Self.check(entries, pinnedKey: self.pinnedKey)
        statusIndex = StatusIndex(entries)
    }

    var ok: Bool { problems.isEmpty && !entries.isEmpty }
    /// The list was started by another registry operator than the one this app was built for.
    var wrongKey: Bool { problems.contains { $0.text == Self.wrongKeyProblem } }
    var head: Entry? { entries.last }
    var notices: [Entry] { entries.filter { $0.type == "message.sign" } }

    static func sha256(_ s: String) -> String { SHA256.hash(data: Data(s.utf8)).map { String(format: "%02x", $0) }.joined() }

    static func base64url(_ s: String) -> Data? {
        var t = s.replacingOccurrences(of: "-", with: "+").replacingOccurrences(of: "_", with: "/")
        while t.count % 4 != 0 { t += "=" }
        return Data(base64Encoded: t)
    }

    /// Two base64url public keys are the same 32 bytes.
    static func sameKey(_ a: String, _ b: String) -> Bool {
        guard let x = base64url(a), let y = base64url(b), x.count == 32 else { return false }
        return x == y
    }

    static func signatureOK(_ key: String, _ text: String, _ sig: String) -> Bool {
        guard let k = base64url(key), let s = base64url(sig), let pub = try? Curve25519.Signing.PublicKey(rawRepresentation: k) else { return false }
        return pub.isValidSignature(s, for: Data(text.utf8))
    }

    static func check(_ entries: [Entry], pinnedKey: String?) -> [Problem] {
        struct Key { let pub: String; let owner: String; var revoked = false }
        var keys: [String: Key] = [:]
        var operatorKey: String?
        var prev = String(repeating: "0", count: 64)
        var out: [Problem] = []
        for (i, e) in entries.enumerated() {
            func bad(_ s: String) { out.append(Problem(seq: e.seq, text: s)) }
            let f = e.fields
            if e.seq != i { bad("sequence gap") }
            if e.prevHash != prev { bad("link to previous entry broken") }
            if sha256("\(e.bytes).\(e.sig)") != e.hash { bad("hash does not match contents") }
            if e.type == "registry.genesis" {
                if i == 0 {
                    operatorKey = e.keyId
                    keys[e.keyId] = Key(pub: f["publicKey"] ?? "", owner: "registry")
                } else { bad("registry start is not first") }
            } else if i == 0 { bad("registry start is missing") }
            // The first entry names the operator key, and every other key hangs off it.
            // A build with a key built in accepts only a list started by that key.
            if i == 0, let pin = pinnedKey, !(e.type == "registry.genesis" && sameKey(pin, f["publicKey"] ?? "")) { bad(wrongKeyProblem) }
            if let k = keys[e.keyId] {
                if !signatureOK(k.pub, e.bytes, e.sig) { bad("signature invalid") }
                if k.owner != e.actor { bad("key not owned by actor") }
                if k.revoked { bad("signed with a revoked key") }
            } else { bad("unknown signing key") }
            if ["issuer.register", "key.rotate", "key.revoke"].contains(e.type) && e.keyId != operatorKey { bad("not signed by the registry operator") }
            switch e.type {
            case "issuer.register": if let id = f["keyId"] { keys[id] = Key(pub: f["publicKey"] ?? "", owner: f["issuerId"] ?? "") }
            case "key.rotate": if let id = f["newKeyId"] { keys[id] = Key(pub: f["publicKey"] ?? "", owner: f["issuerId"] ?? "") }
            case "key.revoke": if let id = f["keyId"] { keys[id]?.revoked = true }
            case "message.sign": if sha256(e.normalized ?? "") != f["fingerprint"] { bad("fingerprint does not match text") }
            default: break
            }
            prev = e.hash
        }
        return out
    }

    /// Same rules as messageStatus in src/lib/registry.ts.
    func status(_ m: Entry, now: Date = Date()) -> String { statusIndex.status(m, now: now) }

    func issuerName(_ id: String) -> String { entries.last { $0.type == "issuer.register" && $0.fields["issuerId"] == id }?.fields["name"] ?? id }

    /// The signed entry behind a notice, only if every shown detail is the signed one.
    private func signed(_ m: PublicMessage) -> Entry? {
        notices.first {
            $0.seq == m.seq && $0.fields["messageId"] == m.messageId && $0.fields["checkCode"] == m.checkCode && $0.fields["text"] == m.text
                && $0.fields["title"] == m.title && $0.fields["validFrom"] == m.validFrom && $0.fields["validUntil"] == m.validUntil
                && $0.ts == m.signedAt && $0.actor == m.issuer.id && issuerName($0.actor) == m.issuer.name
        }
    }

    func prove(_ r: VerifyResult, sent: String, now: Date = Date()) -> LocalProof {
        let shown = [r.message, r.current].compactMap { $0 }
        if shown.isEmpty {
            return r.outcome == .verified || r.outcome == .altered || r.outcome == .outdated ? .failed("The server named no signed notice.") : .notNeeded
        }
        guard !wrongKey else { return .failed("This server's signed list is not from the registry this app was built for.") }
        guard ok else { return .failed("The signed list did not pass the check on this phone.") }
        for m in shown where signed(m) == nil { return .failed("The notice shown is not in the signed list.") }
        guard r.outcome == .verified else { return .noticeConfirmed }
        guard let m = r.message, let e = signed(m) else { return .failed("The server named no signed notice.") }
        guard status(e, now: now) == "current" else { return .failed("The signed list says this notice is not in force.") }
        do {
            if let code = try rules.bareCode(sent) { return code == m.checkCode ? .codeOnly : .failed("The code belongs to another notice.") }
            return try rules.harmlessCopy(signed: m.text, raw: sent, code: m.checkCode) ? .confirmed : .failed("The words differ from the signed notice.")
        } catch { return .failed("The phone could not compare the words.") }
    }
}

/// Answers from the signed list alone, with no server: for a phone with no connection.
/// It runs the server's first layer only: check codes, exact copies (with harmless changes) and altered copies,
/// with the same text rules. It cannot find fact-checks or send a message to fact-checkers. Answers are in English. The caller proves the answer with
/// prove(), exactly as it proves a server's answer.
extension Registry {
    static let offlineDisclaimer = "Checked on this phone against a saved copy of the signed list, with no connection. Fact-checks and review by people need a connection. Demo with invented data. Not INEC."

    private func issuerShort(_ id: String) -> String {
        entries.last { $0.type == "issuer.register" && $0.fields["issuerId"] == id }?.fields["shortName"] ?? issuerName(id)
    }

    private func pub(_ e: Entry, now: Date) -> PublicMessage {
        PublicMessage(messageId: e.fields["messageId"] ?? "", checkCode: e.fields["checkCode"] ?? "",
                      issuer: PublicIssuer(id: e.actor, name: issuerName(e.actor), shortName: issuerShort(e.actor)),
                      title: e.fields["title"] ?? "", text: e.fields["text"] ?? "", validFrom: e.fields["validFrom"] ?? "",
                      validUntil: e.fields["validUntil"] ?? "", signedAt: e.ts, status: status(e, now: now), seq: e.seq)
    }

    /// The one in force if there is one, as preferCurrent on the server; otherwise the newest.
    private func preferCurrent(_ es: [Entry], now: Date) -> Entry? { es.last { status($0, now: now) == "current" } ?? es.last }

    private func byCode(_ code: String, now: Date) -> Entry? { preferCurrent(notices.filter { $0.fields["checkCode"] == code }, now: now) }

    private func answer(_ outcome: Outcome, _ headline: String, _ body: String, code: String? = nil, message: PublicMessage? = nil,
                        current: PublicMessage? = nil, reason: String? = nil, diff: [DiffOp]? = nil, trace: [VerifyResult.Step]) -> VerifyResult {
        VerifyResult(outcome: outcome, lang: .en, detected: .init(lang: .en, certain: false, chosen: false), headline: headline, body: body,
                     checkCode: code ?? message?.checkCode, message: message, current: current, outdatedReason: reason, diff: diff,
                     factCheck: nil, ticket: nil, claimedIssuer: nil, trace: trace, disclaimer: Self.offlineDisclaimer)
    }

    /// Official, outdated or withdrawn, for a notice the message really is (or whose code was sent).
    private func proven(_ e: Entry, now: Date, trace: [VerifyResult.Step]) -> VerifyResult {
        let m = pub(e, now: now), who = m.issuer.name
        switch m.status {
        case "current":
            return answer(.verified, "Official", "This is the signed wording of a notice from \(who), and it is in force.", message: m, trace: trace)
        case "revoked":
            return answer(.outdated, "Withdrawn", "\(who) signed this notice, then withdrew it.", message: m, reason: "revoked", trace: trace)
        case "superseded":
            return answer(.outdated, "Outdated", "\(who) has replaced this notice with a newer one.", message: m,
                          current: statusIndex.replacedBy(e, now: now).map { pub($0, now: now) }, reason: "superseded", trace: trace)
        case "not-yet-valid":
            return answer(.outdated, "Not yet valid", "\(who) signed this notice, but it does not start until \(Dates.show(m.validFrom)).", message: m, reason: "not-yet-valid", trace: trace)
        default:
            return answer(.outdated, "Outdated", "\(who) signed this notice, but it ended on \(Dates.show(m.validUntil)).", message: m, reason: "expired", trace: trace)
        }
    }

    func offlineAnswer(_ sent: String, now: Date = Date()) throws -> VerifyResult {
        var trace: [VerifyResult.Step] = []
        func step(_ s: String, _ r: String) { trace.append(.init(layer: 1, step: s, result: r)) }
        let limits = "Offline, the phone can only find signed notices and their codes. It cannot look up fact-checks or send this to fact-checkers. That does not make the message false. Check again when you are online."

        if let code = try rules.bareCode(sent) {
            let e = byCode(code, now: now)
            step("Check code", e == nil ? "\(code) is not in the saved list" : "\(code) found in the saved list")
            guard let e else {
                return answer(.unverified, "No match", "No signed notice in the list saved on this phone has the code \(code). \(limits)", code: code, trace: trace)
            }
            return proven(e, now: now, trace: trace)
        }

        let norm = try rules.normalize(sent)
        let fp = Self.sha256(norm)
        let found = norm.isEmpty ? [] : notices.filter { $0.fields["fingerprint"] == fp }
        let exact = try preferCurrent(found.filter { try rules.harmlessCopy(signed: $0.fields["text"] ?? "", raw: sent, code: $0.fields["checkCode"] ?? "") }, now: now)
        step("Exact wording", exact.map { "same as \($0.fields["checkCode"] ?? "")" }
             ?? (found.first.map { "nearly the same as \($0.fields["checkCode"] ?? "")" } ?? "no signed notice has these words"))
        if let exact { return proven(exact, now: now, trace: trace) }

        // Nearly the same words as a signed notice, as the server's altered check (ALTERED_THRESHOLD 0.5 in src/lib/tabbat.ts).
        // A message carrying a notice's code needs less (0.25), as on the server.
        let all = notices
        let near = norm.isEmpty ? nil : try rules.nearest(norm, in: all.map { $0.normalized ?? "" }, threshold: 0.5).map { all[$0] }
        var codeNear: Entry?
        if !norm.isEmpty, let code = try rules.findCode(sent), let m = byCode(code, now: now),
           try rules.nearest(norm, in: [m.normalized ?? ""], threshold: 0.25) != nil { codeNear = m }
        step("Nearly the same", near.map { "close to \($0.fields["checkCode"] ?? "")" } ?? "no signed notice is close")
        if let closest = found.first ?? near ?? codeNear {
            let e = preferCurrent(notices.filter { $0.fields["fingerprint"] == closest.fields["fingerprint"] }, now: now) ?? closest
            let m = pub(e, now: now)
            step("Altered copy", "\(m.checkCode), but the wording differs")
            let cur = m.status == "current" ? nil : statusIndex.replacedBy(e, now: now).map { pub($0, now: now) }
            return answer(.altered, "Altered", "This is not the signed wording of the notice from \(m.issuer.name). Compare it with the signed notice below.",
                          message: m, current: cur, diff: try rules.diffWords(m.text, sent), trace: trace)
        }
        step("Saved list", "no signed notice found")
        return answer(.unverified, "No match", "This message is not in the signed list saved on this phone. \(limits)", trace: trace)
    }
}
