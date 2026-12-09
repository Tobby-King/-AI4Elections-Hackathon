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

/**
 * Runs phone-rules.js, the server's own text rules, inside the app.
 * One sandbox and isolate per process, used by one call at a time, and made again if it dies.
 */
class PhoneRules private constructor() {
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

    suspend fun harmlessCopy(signed: String, raw: String, code: String): Boolean =
        when (eval("String(harmlessCopy(${literal(signed)}, ${literal(raw)}, ${literal(code)}) === true)")) {
            "true" -> true
            "false" -> false
            else -> throw TabbatError("Phone check failed.")
        }

    suspend fun bareCode(raw: String): String? {
        val s = eval("(function () { var v = bareCode(${literal(raw)}); return typeof v === 'string' ? JSON.stringify(v) : 'null'; })()")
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

class Registry private constructor(val entries: List<Entry>, val problems: List<Problem>, private val rules: PhoneRules) {
    /** The list was started by another registry operator than the one this app was built for. */
    val wrongKey: Boolean get() = problems.any { it.text == WRONG_KEY }

    companion object {
        const val WRONG_KEY = "registry key is not the one built into this app"

        /** Same checks as verifyChain in src/lib/registry.ts, plus the built-in operator key. */
        suspend fun build(json: String, rules: PhoneRules, pinnedKey: String? = Pinning.operatorKey): Registry {
            val entries = rules.prepare(json)
            return Registry(entries, check(entries, Pinning.clean(pinnedKey)), rules)
        }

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
