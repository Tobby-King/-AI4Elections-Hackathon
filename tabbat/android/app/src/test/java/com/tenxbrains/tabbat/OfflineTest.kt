package com.tenxbrains.tabbat

import kotlinx.coroutines.runBlocking
import kotlinx.serialization.builtins.ListSerializer
import org.bouncycastle.crypto.params.Ed25519PrivateKeyParameters
import org.bouncycastle.crypto.signers.Ed25519Signer
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File
import java.nio.file.Files
import java.security.SecureRandom
import java.time.Duration
import java.time.Instant
import java.util.Base64

/**
 * Checking with no connection, and the saved copy, on the JVM. phone-rules.js cannot run here, so simple stand-in
 * text rules are used; the device tests (RegistryTest) run the same answers with the real rules.
 */
class OfflineTest {
    private class Signer {
        val key = Ed25519PrivateKeyParameters(SecureRandom())
        val pub: String = Base64.getUrlEncoder().withoutPadding().encodeToString(key.generatePublicKey().encoded)
        fun sign(s: String): String = Base64.getUrlEncoder().withoutPadding().encodeToString(Ed25519Signer().run {
            init(true, key)
            val m = s.toByteArray(Charsets.UTF_8)
            update(m, 0, m.size)
            generateSignature()
        })
    }

    /** Stand-in rules: lower case and single spaces; "harmless" means the same after that. */
    private object Rules : TextRules {
        private val code = Regex("TB-[0-9A-Z]{4}")
        override suspend fun normalize(raw: String) = raw.lowercase().replace(Regex("\\s+"), " ").trim()
        override suspend fun harmlessCopy(signed: String, raw: String, code: String) = normalize(signed) == normalize(raw)
        override suspend fun bareCode(raw: String) = raw.trim().takeIf { code.matches(it) }
        override suspend fun findCode(raw: String) = code.find(raw)?.value
        override suspend fun nearest(query: String, list: List<String>, threshold: Double): Int? {
            val q = query.split(" ").toSet()
            return list.indices.map { i -> val w = list[i].split(" ").toSet(); i to (q intersect w).size.toDouble() / (q union w).size }
                .filter { it.second >= threshold }.maxByOrNull { it.second }?.first
        }
        override suspend fun diffWords(signed: String, received: String) = listOf(DiffOp("removed", signed), DiffOp("added", received))
    }

    private val operator = Signer()
    private val issuer = Signer()
    private val now = Instant.parse("2026-12-05T12:00:00Z")

    private fun MutableList<Entry>.add(type: String, actor: String, keyId: String, by: Signer, fields: Map<String, String>, normalized: String? = null) {
        val seq = size
        val prev = lastOrNull()?.hash ?: "0".repeat(64)
        val bytes = """{"seq":$seq,"type":"$type","actor":"$actor","keyId":"$keyId","fields":"${fields.hashCode()}","prevHash":"$prev"}"""
        val sig = by.sign(bytes)
        add(Entry(seq, "2026-12-01T00:00:00Z", type, actor, keyId, prev, sig, Registry.sha256("$bytes.$sig"), bytes, fields, normalized))
    }

    private fun MutableList<Entry>.notice(id: String, code: String, title: String, text: String, extra: Map<String, String> = emptyMap()) {
        val n = text.lowercase()
        add("message.sign", "inec", "k_inec", issuer, mapOf(
            "messageId" to id, "checkCode" to code, "title" to title, "text" to text, "fingerprint" to Registry.sha256(n),
            "validFrom" to "2026-11-01T00:00:00Z", "validUntil" to "2027-03-01T00:00:00Z",
        ) + extra, n)
    }

    private val polls = "Polls open at 8am on 20 February 2027 across the country"

    private fun chain(): List<Entry> = mutableListOf<Entry>().apply {
        add("registry.genesis", "registry", "k_op", operator, mapOf("publicKey" to operator.pub))
        add("issuer.register", "registry", "k_op", operator, mapOf("issuerId" to "inec", "name" to "INEC HQ (demo)", "shortName" to "INEC", "keyId" to "k_inec", "publicKey" to issuer.pub))
        notice("m1", "TB-AB12", "Polls", polls)
        notice("m2", "TB-CD34", "Debate", "The debate is at the town hall on Friday evening")
        add("message.revoke", "inec", "k_inec", issuer, mapOf("messageId" to "m2"))
        notice("m3", "TB-EF56", "PVC", "Collect your voter card at the ward office until Friday")
        notice("m4", "TB-GH78", "PVC extended", "Collect your voter card at the ward office until next month", mapOf("supersedes" to "m3"))
    }

    private val entryList = ListSerializer(Entry.serializer())
    private fun source(es: List<Entry>) = json.encodeToString(entryList, es)
    private fun registry(es: List<Entry> = chain()) = Registry.of(es, Rules, operator.pub, source(es))
    private val verify: suspend (String) -> Registry = { Registry.of(json.decodeFromString(entryList, it), Rules, operator.pub, it) }

    private fun offline(sent: String): Pair<VerifyResult, LocalProof> = runBlocking {
        val reg = registry()
        val r = reg.offlineAnswer(sent, now)
        r to reg.prove(r, sent, now)
    }

    @Test fun exactCopyIsOfficialAndProved() {
        val (r, p) = offline("  ${polls.uppercase()} ")
        assertEquals(Outcome.VERIFIED, r.outcome)
        assertEquals(LocalProof.Confirmed, p)
        assertEquals("INEC", r.message?.issuer?.shortName)
        assertEquals(Offline.DISCLAIMER, r.disclaimer)
    }

    @Test fun editIsAlteredNotOfficial() {
        val (r, p) = offline(polls.replace("20 February", "27 February"))
        assertEquals(Outcome.ALTERED, r.outcome)
        assertEquals(LocalProof.NoticeConfirmed, p)
        assertEquals("TB-AB12", r.message?.checkCode)
        assertNotNull(r.diff)
    }

    @Test fun codeAloneIsNotConfirmed() {
        val (r, p) = offline("TB-AB12")
        assertEquals(Outcome.VERIFIED, r.outcome)
        assertEquals(LocalProof.CodeOnly, p)
        val (u, q) = offline("TB-ZZ99")
        assertEquals(Outcome.UNVERIFIED, u.outcome)
        assertEquals(LocalProof.NotNeeded, q)
    }

    @Test fun withdrawnAndReplacedNoticesAreNotOfficial() {
        val (r, p) = offline("The debate is at the town hall on Friday evening")
        assertEquals(Outcome.OUTDATED, r.outcome); assertEquals("revoked", r.outdatedReason); assertEquals(LocalProof.NoticeConfirmed, p)
        assertEquals("Withdrawn", BigWords.word(r))
        val (s, q) = offline("Collect your voter card at the ward office until Friday")
        assertEquals(Outcome.OUTDATED, s.outcome); assertEquals("superseded", s.outdatedReason); assertEquals(LocalProof.NoticeConfirmed, q)
        assertEquals("PVC extended", s.current?.title)
    }

    @Test fun unknownMessageIsNoMatch() {
        val (r, p) = offline("Voting moved to Monday, send your BVN")
        assertEquals(Outcome.UNVERIFIED, r.outcome); assertNull(r.ticket); assertEquals(LocalProof.NotNeeded, p)
        assertEquals("No match", BigWords.word(r))
        assertTrue(r.body.contains("does not make the message false"))
    }

    private fun tempDir(): File = Files.createTempDirectory("saved").toFile()

    @Test fun savedCopyIsCheckedAgainWhenRead() = runBlocking {
        val dir = tempDir()
        val at = Instant.parse("2026-12-11T13:02:00Z")
        assertTrue(SavedList.keep(registry(), "s1", at, dir) { true })
        val copy = SavedList.load("s1", dir, verify) { true }
        assertNotNull(copy)
        assertEquals(at, copy!!.savedAt)
        assertTrue(copy.registry.ok)
        assertEquals("11 Dec, 14:02", SavedList.show(at))
        // Another server's copy is never used, and a copy older than the newest entry seen is refused.
        assertNull(SavedList.load("s2", dir, verify) { true })
        assertNull(SavedList.load("s1", dir, verify) { false })
        dir.deleteRecursively(); Unit
    }

    @Test fun uncheckedListIsNeverSaved() {
        val dir = tempDir()
        val es = chain().toMutableList()
        es[2] = es[2].copy(bytes = es[2].bytes.replace("message.sign", "message.sigN"))
        val bad = registry(es)
        assertFalse(bad.ok)
        assertFalse(SavedList.keep(bad, "s1", Instant.now(), dir) { true })
        // A list from another registry key is not saved either.
        assertFalse(SavedList.keep(Registry.of(chain(), Rules, Signer().pub), "s1", Instant.now(), dir) { true })
        assertFalse(SavedList.keep(registry(), "s1", Instant.now(), dir) { false })
        assertTrue(dir.listFiles().isNullOrEmpty())
        dir.deleteRecursively()
    }

    @Test fun editedSavedCopyIsRejectedAndDeleted() = runBlocking {
        val dir = tempDir()
        assertTrue(SavedList.keep(registry(), "s1", Instant.now(), dir) { true })
        val f = dir.listFiles()!!.single()
        val raw = f.readText()
        val saved = json.decodeFromString(entryList, json.parseToJsonElement(raw).let { (it as kotlinx.serialization.json.JsonObject)["registry"]!!.let { r -> (r as kotlinx.serialization.json.JsonPrimitive).content } })
        assertTrue(raw.contains(saved[2].sig))
        f.writeText(raw.replace(saved[2].sig, saved[2].sig.reversed()))
        assertNull(SavedList.load("s1", dir, verify) { true })
        assertFalse(f.exists())
        dir.deleteRecursively(); Unit
    }

    @Test fun oldCopyWarns() {
        val at = Instant.parse("2026-12-01T12:00:00Z")
        assertFalse(SavedList.isStale(at, at + Duration.ofDays(6)))
        assertTrue(SavedList.isStale(at, at + Duration.ofDays(8)))
        assertEquals(8, SavedList.days(at, at + Duration.ofDays(8).plusMinutes(1)))
        val r = runBlocking { registry().offlineAnswer("nothing", now) }
        val fresh = Checked("x", r, LocalProof.NotNeeded, Instant.now())
        assertFalse(fresh.stale); assertTrue(fresh.spoken().contains("No connection. Checked against the signed list saved on"))
        val old = Checked("x", r, LocalProof.NotNeeded, Instant.now() - Duration.ofDays(9))
        assertTrue(old.stale); assertTrue(old.spoken().contains("9 days old"))
        assertFalse(Checked("x", r, LocalProof.NotNeeded).spoken().contains("No connection"))
    }
}
