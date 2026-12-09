import Foundation

struct TabbatError: LocalizedError {
    let message: String
    init(_ m: String) { message = m }
    var errorDescription: String? { message }
}

/// Settings shared by the app and the share sheet.
enum Settings {
    static let group = "group.com.tenxbrains.tabbat"
    static let store = UserDefaults(suiteName: group) ?? .standard
    /// Release builds (TestFlight) open the hosted public demo; debug builds use a server on this Mac.
    #if DEBUG
    static let defaultServer = "http://localhost:3000"
    #else
    static let defaultServer = "https://tabbat-production.up.railway.app"
    #endif
    static let maxLength = 4000

    static var server: String {
        get { store.string(forKey: "server") ?? defaultServer }
        set { store.set(newValue, forKey: "server") }
    }

    /// "system", "light" or "dark".
    static var theme: String {
        get { store.string(forKey: "theme") ?? "system" }
        set { store.set(newValue, forKey: "theme") }
    }

    /// Answer language picked in Settings; nil means Auto (the server detects it).
    static var defaultLang: Lang? {
        get { store.string(forKey: "lang").flatMap(Lang.init(rawValue:)) }
        set { store.set(newValue?.rawValue, forKey: "lang") }
    }

    /// Read each answer aloud when it arrives.
    static var speakAnswers: Bool {
        get { store.bool(forKey: "speak") }
        set { store.set(newValue, forKey: "speak") }
    }

    /// The introduction has been seen.
    static var onboarded: Bool {
        get { store.bool(forKey: "onboarded") }
        set { store.set(newValue, forKey: "onboarded") }
    }

    /// Accepts https anywhere, and plain http only on this device or the local network.
    static func clean(_ raw: String) -> String? {
        var s = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        while s.hasSuffix("/") { s.removeLast() }
        guard let u = URLComponents(string: s), let scheme = u.scheme?.lowercased(), let host = u.host?.lowercased(), !host.isEmpty,
              u.user == nil, u.password == nil, u.query == nil, u.fragment == nil, u.path.isEmpty else { return nil }
        if scheme == "https" { return s }
        return scheme == "http" && isLocal(host) ? s : nil
    }

    static func isLocal(_ host: String) -> Bool {
        if host == "localhost" || host.hasSuffix(".local") { return true }
        let p = host.split(separator: ".", omittingEmptySubsequences: false).compactMap { UInt8($0) }
        guard p.count == 4, host.split(separator: ".", omittingEmptySubsequences: false).count == 4 else { return false }
        return p[0] == 127 || p[0] == 10 || (p[0] == 192 && p[1] == 168) || (p[0] == 172 && (16...31).contains(p[1]))
    }
}

/// Ticket codes kept on this phone. Message text is never saved.
enum Tickets {
    static var all: [String] {
        get { Settings.store.stringArray(forKey: "tickets") ?? [] }
        set { Settings.store.set(Array(newValue.prefix(50)), forKey: "tickets") }
    }
    static func add(_ code: String) { all = [code] + all.filter { $0 != code } }
}

/// Remembers the newest entry seen from a server. A later list must still contain it.
enum Pin {
    private static func key(_ server: String) -> String { "pin.\(server)" }
    static func matches(_ r: Registry, server: String) -> Bool {
        guard let p = Settings.store.dictionary(forKey: key(server)), let seq = p["seq"] as? Int, let hash = p["hash"] as? String else { return true }
        return seq < r.entries.count && r.entries[seq].hash == hash
    }
    static func save(_ r: Registry, server: String) {
        guard let h = r.head else { return }
        Settings.store.set(["seq": h.seq, "hash": h.hash], forKey: key(server))
    }
    static func forget(server: String) { Settings.store.removeObject(forKey: key(server)) }
}

struct Checked {
    let sent: String
    let result: VerifyResult
    let proof: LocalProof
}

final class Client: NSObject, URLSessionTaskDelegate {
    static let shared = Client()
    private lazy var session: URLSession = {
        let c = URLSessionConfiguration.ephemeral
        c.timeoutIntervalForRequest = 15
        c.httpShouldSetCookies = false
        return URLSession(configuration: c, delegate: self, delegateQueue: nil)
    }()

    // The message must not be passed on to another server.
    func urlSession(_ s: URLSession, task: URLSessionTask, willPerformHTTPRedirection r: HTTPURLResponse, newRequest: URLRequest, completionHandler: @escaping (URLRequest?) -> Void) {
        completionHandler(nil)
    }

    private func send(_ server: String, _ path: String, json: [String: Any]? = nil) async throws -> Data {
        guard let url = URL(string: server + path) else { throw TabbatError("The server address is not valid.") }
        var req = URLRequest(url: url)
        if let json {
            req.httpMethod = "POST"
            req.setValue("application/json", forHTTPHeaderField: "content-type")
            req.httpBody = try JSONSerialization.data(withJSONObject: json)
        }
        let data: Data, res: URLResponse
        do { (data, res) = try await session.data(for: req) }
        catch { throw TabbatError("Cannot reach Tabbat. Check your internet and the server address in About.") }
        guard (res as? HTTPURLResponse)?.statusCode == 200 else {
            let said = (try? JSONSerialization.jsonObject(with: data) as? [String: Any])?["error"] as? String
            throw TabbatError(said.map { "\($0.prefix(1).uppercased())\($0.dropFirst())." } ?? "Tabbat could not answer. Try again.")
        }
        return data
    }

    private func decode<T: Decodable>(_ t: T.Type, _ d: Data) throws -> T {
        do { return try JSONDecoder().decode(t, from: d) } catch { throw TabbatError("Tabbat sent an answer this app cannot read.") }
    }

    func registryJSON() async throws -> String { String(decoding: try await send(Settings.server, "/api/registry"), as: UTF8.self) }

    func check(_ text: String, lang: Lang? = nil, again ticket: String?? = nil) async throws -> Checked {
        let server = Settings.server
        var json: [String: Any] = ["text": text]
        if let lang { json["lang"] = lang.rawValue }
        if let ticket {
            json["rerender"] = true
            if let ticket { json["ticket"] = ticket }
        }
        let r = try decode(VerifyResult.self, try await send(server, "/api/verify", json: json))
        if let t = r.ticket { Tickets.add(t) }
        return Checked(sent: text, result: r, proof: await prove(r, sent: text, server: server))
    }

    private func prove(_ r: VerifyResult, sent: String, server: String) async -> LocalProof {
        let cites = r.message != nil || r.current != nil || [.verified, .altered, .outdated].contains(r.outcome)
        guard cites else { return .notNeeded }
        do {
            let json = String(decoding: try await send(server, "/api/registry"), as: UTF8.self)
            let reg = try Registry(json: json, rules: PhoneRules())
            if reg.wrongKey { return reg.prove(r, sent: sent) }
            guard Pin.matches(reg, server: server) else { return .failed("The signed list was rewritten since this phone last saw it. See Registry.") }
            let p = reg.prove(r, sent: sent)
            if reg.ok { Pin.save(reg, server: server) }
            return p
        } catch { return .failed("The signed list could not be checked on this phone.") }
    }

    func ticket(_ code: String) async throws -> TicketResult {
        let c = code.trimmingCharacters(in: .whitespacesAndNewlines).uppercased()
        guard c.range(of: "^TQ-[0-9A-Z]{4}$", options: .regularExpression) != nil else { throw TabbatError("A ticket looks like TQ-4M9X.") }
        return try decode(TicketResult.self, try await send(Settings.server, "/api/ticket/\(c)"))
    }
}
