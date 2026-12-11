package com.tenxbrains.tabbat

import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import java.time.Instant
import java.util.UUID

/** registry.json is the public registry of a freshly seeded demo server. It holds no private keys. */
@RunWith(AndroidJUnit4::class)
class RegistryTest {
    private val now = Instant.parse("2026-12-03T12:00:00Z")
    private lateinit var rules: PhoneRules
    private lateinit var text: String
    private lateinit var reg: Registry
    private lateinit var notice: Entry

    @Before fun setUp() = runBlocking {
        val inst = InstrumentationRegistry.getInstrumentation()
        Settings.init(inst.targetContext)
        rules = PhoneRules.get(inst.targetContext)
        text = inst.context.assets.open("registry.json").use { it.readBytes().toString(Charsets.UTF_8) }
        reg = Registry.build(text, rules)
        notice = reg.notices.first { it.fields["title"] == "Date of the 2027 general elections" }
    }

    private fun pub(e: Entry, text: String? = null, issuer: String? = null) = PublicMessage(
        messageId = e.fields["messageId"]!!, checkCode = e.fields["checkCode"]!!,
        issuer = PublicIssuer(id = e.actor, name = issuer ?: reg.issuerName(e.actor), shortName = ""),
        title = e.fields["title"]!!, text = text ?: e.fields["text"]!!, validFrom = e.fields["validFrom"]!!,
        validUntil = e.fields["validUntil"]!!, signedAt = e.ts, status = "current", seq = e.seq,
    )

    private fun result(m: PublicMessage?, o: Outcome = Outcome.VERIFIED) = VerifyResult(
        outcome = o, lang = Lang.EN, detected = VerifyResult.Detected(Lang.EN, certain = true, chosen = false), headline = "", body = "",
        checkCode = null, message = m, current = null, outdatedReason = null, diff = null, factCheck = null, ticket = null,
        claimedIssuer = null, trace = emptyList(), disclaimer = "",
    )

    private fun failed(p: LocalProof) = p is LocalProof.Failed

    @Test fun serverChainPasses() {
        assertEquals(emptyList<Problem>(), reg.problems)
        assertEquals(15, reg.entries.size)
        assertTrue(reg.ok)
    }

    @Test fun everyKindOfTamperingIsCaught() = runBlocking {
        for ((a, b) in listOf(
            "20 February 2027" to "27 February 2027",
            "INEC Headquarters" to "INEC Headquarter5",
            notice.sig to notice.sig.reversed(),
            notice.prevHash to "a".repeat(64),
        )) {
            assertTrue(a, text.contains(a))
            assertFalse(a, Registry.build(text.replace(a, b), rules).ok)
        }
    }

    @Test fun droppedEntryIsCaught() = runBlocking {
        val o = json.parseToJsonElement(text).jsonObject
        val e = o["entries"]!!.jsonArray.toMutableList()
        e.removeAt(9)
        val dropped = JsonObject(o + ("entries" to JsonArray(e)))
        assertFalse(Registry.build(dropped.toString(), rules).ok)
    }

    @Test fun emptyListIsNotOK() = runBlocking { assertFalse(Registry.build("{\"entries\":[]}", rules).ok) }

    @Test fun genuineForwardIsConfirmed() = runBlocking {
        val t = notice.fields["text"]!!
        val sent = "Forwarded\n🇳🇬 *${t.replace("Saturday, 20 February 2027", "Saturday, 20/02/2027")}*\n\nCheck: ${notice.fields["checkCode"]!!}"
        assertEquals(LocalProof.Confirmed, reg.prove(result(pub(notice)), sent, now))
    }

    @Test fun serverCannotCallAnEditOfficial() = runBlocking {
        val sent = notice.fields["text"]!!.replace("20 February", "27 February")
        assertTrue(failed(reg.prove(result(pub(notice)), sent, now)))
    }

    @Test fun serverCannotInventANoticeOrIssuer() = runBlocking {
        assertTrue(failed(reg.prove(result(pub(notice, text = "Voting is cancelled")), "Voting is cancelled", now)))
        assertTrue(failed(reg.prove(result(pub(notice, issuer = "Somebody Else")), notice.fields["text"]!!, now)))
        assertTrue(failed(reg.prove(result(null), "x", now)))
    }

    @Test fun oldOrWithdrawnNoticeIsNeverOfficial() = runBlocking {
        var tried = 0
        for (e in reg.notices) {
            if (reg.status(e, now) == "current") continue
            tried += 1
            assertTrue(e.fields["title"]!!, failed(reg.prove(result(pub(e)), e.fields["text"]!!, now)))
        }
        assertTrue("tried $tried", tried >= 2)
    }

    @Test fun codeAloneIsNotCalledConfirmed() = runBlocking {
        assertEquals(LocalProof.CodeOnly, reg.prove(result(pub(notice)), notice.fields["checkCode"]!!, now))
        assertTrue(failed(reg.prove(result(pub(notice)), "TB-ZZZZ", now)))
    }

    @Test fun alteredAnswerShowsOnlySignedNotice() = runBlocking {
        assertEquals(LocalProof.NoticeConfirmed, reg.prove(result(pub(notice), Outcome.ALTERED), "x", now))
        assertTrue(failed(reg.prove(result(pub(notice, text = "fake"), Outcome.ALTERED), "x", now)))
    }

    @Test fun rewrittenListIsNoticed() = runBlocking {
        val s = "test-${UUID.randomUUID()}"
        try {
            assertTrue(Pin.matches(reg, s))
            Pin.save(reg, s)
            assertTrue(Pin.matches(reg, s))
            assertFalse(Pin.matches(Registry.build("{\"entries\":[]}", rules), s))
        } finally {
            Pin.forget(s)
        }
    }

    // Checking with no connection, with the real text rules.
    private fun offline(sent: String) = runBlocking { reg.offlineAnswer(sent, now).let { it to reg.prove(it, sent, now) } }
    private fun entry(title: String) = reg.notices.first { it.fields["title"] == title }

    @Test fun offlineForwardIsOfficialAndProved() {
        val t = notice.fields["text"]!!
        val (r, p) = offline("Forwarded\n🇳🇬 *${t.replace("Saturday, 20 February 2027", "Saturday, 20/02/2027")}*")
        assertEquals(Outcome.VERIFIED, r.outcome); assertEquals(LocalProof.Confirmed, p)
        assertEquals("INEC HQ", r.message?.issuer?.shortName)
    }

    @Test fun offlineEditIsAlteredWithChangedWords() {
        val (r, p) = offline(notice.fields["text"]!!.replace("20 February", "27 February"))
        assertEquals(Outcome.ALTERED, r.outcome); assertEquals(LocalProof.NoticeConfirmed, p)
        assertTrue(r.diff.toString(), r.diff!!.any { it.op == "added" && it.text.contains("27") })
    }

    @Test fun offlineCodeAndOldNotices() {
        assertEquals(LocalProof.CodeOnly, offline(notice.fields["checkCode"]!!).second)
        assertEquals(Outcome.UNVERIFIED, offline("TB-ZZZ9").first.outcome)
        val (w, _) = offline(entry("Debate venue (withdrawn)").fields["text"]!!)
        assertEquals("revoked", w.outdatedReason)
        val (s, _) = offline(entry("PVC collection in Lagos").fields["text"]!!)
        assertEquals("superseded", s.outdatedReason); assertEquals("PVC collection in Lagos extended", s.current?.title)
        assertEquals(Outcome.UNVERIFIED, offline("INEC says voting is moved to Monday. Bring your BVN.").first.outcome)
    }

    @Test fun savedCopyRoundTripsAndEditsAreRejected() = runBlocking {
        val s = "test-${UUID.randomUUID()}"
        val dir = java.io.File(InstrumentationRegistry.getInstrumentation().targetContext.cacheDir, "saved-$s")
        try {
            assertTrue(SavedList.keep(reg, s, Instant.now(), dir) { true })
            assertTrue(SavedList.load(s, dir, { Registry.build(it, rules) }) { true }!!.registry.ok)
            val f = dir.listFiles()!!.single()
            f.writeText(f.readText().replace("20 February 2027", "27 February 2027"))
            assertEquals(null, SavedList.load(s, dir, { Registry.build(it, rules) }) { true })
            assertFalse(f.exists())
        } finally {
            dir.deleteRecursively()
        }
    }
}
