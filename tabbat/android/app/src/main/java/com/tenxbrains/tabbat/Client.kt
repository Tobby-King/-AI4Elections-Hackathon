package com.tenxbrains.tabbat

import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.put
import java.net.HttpURLConnection
import java.net.URL
import java.time.Instant

/** [savedAt] is set when the answer came from the signed list saved on this phone, because the server could not be reached. */
data class Checked(val sent: String, val result: VerifyResult, val proof: LocalProof, val savedAt: Instant? = null) {
    val stale: Boolean get() = savedAt?.let { SavedList.isStale(it) } ?: false
}

/** The server could not be reached at all (no answer, not an error answer). */
class Unreachable : Exception("Cannot reach Tabbat. Check your internet and the server address in About.")

object Client {
    private const val TIMEOUT_MS = 15_000

    private suspend fun send(server: String, path: String, body: JsonObject? = null): ByteArray = withContext(Dispatchers.IO) {
        // Android allows plain http anywhere (see network_security_config.xml), so the address rules are enforced here too.
        val base = Settings.clean(server) ?: throw TabbatError("The server address is not valid.")
        val conn = try {
            URL(base + path).openConnection() as? HttpURLConnection
        } catch (_: Exception) { null } ?: throw TabbatError("The server address is not valid.")
        val status: Int
        val data: ByteArray
        try {
            conn.connectTimeout = TIMEOUT_MS
            conn.readTimeout = TIMEOUT_MS
            // The message must not be passed on to another server.
            conn.instanceFollowRedirects = false
            conn.useCaches = false
            conn.setRequestProperty("Accept", "application/json")
            if (body != null) {
                conn.requestMethod = "POST"
                conn.doOutput = true
                conn.setRequestProperty("content-type", "application/json")
                val bytes = body.toString().toByteArray(Charsets.UTF_8)
                conn.setFixedLengthStreamingMode(bytes.size)
                conn.outputStream.use { it.write(bytes) }
            }
            status = conn.responseCode
            val stream = if (status >= 400) conn.errorStream else conn.inputStream
            data = stream?.use { it.readBytes() } ?: ByteArray(0)
        } catch (e: CancellationException) {
            throw e
        } catch (_: Exception) {
            throw Unreachable()
        } finally {
            conn.disconnect()
        }
        if (status != 200) {
            val said = try {
                (json.parseToJsonElement(data.toString(Charsets.UTF_8)).jsonObject["error"] as? JsonPrimitive)?.takeIf { it.isString }?.content
            } catch (_: Exception) { null }
            throw TabbatError(said?.let { capitalised(it) + "." } ?: "Tabbat could not answer. Try again.")
        }
        data
    }

    private fun capitalised(s: String): String {
        if (s.isEmpty()) return s
        val end = s.offsetByCodePoints(0, 1)
        return s.substring(0, end).uppercase() + s.substring(end)
    }

    private inline fun <reified T> decode(d: ByteArray): T =
        try { json.decodeFromString<T>(d.toString(Charsets.UTF_8)) } catch (_: Exception) { throw TabbatError("Tabbat sent an answer this app cannot read.") }

    suspend fun registryJSON(): String = send(Settings.server, "/api/registry").toString(Charsets.UTF_8)

    /** rerender = true asks for the same answer again (in another language, or for the same ticket). */
    suspend fun check(text: String, lang: Lang? = null, rerender: Boolean = false, ticket: String? = null): Checked {
        val server = Settings.server
        val body = buildJsonObject {
            put("text", text)
            if (lang != null) put("lang", lang.code)
            if (rerender) {
                put("rerender", true)
                if (ticket != null) put("ticket", ticket)
            }
        }
        val data = try { send(server, "/api/verify", body) } catch (_: Unreachable) { return offline(text, server) }
        val r = decode<VerifyResult>(data)
        r.ticket?.let { Tickets.add(it) }
        return Checked(text, r, prove(r, text, server))
    }

    /** No connection: answer from the signed list saved on this phone, checked again before use. */
    suspend fun offline(text: String, server: String, now: Instant = Instant.now()): Checked {
        val copy = SavedList.load(server) ?: throw TabbatError(
            "Cannot reach Tabbat, and this phone has no saved signed list for this server yet. Open the app once while online, then it can check messages with no connection."
        )
        return try {
            val r = copy.registry.offlineAnswer(text, now)
            Checked(text, r, copy.registry.prove(r, text, now), copy.savedAt)
        } catch (e: CancellationException) {
            throw e
        } catch (_: Exception) {
            throw TabbatError("The phone could not check this message against its saved signed list.")
        }
    }

    private suspend fun prove(r: VerifyResult, sent: String, server: String): LocalProof {
        val cites = r.message != null || r.current != null || r.outcome in listOf(Outcome.VERIFIED, Outcome.ALTERED, Outcome.OUTDATED)
        if (!cites) return LocalProof.NotNeeded
        return try {
            val json = send(server, "/api/registry").toString(Charsets.UTF_8)
            val reg = Registry.build(json, PhoneRules.get())
            if (reg.wrongKey) return reg.prove(r, sent)
            if (!Pin.matches(reg, server)) return LocalProof.Failed("The signed list was rewritten since this phone last saw it. See Registry.")
            val p = reg.prove(r, sent)
            if (reg.ok) { Pin.save(reg, server); SavedList.keep(reg, server) }
            p
        } catch (e: CancellationException) {
            throw e
        } catch (_: Exception) {
            LocalProof.Failed("The signed list could not be checked on this phone.")
        }
    }

    suspend fun ticket(code: String): TicketResult {
        val c = code.trim().uppercase()
        if (!Regex("^TQ-[0-9A-Z]{4}$").matches(c)) throw TabbatError("A ticket looks like TQ-4M9X.")
        return decode(send(Settings.server, "/api/ticket/$c"))
    }
}
