package com.tenxbrains.tabbat

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Test

class SettingsTest {
    @Test fun serverAddressRules() {
        for (s in listOf("https://example.org", "http://localhost:3000/", "http://192.168.1.4:3000", "http://mac.local", Settings.DEFAULT_SERVER)) {
            assertNotNull(s, Settings.clean(s))
        }
        for (s in listOf("http://example.org", "http://8.8.8.8", "ftp://x", "https://a:b@example.org", "hello", "http://10.evil.com", "http://10.0.0.1.evil.com")) {
            assertNull(s, Settings.clean(s))
        }
    }

    @Test fun serverAddressIsTidied() {
        assertEquals("http://localhost:3000", Settings.clean("  http://localhost:3000//\n"))
        assertNull(Settings.clean("https://example.org/api"))
        assertNull(Settings.clean("https://example.org?x=1"))
        assertNull(Settings.clean("https://example.org#x"))
        assertNull(Settings.clean("http://172.32.0.1"))
        assertNotNull(Settings.clean("http://172.16.0.1"))
    }

    private fun result(o: Outcome, lang: Lang = Lang.EN, ticket: String? = null, why: String? = null) = VerifyResult(
        outcome = o, lang = lang, detected = VerifyResult.Detected(lang, certain = true, chosen = false), headline = "headline", body = "",
        outdatedReason = why, ticket = ticket, trace = emptyList(), disclaimer = "",
    )

    @Test fun bigWords() {
        assertEquals("Official", BigWords.word(result(Outcome.VERIFIED)))
        assertEquals("No match", BigWords.word(result(Outcome.UNVERIFIED)))
        assertEquals("In review", BigWords.word(result(Outcome.UNVERIFIED, ticket = "TQ-4M9X")))
        assertEquals("Withdrawn", BigWords.word(result(Outcome.OUTDATED, why = "revoked")))
        assertEquals("Outdated", BigWords.word(result(Outcome.OUTDATED, why = "superseded")))
        assertEquals("Na official", BigWords.word(result(Outcome.VERIFIED, Lang.PCM)))
    }

    @Test fun ticketSentence() {
        assertEquals("No ticket with that code.", TicketResult(found = false).sentence)
        assertEquals("Reviewed. No verdict was published.", TicketResult(found = true, status = "dismissed").sentence)
        assertEquals("Still with fact-checkers. Rely on official INEC channels until then.", TicketResult(found = true, status = "open").sentence)
        val a = FactCheck("c", "mostly-false", "It is not so.", FactCheck.Source("Dubawa"), "2026-12-01")
        assertEquals("Fact-checked: mostly false. It is not so. (Dubawa)", TicketResult(found = true, answer = a).sentence)
    }
}
