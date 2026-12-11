package com.tenxbrains.tabbat

import android.content.Context
import androidx.concurrent.futures.await
import androidx.javascriptengine.IsolateTerminatedException
import androidx.javascriptengine.JavaScriptIsolate
import androidx.javascriptengine.JavaScriptSandbox
import androidx.javascriptengine.SandboxDeadException
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.serialization.Serializable
import kotlinx.serialization.builtins.ListSerializer
import kotlinx.serialization.builtins.serializer
import org.bouncycastle.crypto.params.Ed25519PublicKeyParameters
import org.bouncycastle.crypto.signers.Ed25519Signer
import java.security.MessageDigest
import java.time.Instant
import java.util.Base64

/** The server's text rules, as the phone runs them. PhoneRules is the real one; unit tests use a stand-in. */
interface TextRules {
    suspend fun harmlessCopy(signed: String, raw: String, code: String): Boolean
    suspend fun bareCode(raw: String): String?
    /** The cleaned text the server fingerprints (normalize in src/lib/normalize.ts). */
    suspend fun normalize(raw: String): String
    /** The first check code written in the text, as the server reads it. */
    suspend fun findCode(raw: String): String?
    /** Index of the closest cleaned text scoring at least [threshold], or null. */
    suspend fun nearest(query: String, list: List<String>, threshold: Double): Int?
    /** The words changed between a signed text and a received one. */
    suspend fun diffWords(signed: String, received: String): List<DiffOp>
}

/**
 * Runs phone-rules.js, the server's own text rules, inside the app.
 * One sandbox and isolate per process, used by one call at a time, and made again if it dies.
 */
class PhoneRules private constructor() : TextRules {
    companion object {
        private val shared = PhoneRules()
        private val mutex = Mutex()
        private var app: Context? = null
        private var sandbox: JavaScriptSandbox? = null
        private var isolate: JavaScriptIsolate? = null

        suspend fun get(context: Context = Settings.app): PhoneRules {
            mutex.withLock {
                app = context.applicationContext ?: context
                start()
            }
            return shared
        }

        /** Must hold the mutex. */
        private suspend fun start(): JavaScriptIsolate {
            isolate?.let { return it }
            val ctx = app ?: throw TabbatError("Phone rules could not start.")
            val code = try {
                ctx.assets.open("phone-rules.js").use { it.readBytes().toString(Charsets.UTF_8) }
            } catch (_: Exception) { throw TabbatError("Phone rules are missing.") }
            try {
                if (!JavaScriptSandbox.isSupported()) throw TabbatError("Phone rules could not start.")
                val s = JavaScriptSandbox.createConnectedInstanceAsync(ctx).await()
                sandbox = s
                val i = s.createIsolate()
                isolate = i
                i.evaluateJavaScriptAsync("$code\n;'ok'").await()
                return i
            } catch (e: CancellationException) {
                reset(); throw e
            } catch (_: Exception) {
                reset(); throw TabbatError("Phone rules could not start.")
            }
        }

        private fun reset() {
            runCatching { isolate?.close() }
            runCatching { sandbox?.close() }
            isolate = null
            sandbox = null
        }

        private suspend fun eval(expr: String): String = mutex.withLock {
            var tries = 0
            while (true) {
                val i = start()
                try {
                    return@withLock i.evaluateJavaScriptAsync(expr).await()
                } catch (e: CancellationException) {
                    reset(); throw e
                } catch (e: Exception) {
                    reset()
                    // A dead sandbox is made again once; a failure inside the rules is not retried.
                    val died = e is SandboxDeadException || e is IsolateTerminatedException
                    if (!died || ++tries > 1) throw TabbatError("Phone check failed.")
                }
            }
            @Suppress("UNREACHABLE_CODE")
            error("unreachable")
        }

        /** A JavaScript string literal for any text. Everything outside printable ASCII is escaped, so nothing is lost on the way in. */
        internal fun literal(s: String): String {
            val b = StringBuilder(s.length + 16).append('"')
            for (c in s) {
                when {
                    c == '"' -> b.append("\\\"")
                    c == '\\' -> b.append("\\\\")
                    c.code in 0x20..0x7e -> b.append(c)
                    else -> b.append("\\u").append(String.format("%04x", c.code))
                }
            }
            return b.append('"').toString()
        }

        private val entries = ListSerializer(Entry.serializer())
    }

    suspend fun prepare(json: String): List<Entry> {
        val s = eval("String(prepareRegistry(${literal(json)}))")
        return try { com.tenxbrains.tabbat.json.decodeFromString(entries, s) } catch (_: Exception) { throw TabbatError("Phone check failed.") }
    }

    override suspend fun harmlessCopy(signed: String, raw: String, code: String): Boolean =
        when (eval("String(harmlessCopy(${literal(signed)}, ${literal(raw)}, ${literal(code)}) === true)")) {
            "true" -> true
            "false" -> false
            else -> throw TabbatError("Phone check failed.")
        }

    override suspend fun bareCode(raw: String): String? = maybeString("bareCode(${literal(raw)})")

    override suspend fun findCode(raw: String): String? = maybeString("findCode(${literal(raw)})")

    override suspend fun normalize(raw: String): String =
        maybeString("normalizeText(${literal(raw)})") ?: throw TabbatError("Phone check failed.")

    override suspend fun nearest(query: String, list: List<String>, threshold: Double): Int? {
        val listJson = json.encodeToString(ListSerializer(String.serializer()), list)
        val i = eval("String(nearest(${literal(query)}, ${literal(listJson)}, $threshold))").toIntOrNull() ?: throw TabbatError("Phone check failed.")
        return i.takeIf { it in list.indices }
    }

    override suspend fun diffWords(signed: String, received: String): List<DiffOp> {
        val s = eval("String(diffWords(${literal(signed)}, ${literal(received)}))")
        return try { json.decodeFromString(ListSerializer(DiffOp.serializer()), s) } catch (_: Exception) { throw TabbatError("Phone check failed.") }
    }

    /** A JavaScript call that gives a string or null. */
    private suspend fun maybeString(call: String): String? {
        val s = eval("(function () { var v = $call; return typeof v === 'string' ? JSON.stringify(v) : 'null'; })()")
        if (s == "null") return null
        return try { json.decodeFromString(String.serializer(), s) } catch (_: Exception) { throw TabbatError("Phone check failed.") }
    }
}

@Serializable
data class Entry(
    val seq: Int, val ts: String, val type: String, val actor: String, val keyId: String,
    val prevHash: String, val sig: String, val hash: String, val bytes: String,
    val fields: Map<String, String>, val normalized: String? = null,
)

data class Problem(val seq: Int, val text: String)

/** What the phone thinks of a notice the server named. */
sealed interface LocalProof {
    data object Confirmed : LocalProof        // same words, signed, in force
    data object CodeOnly : LocalProof         // only a code was sent, so the words were not compared
    data object NoticeConfirmed : LocalProof  // the notice it was compared with is really signed
    data class Failed(val why: String) : LocalProof
    data object NotNeeded : LocalProof
}

/**
 * The registry operator's public key, built into the app from android/pinning.properties.
 * Only a public key is ever built in. With none, the app trusts the key the server sends.
 */
object Pinning {
    val operatorKey: String? get() = clean(BuildConfig.OPERATOR_KEY)
    fun clean(s: String?): String? = s?.trim()?.ifEmpty { null }
}

/**
 * The list replayed in order, keeping what messageStatus in src/lib/registry.ts needs (see buildIndex there).
 * An issuer can replace or withdraw only its own notices, and a replacement counts only from its start.
 */
class StatusIndex(entries: List<Entry>) {
    private val notices = HashMap<String, Entry>()                       // messageId -> latest notice signed with it
    private val revokedAt = HashMap<Int, String>()                       // notice seq -> when its own issuer withdrew it
    private val replacements = HashMap<String, MutableList<Entry>>()     // messageId -> same-issuer notices replacing it, oldest first
    private val keyStatus = HashMap<String, HashMap<String, String>>()   // issuerId -> keyId -> active, rotated or revoked
    private val keyRevokedAt = HashMap<String, String>()                 // keyId -> when it was revoked

    init {
        for (e in entries) {
            val f = e.fields
            when (e.type) {
                "issuer.register" -> f["issuerId"]?.let { iss -> keyStatus[iss] = HashMap<String, String>().apply { f["keyId"]?.let { put(it, "active") } } }
                "key.rotate" -> f["issuerId"]?.let { keyStatus[it] }?.let { keys ->
                    f["oldKeyId"]?.let { if (keys.containsKey(it)) keys[it] = "rotated" }
                    f["newKeyId"]?.let { keys.putIfAbsent(it, "active") }
                }
                "key.revoke" -> f["keyId"]?.let { id ->
                    f["issuerId"]?.let { keyStatus[it] }?.let { keys -> if (keys.containsKey(id)) keys[id] = "revoked" }
                    keyRevokedAt[id] = e.ts
                }
                "message.sign" -> f["messageId"]?.let { id ->
                    notices[id] = e
                    val target = f["supersedes"]
                    val old = target?.let { notices[it] }
                    if (target != null && old != null && old.actor == e.actor) replacements.getOrPut(target) { ArrayList() }.add(e)
                }
                "message.revoke" -> f["messageId"]?.let { notices[it] }?.let { m -> if (m.actor == e.actor) revokedAt[m.seq] = e.ts }
            }
        }
    }

    /** Before or at, as the server compares times. A time that does not read is never before. */
    private fun atOrBefore(a: String?, b: Instant): Boolean = a?.let { Dates.parse(it) }?.let { it <= b } ?: false

    /** The newest replacement that has taken effect. One withdrawn, or whose key was revoked, before its start never did. */
    fun replacedBy(m: Entry, now: Instant): Entry? = m.fields["messageId"]?.let { replacements[it] }?.lastOrNull { r ->
        val starts = Dates.parse(r.fields["validFrom"] ?: "")
        starts != null && starts <= now && !atOrBefore(revokedAt[r.seq], starts) && !atOrBefore(keyRevokedAt[r.keyId], starts)
    }

    /** Same order as messageStatus in src/lib/registry.ts. Dates that do not read count as expired. */
    fun status(m: Entry, now: Instant = Instant.now()): String {
        if (revokedAt.containsKey(m.seq)) return "revoked"
        // A notice signed with a key that was later revoked is treated as revoked: the key may be compromised.
        if (keyStatus[m.actor]?.get(m.keyId) == "revoked") return "revoked"
        if (replacedBy(m, now) != null) return "superseded"
        val until = Dates.parse(m.fields["validUntil"] ?: "")
        val from = Dates.parse(m.fields["validFrom"] ?: "")
        if (until == null || from == null) return "expired"
        if (until < now) return "expired"
        return if (from > now) "not-yet-valid" else "current"
    }
}

class Registry private constructor(
    /** The signed list exactly as the server sent it, so a verified copy can be saved and checked again. */
    val source: String,
    val entries: List<Entry>,
    val problems: List<Problem>,
    private val rules: TextRules,
) {
    /** The list was started by another registry operator than the one this app was built for. */
    val wrongKey: Boolean get() = problems.any { it.text == WRONG_KEY }

    companion object {
        const val WRONG_KEY = "registry key is not the one built into this app"

        /** Same checks as verifyChain in src/lib/registry.ts, plus the built-in operator key. */
        suspend fun build(json: String, rules: PhoneRules, pinnedKey: String? = Pinning.operatorKey): Registry {
            val entries = rules.prepare(json)
            return Registry(json, entries, check(entries, Pinning.clean(pinnedKey)), rules)
        }

        /** For tests on the computer, where phone-rules.js cannot run: entries already prepared, any text rules. */
        internal fun of(entries: List<Entry>, rules: TextRules, pinnedKey: String? = null, source: String = ""): Registry =
            Registry(source, entries, check(entries, Pinning.clean(pinnedKey)), rules)

        fun sha256(s: String): String =
            MessageDigest.getInstance("SHA-256").digest(s.toByteArray(Charsets.UTF_8)).joinToString("") { "%02x".format(it) }

        /** Two base64url public keys are the same 32 bytes. */
        fun sameKey(a: String, b: String): Boolean {
            val x = base64url(a) ?: return false
            val y = base64url(b) ?: return false
            return x.size == Ed25519PublicKeyParameters.KEY_SIZE && x.contentEquals(y)
        }

        private fun base64url(s: String): ByteArray? {
            var t = s.replace("-", "+").replace("_", "/")
            while (t.length % 4 != 0) t += "="
            return try { Base64.getDecoder().decode(t) } catch (_: Exception) { null }
        }

        fun signatureOK(key: String, text: String, sig: String): Boolean = try {
            val k = base64url(key)
            val s = base64url(sig)
            if (k == null || s == null || k.size != Ed25519PublicKeyParameters.KEY_SIZE || s.size != 64) false
            else Ed25519Signer().run {
                init(false, Ed25519PublicKeyParameters(k, 0))
                val m = text.toByteArray(Charsets.UTF_8)
                update(m, 0, m.size)
                verifySignature(s)
            }
        } catch (_: Exception) { false }

        private class Key(val pub: String, val owner: String, var revoked: Boolean = false)

        internal fun check(entries: List<Entry>, pinnedKey: String?): List<Problem> {
            val keys = HashMap<String, Key>()
            var operatorKey: String? = null
            var prev = "0".repeat(64)
            val out = ArrayList<Problem>()
            for ((i, e) in entries.withIndex()) {
                fun bad(s: String) { out.add(Problem(e.seq, s)) }
                val f = e.fields
                if (e.seq != i) bad("sequence gap")
                if (e.prevHash != prev) bad("link to previous entry broken")
                if (sha256("${e.bytes}.${e.sig}") != e.hash) bad("hash does not match contents")
                if (e.type == "registry.genesis") {
                    if (i == 0) {
                        operatorKey = e.keyId
                        keys[e.keyId] = Key(f["publicKey"] ?: "", "registry")
                    } else bad("registry start is not first")
                } else if (i == 0) bad("registry start is missing")
                // The first entry names the operator key, and every other key hangs off it.
                // A build with a key built in accepts only a list started by that key.
                if (i == 0 && pinnedKey != null && !(e.type == "registry.genesis" && sameKey(pinnedKey, f["publicKey"] ?: ""))) bad(WRONG_KEY)
                val k = keys[e.keyId]
                if (k != null) {
                    if (!signatureOK(k.pub, e.bytes, e.sig)) bad("signature invalid")
                    if (k.owner != e.actor) bad("key not owned by actor")
                    if (k.revoked) bad("signed with a revoked key")
                } else bad("unknown signing key")
                if (e.type in listOf("issuer.register", "key.rotate", "key.revoke") && e.keyId != operatorKey) bad("not signed by the registry operator")
                when (e.type) {
                    "issuer.register" -> f["keyId"]?.let { keys[it] = Key(f["publicKey"] ?: "", f["issuerId"] ?: "") }
                    "key.rotate" -> f["newKeyId"]?.let { keys[it] = Key(f["publicKey"] ?: "", f["issuerId"] ?: "") }
                    "key.revoke" -> f["keyId"]?.let { keys[it]?.revoked = true }
                    "message.sign" -> if (sha256(e.normalized ?: "") != f["fingerprint"]) bad("fingerprint does not match text")
                }
                prev = e.hash
            }
            return out
        }
    }

    val ok: Boolean get() = problems.isEmpty() && entries.isNotEmpty()
    val head: Entry? get() = entries.lastOrNull()
    val notices: List<Entry> get() = entries.filter { it.type == "message.sign" }

    /** The list replayed for notice status, as buildIndex does on the server. */
    private val statusIndex by lazy { StatusIndex(entries) }

    /** Same rules as messageStatus in src/lib/registry.ts. */
    fun status(m: Entry, now: Instant = Instant.now()): String = statusIndex.status(m, now)

    /** The newer notice that replaces this one, if one has taken effect. */
    fun replacedBy(m: Entry, now: Instant = Instant.now()): Entry? = statusIndex.replacedBy(m, now)

    /** The answer this list alone gives, with no server (see Offline). */
    suspend fun offlineAnswer(sent: String, now: Instant = Instant.now()): VerifyResult = Offline.answer(this, rules, sent, now)

    fun issuerName(id: String): String =
        entries.lastOrNull { it.type == "issuer.register" && it.fields["issuerId"] == id }?.fields?.get("name") ?: id

    /** The signed entry behind a notice, only if every shown detail is the signed one. */
    private fun signed(m: PublicMessage): Entry? = notices.firstOrNull {
        it.seq == m.seq && it.fields["messageId"] == m.messageId && it.fields["checkCode"] == m.checkCode && it.fields["text"] == m.text &&
            it.fields["title"] == m.title && it.fields["validFrom"] == m.validFrom && it.fields["validUntil"] == m.validUntil &&
            it.ts == m.signedAt && it.actor == m.issuer.id && issuerName(it.actor) == m.issuer.name
    }

    suspend fun prove(r: VerifyResult, sent: String, now: Instant = Instant.now()): LocalProof {
        val shown = listOfNotNull(r.message, r.current)
        if (shown.isEmpty()) {
            return if (r.outcome == Outcome.VERIFIED || r.outcome == Outcome.ALTERED || r.outcome == Outcome.OUTDATED)
                LocalProof.Failed("The server named no signed notice.") else LocalProof.NotNeeded
        }
        if (wrongKey) return LocalProof.Failed("This server's signed list is not from the registry this app was built for.")
        if (!ok) return LocalProof.Failed("The signed list did not pass the check on this phone.")
        for (m in shown) if (signed(m) == null) return LocalProof.Failed("The notice shown is not in the signed list.")
        if (r.outcome != Outcome.VERIFIED) return LocalProof.NoticeConfirmed
        val m = r.message ?: return LocalProof.Failed("The server named no signed notice.")
        val e = signed(m) ?: return LocalProof.Failed("The server named no signed notice.")
        if (status(e, now) != "current") return LocalProof.Failed("The signed list says this notice is not in force.")
        return try {
            val code = rules.bareCode(sent)
            if (code != null) {
                if (code == m.checkCode) LocalProof.CodeOnly else LocalProof.Failed("The code belongs to another notice.")
            } else if (rules.harmlessCopy(m.text, sent, m.checkCode)) LocalProof.Confirmed
            else LocalProof.Failed("The words differ from the signed notice.")
        } catch (e: CancellationException) {
            throw e
        } catch (_: Exception) {
            LocalProof.Failed("The phone could not compare the words.")
        }
    }
}

/**
 * Answers from the signed list alone, with no server: for a phone with no connection.
 * It runs the server's first layer only: check codes, exact copies (with harmless changes) and altered copies,
 * with the same text rules. It cannot find fact-checks or send a message to fact-checkers. Answers are in English.
 * The caller proves the answer with prove(), exactly as it proves a server's answer.
 */
object Offline {
    const val DISCLAIMER = "Checked on this phone against a saved copy of the signed list, with no connection. Fact-checks and review by people need a connection. Demo with invented data. Not INEC."
    /** ALTERED_THRESHOLD in src/lib/tabbat.ts. A message carrying a notice's code needs less, as on the server. */
    private const val ALTERED = 0.5
    private const val ALTERED_WITH_CODE = 0.25
    private const val LIMITS = "Offline, the phone can only find signed notices and their codes. It cannot look up fact-checks or send this to fact-checkers. That does not make the message false. Check again when you are online."

    suspend fun answer(reg: Registry, rules: TextRules, sent: String, now: Instant = Instant.now()): VerifyResult {
        val trace = ArrayList<VerifyResult.Step>()
        fun step(s: String, r: String) { trace.add(VerifyResult.Step(1, s, r)) }
        fun preferCurrent(es: List<Entry>): Entry? = es.lastOrNull { reg.status(it, now) == "current" } ?: es.lastOrNull()
        fun byCode(code: String): Entry? = preferCurrent(reg.notices.filter { it.fields["checkCode"] == code })
        fun pub(e: Entry): PublicMessage {
            val name = reg.issuerName(e.actor)
            val short = reg.entries.lastOrNull { it.type == "issuer.register" && it.fields["issuerId"] == e.actor }?.fields?.get("shortName") ?: name
            return PublicMessage(
                messageId = e.fields["messageId"] ?: "", checkCode = e.fields["checkCode"] ?: "", issuer = PublicIssuer(e.actor, name, short),
                title = e.fields["title"] ?: "", text = e.fields["text"] ?: "", validFrom = e.fields["validFrom"] ?: "",
                validUntil = e.fields["validUntil"] ?: "", signedAt = e.ts, status = reg.status(e, now), seq = e.seq,
            )
        }
        fun answer(
            outcome: Outcome, headline: String, body: String, code: String? = null, message: PublicMessage? = null,
            current: PublicMessage? = null, reason: String? = null, diff: List<DiffOp>? = null,
        ) = VerifyResult(
            outcome = outcome, lang = Lang.EN, detected = VerifyResult.Detected(Lang.EN, certain = false, chosen = false),
            headline = headline, body = body, checkCode = code ?: message?.checkCode, message = message, current = current,
            outdatedReason = reason, diff = diff, trace = trace.toList(), disclaimer = DISCLAIMER,
        )
        /** Official, outdated or withdrawn, for a notice the message really is (or whose code was sent). */
        fun proven(e: Entry): VerifyResult {
            val m = pub(e)
            val who = m.issuer.name
            return when (m.status) {
                "current" -> answer(Outcome.VERIFIED, "Official", "This is the signed wording of a notice from $who, and it is in force.", message = m)
                "revoked" -> answer(Outcome.OUTDATED, "Withdrawn", "$who signed this notice, then withdrew it.", message = m, reason = "revoked")
                "superseded" -> answer(Outcome.OUTDATED, "Outdated", "$who has replaced this notice with a newer one.", message = m,
                    current = reg.replacedBy(e, now)?.let { pub(it) }, reason = "superseded")
                "not-yet-valid" -> answer(Outcome.OUTDATED, "Not yet valid", "$who signed this notice, but it does not start until ${Dates.show(m.validFrom)}.", message = m, reason = "not-yet-valid")
                else -> answer(Outcome.OUTDATED, "Outdated", "$who signed this notice, but it ended on ${Dates.show(m.validUntil)}.", message = m, reason = "expired")
            }
        }

        rules.bareCode(sent)?.let { code ->
            val e = byCode(code)
            step("Check code", if (e == null) "$code is not in the saved list" else "$code found in the saved list")
            return if (e == null) answer(Outcome.UNVERIFIED, "No match", "No signed notice in the list saved on this phone has the code $code. $LIMITS", code = code)
            else proven(e)
        }

        val norm = rules.normalize(sent)
        val fp = Registry.sha256(norm)
        val found = if (norm.isEmpty()) emptyList() else reg.notices.filter { it.fields["fingerprint"] == fp }
        val exact = preferCurrent(found.filter { rules.harmlessCopy(it.fields["text"] ?: "", sent, it.fields["checkCode"] ?: "") })
        step("Exact wording", exact?.let { "same as ${it.fields["checkCode"]}" }
            ?: found.firstOrNull()?.let { "nearly the same as ${it.fields["checkCode"]}" } ?: "no signed notice has these words")
        if (exact != null) return proven(exact)

        val all = reg.notices
        val near = if (norm.isEmpty()) null else rules.nearest(norm, all.map { it.normalized ?: "" }, ALTERED)?.let { all[it] }
        val codeNear = if (norm.isEmpty()) null else rules.findCode(sent)?.let { byCode(it) }
            ?.takeIf { rules.nearest(norm, listOf(it.normalized ?: ""), ALTERED_WITH_CODE) != null }
        step("Nearly the same", near?.let { "close to ${it.fields["checkCode"]}" } ?: "no signed notice is close")
        val closest = found.firstOrNull() ?: near ?: codeNear
        if (closest != null) {
            val e = preferCurrent(reg.notices.filter { it.fields["fingerprint"] == closest.fields["fingerprint"] }) ?: closest
            val m = pub(e)
            step("Altered copy", "${m.checkCode}, but the wording differs")
            val cur = if (m.status == "current") null else reg.replacedBy(e, now)?.let { pub(it) }
            return answer(Outcome.ALTERED, "Altered", "This is not the signed wording of the notice from ${m.issuer.name}. Compare it with the signed notice below.",
                message = m, current = cur, diff = rules.diffWords(m.text, sent))
        }
        step("Saved list", "no signed notice found")
        return answer(Outcome.UNVERIFIED, "No match", "This message is not in the signed list saved on this phone. $LIMITS")
    }
}
