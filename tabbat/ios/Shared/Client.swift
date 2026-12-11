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
    /// Also deletes the saved copy, so the phone trusts nothing it kept from this server.
    static func forget(server: String) {
        Settings.store.removeObject(forKey: key(server))
        SavedList.forget(server: server)
    }
}

/// The last signed list that passed every check on this phone, kept so messages can be checked with no connection.
/// Only a list that passed the full check (built-in key, signatures, hash chain, and the newest entry seen before)
/// is saved. On reading it back, every check runs again; a copy that fails is ignored and deleted.
enum SavedList {
    /// Older than this, answers warn that newer notices or withdrawals may be missing.
    static let maxAge: TimeInterval = 7 * 24 * 3600

    struct Copy {
        let registry: Registry
        let savedAt: Date
    }

    private struct File: Codable {
        let server: String
        let savedAt: String
        let registry: String
    }

    /// In the app group, so the share sheet can use it too.
    static var folder: URL {
        let base = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: Settings.group)
            ?? FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
        return base.appendingPathComponent("signed-lists", isDirectory: true)
    }

    private static func url(_ server: String, in dir: URL) -> URL {
        dir.appendingPathComponent(String(Registry.sha256(server).prefix(24)) + ".json")
    }

    /// Saves the list only if it passed every check. Returns whether it was saved.
    @discardableResult
    static func keep(_ reg: Registry, server: String, at: Date = Date(), in dir: URL = folder) -> Bool {
        guard reg.ok, !reg.wrongKey, Pin.matches(reg, server: server) else { return false }
        let f = File(server: server, savedAt: ISO8601DateFormatter().string(from: at), registry: reg.source)
        do {
            try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
            try JSONEncoder().encode(f).write(to: url(server, in: dir), options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
            return true
        } catch { return false }
    }

    /// The saved copy for this server, checked again from the start, or nil.
    static func load(server: String, rules: PhoneRules, pinnedKey: String? = Pinning.operatorKey, in dir: URL = folder) -> Copy? {
        let u = url(server, in: dir)
        guard let data = try? Data(contentsOf: u) else { return nil }
        guard let f = try? JSONDecoder().decode(File.self, from: data), f.server == server, let at = Dates.parse(f.savedAt),
              let reg = try? Registry(json: f.registry, rules: rules, pinnedKey: pinnedKey),
              reg.ok, !reg.wrongKey, Pin.matches(reg, server: server) else {
            try? FileManager.default.removeItem(at: u)
            return nil
        }
        return Copy(registry: reg, savedAt: at)
    }

    static func forget(server: String, in dir: URL = folder) { try? FileManager.default.removeItem(at: url(server, in: dir)) }

    static func isStale(_ savedAt: Date, now: Date = Date()) -> Bool { now.timeIntervalSince(savedAt) > maxAge }

    /// "11 Dec, 14:02", in Nigerian time like every other date in the app.
    static func show(_ d: Date) -> String {
        let f = DateFormatter()
        f.locale = Locale(identifier: "en_NG")
        f.timeZone = TimeZone(identifier: "Africa/Lagos")
        f.dateFormat = "d MMM, HH:mm"
        return f.string(from: d)
    }

    /// Whole days, for the warning on an old copy.
    static func days(_ savedAt: Date, now: Date = Date()) -> Int { max(0, Int(now.timeIntervalSince(savedAt) / 86400)) }
}

struct Checked {
    let sent: String
    let result: VerifyResult
    let proof: LocalProof
    /// Set when the answer came from the saved signed list because the server could not be reached.
    var savedAt: Date? = nil

    var stale: Bool { savedAt.map { SavedList.isStale($0) } ?? false }
}

/// The server could not be reached at all (no answer, not an error answer).
struct Unreachable: LocalizedError {
    var errorDescription: String? { "Cannot reach Tabbat. Check your internet and the server address in About." }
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
        catch { throw Unreachable() }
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
        let data: Data
        do { data = try await send(server, "/api/verify", json: json) }
        catch is Unreachable { return try offline(text, server: server) }
        let r = try decode(VerifyResult.self, data)
        if let t = r.ticket { Tickets.add(t) }
        return Checked(sent: text, result: r, proof: await prove(r, sent: text, server: server))
    }

    /// No connection: answer from the signed list saved on this phone, checked again before use.
    func offline(_ text: String, server: String, now: Date = Date()) throws -> Checked {
        guard let rules = try? PhoneRules(), let copy = SavedList.load(server: server, rules: rules) else {
            throw TabbatError("Cannot reach Tabbat, and this phone has no saved signed list for this server yet. Open the app once while online, then it can check messages with no connection.")
        }
        do {
            let r = try copy.registry.offlineAnswer(text, now: now)
            return Checked(sent: text, result: r, proof: copy.registry.prove(r, sent: text, now: now), savedAt: copy.savedAt)
        } catch { throw TabbatError("The phone could not check this message against its saved signed list.") }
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
            if reg.ok { Pin.save(reg, server: server); SavedList.keep(reg, server: server) }
            return p
        } catch { return .failed("The signed list could not be checked on this phone.") }
    }

    func ticket(_ code: String) async throws -> TicketResult {
        let c = code.trimmingCharacters(in: .whitespacesAndNewlines).uppercased()
        guard c.range(of: "^TQ-[0-9A-Z]{4}$", options: .regularExpression) != nil else { throw TabbatError("A ticket looks like TQ-4M9X.") }
        return try decode(TicketResult.self, try await send(Settings.server, "/api/ticket/\(c)"))
    }
}
