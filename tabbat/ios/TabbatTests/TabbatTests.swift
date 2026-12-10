import CryptoKit
import XCTest
@testable import Tabbat

/// registry.json is the public registry of a freshly seeded demo server. It holds no private keys.
final class TabbatTests: XCTestCase {
    let rules = try! PhoneRules()
    let now = Dates.parse("2026-12-03T12:00:00Z")!
    lazy var json = try! String(contentsOf: Bundle(for: TabbatTests.self).url(forResource: "registry", withExtension: "json")!, encoding: .utf8)
    lazy var reg = try! Registry(json: json, rules: rules)
    lazy var notice = reg.notices.first { $0.fields["title"] == "Date of the 2027 general elections" }!

    func pub(_ e: Entry, text: String? = nil, issuer: String? = nil) -> PublicMessage {
        PublicMessage(messageId: e.fields["messageId"]!, checkCode: e.fields["checkCode"]!, issuer: .init(id: e.actor, name: issuer ?? reg.issuerName(e.actor), shortName: ""), title: e.fields["title"]!, text: text ?? e.fields["text"]!, validFrom: e.fields["validFrom"]!, validUntil: e.fields["validUntil"]!, signedAt: e.ts, status: "current", seq: e.seq)
    }
    func result(_ m: PublicMessage?, _ o: Outcome = .verified) -> VerifyResult {
        VerifyResult(outcome: o, lang: .en, detected: .init(lang: .en, certain: true, chosen: false), headline: "", body: "", checkCode: nil, message: m, current: nil, outdatedReason: nil, diff: nil, factCheck: nil, ticket: nil, claimedIssuer: nil, trace: [], disclaimer: "")
    }
    func failed(_ p: LocalProof) -> Bool { if case .failed = p { return true } else { return false } }

    func testServerChainPasses() { XCTAssertEqual(reg.problems, []); XCTAssertEqual(reg.entries.count, 15) }

    func testEveryKindOfTamperingIsCaught() throws {
        for (a, b) in [("20 February 2027", "27 February 2027"), ("INEC Headquarters", "INEC Headquarter5"), (notice.sig, String(notice.sig.reversed())), (notice.prevHash, String(repeating: "a", count: 64))] {
            XCTAssertTrue(json.contains(a))
            XCTAssertFalse(try Registry(json: json.replacingOccurrences(of: a, with: b), rules: rules).ok, a)
        }
    }

    func testDroppedEntryIsCaught() throws {
        var o = try JSONSerialization.jsonObject(with: Data(json.utf8)) as! [String: Any]
        var e = o["entries"] as! [Any]
        e.remove(at: 9); o["entries"] = e
        XCTAssertFalse(try Registry(json: String(decoding: JSONSerialization.data(withJSONObject: o), as: UTF8.self), rules: rules).ok)
    }

    func testEmptyListIsNotOK() throws { XCTAssertFalse(try Registry(json: "{\"entries\":[]}", rules: rules).ok) }

    func testGenuineForwardIsConfirmed() {
        let t = notice.fields["text"]!
        let sent = "Forwarded\n🇳🇬 *\(t.replacingOccurrences(of: "Saturday, 20 February 2027", with: "Saturday, 20/02/2027"))*\n\nCheck: \(notice.fields["checkCode"]!)"
        XCTAssertEqual(reg.prove(result(pub(notice)), sent: sent, now: now), .confirmed)
    }

    func testServerCannotCallAnEditOfficial() {
        let sent = notice.fields["text"]!.replacingOccurrences(of: "20 February", with: "27 February")
        XCTAssertTrue(failed(reg.prove(result(pub(notice)), sent: sent, now: now)))
    }

    func testServerCannotInventANoticeOrIssuer() {
        XCTAssertTrue(failed(reg.prove(result(pub(notice, text: "Voting is cancelled")), sent: "Voting is cancelled", now: now)))
        XCTAssertTrue(failed(reg.prove(result(pub(notice, issuer: "Somebody Else")), sent: notice.fields["text"]!, now: now)))
        XCTAssertTrue(failed(reg.prove(result(nil), sent: "x", now: now)))
    }

    func testOldOrWithdrawnNoticeIsNeverOfficial() {
        var tried = 0
        for e in reg.notices where reg.status(e, now: now) != "current" {
            tried += 1
            XCTAssertTrue(failed(reg.prove(result(pub(e)), sent: e.fields["text"]!, now: now)), e.fields["title"]!)
        }
        XCTAssertGreaterThanOrEqual(tried, 2)
    }

    func testCodeAloneIsNotCalledConfirmed() {
        XCTAssertEqual(reg.prove(result(pub(notice)), sent: notice.fields["checkCode"]!, now: now), .codeOnly)
        XCTAssertTrue(failed(reg.prove(result(pub(notice)), sent: "TB-ZZZZ", now: now)))
    }

    func testAlteredAnswerShowsOnlySignedNotice() {
        XCTAssertEqual(reg.prove(result(pub(notice), .altered), sent: "x", now: now), .noticeConfirmed)
        XCTAssertTrue(failed(reg.prove(result(pub(notice, text: "fake"), .altered), sent: "x", now: now)))
    }

    func testRewrittenListIsNoticed() throws {
        let s = "test-\(UUID())"
        defer { Pin.forget(server: s) }
        XCTAssertTrue(Pin.matches(reg, server: s))
        Pin.save(reg, server: s)
        XCTAssertTrue(Pin.matches(reg, server: s))
        XCTAssertFalse(Pin.matches(try Registry(json: "{\"entries\":[]}", rules: rules), server: s))
    }

    // Built-in operator key. These pass the key in, so they do not depend on Config/Pinning.xcconfig.
    var genesisKey: String { reg.entries[0].fields["publicKey"]! }

    func testMatchingBuiltInKeyIsAccepted() throws {
        let r = try Registry(json: json, rules: rules, pinnedKey: genesisKey)
        XCTAssertTrue(r.ok); XCTAssertFalse(r.wrongKey)
        XCTAssertEqual(r.prove(result(pub(notice)), sent: notice.fields["text"]!, now: now), .confirmed)
    }

    func testOtherRegistryKeyIsRejected() throws {
        let other = Curve25519.Signing.PrivateKey().publicKey.rawRepresentation.base64EncodedString()
            .replacingOccurrences(of: "+", with: "-").replacingOccurrences(of: "/", with: "_").replacingOccurrences(of: "=", with: "")
        let r = try Registry(json: json, rules: rules, pinnedKey: other)
        XCTAssertFalse(r.ok); XCTAssertTrue(r.wrongKey)
        XCTAssertEqual(r.problems.first?.seq, 0)
        guard case .failed(let why) = r.prove(result(pub(notice)), sent: notice.fields["text"]!, now: now) else { return XCTFail("not rejected") }
        XCTAssertTrue(why.contains("not from the registry this app was built for"), why)
    }

    func testSwappedGenesisKeyIsRejected() throws {
        // A server that starts the list with its own key fails, even if the rest is self-consistent.
        let pin = genesisKey
        let forged = Curve25519.Signing.PrivateKey().publicKey.rawRepresentation.base64EncodedString()
            .replacingOccurrences(of: "+", with: "-").replacingOccurrences(of: "/", with: "_").replacingOccurrences(of: "=", with: "")
        XCTAssertTrue(try Registry(json: json.replacingOccurrences(of: pin, with: forged), rules: rules, pinnedKey: pin).wrongKey)
    }

    func testTamperedEntryIsRejectedWithBuiltInKey() throws {
        let r = try Registry(json: json.replacingOccurrences(of: "20 February 2027", with: "27 February 2027"), rules: rules, pinnedKey: genesisKey)
        XCTAssertFalse(r.ok); XCTAssertFalse(r.wrongKey)
        XCTAssertTrue(failed(r.prove(result(pub(notice)), sent: notice.fields["text"]!, now: now)))
    }

    func testBlankBuiltInKeyMeansNotPinned() {
        XCTAssertNil(Pinning.clean("")); XCTAssertNil(Pinning.clean("  \n")); XCTAssertNil(Pinning.clean(nil))
        XCTAssertFalse(Registry.sameKey("not a key", "not a key"))
        XCTAssertTrue(Registry.sameKey(genesisKey, genesisKey))
    }

    // status-cases.json is shared with tests/status-cases.test.ts, which checks the server gives the same answers.
    struct StatusCase: Decodable { let messageId, now, status, why: String }
    struct StatusCases: Decodable { let cases: [StatusCase] }
    lazy var casesJSON = try! String(contentsOf: Bundle(for: TabbatTests.self).url(forResource: "status-cases", withExtension: "json")!, encoding: .utf8)

    func testStatusFollowsTheServerRules() throws {
        let r = try Registry(json: casesJSON, rules: rules)
        XCTAssertEqual(r.problems, []); XCTAssertTrue(r.ok)
        let cases = try JSONDecoder().decode(StatusCases.self, from: Data(casesJSON.utf8)).cases
        XCTAssertGreaterThanOrEqual(cases.count, 5)
        for c in cases {
            let m = try XCTUnwrap(r.notices.last { $0.fields["messageId"] == c.messageId }, c.messageId)
            XCTAssertEqual(r.status(m, now: Dates.parse(c.now)!), c.status, "\(c.messageId) at \(c.now): \(c.why)")
        }
    }

    func testStatusRulesByName() throws {
        let r = try Registry(json: casesJSON, rules: rules)
        func status(_ id: String, _ at: String) -> String { r.status(r.notices.last { $0.fields["messageId"] == id }!, now: Dates.parse(at)!) }
        let before = "2026-12-10T12:00:00Z", after = "2026-12-21T12:00:00Z"
        XCTAssertEqual(status("msg_future", before), "current", "a correction for later leaves the notice in force")
        XCTAssertEqual(status("msg_cross", before), "current", "another issuer's replacement is ignored")
        XCTAssertEqual(status("msg_cross_revoke", before), "current", "another issuer's withdrawal is ignored")
        XCTAssertEqual(status("msg_replaced", before), "superseded")
        XCTAssertEqual(status("msg_future", after), "superseded")
        XCTAssertEqual(status("msg_revoked", before), "revoked")
    }

    func testServerAddressRules() {
        for s in ["https://example.org", "http://localhost:3000/", "http://192.168.1.4:3000", "http://mac.local"] { XCTAssertNotNil(Settings.clean(s), s) }
        for s in ["http://example.org", "http://8.8.8.8", "ftp://x", "https://a:b@example.org", "hello", "http://10.evil.com", "http://10.0.0.1.evil.com"] { XCTAssertNil(Settings.clean(s), s) }
    }
}
