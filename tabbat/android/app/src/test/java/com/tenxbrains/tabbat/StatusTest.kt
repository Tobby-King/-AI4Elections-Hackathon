package com.tenxbrains.tabbat

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.int
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.Instant

/**
 * Notice status on the phone follows messageStatus in src/lib/registry.ts.
 * status-cases.json is shared with tests/status-cases.test.ts, which checks the server gives the same answers.
 */
class StatusTest {
    private val root: JsonObject = Json.parseToJsonElement(
        javaClass.classLoader!!.getResourceAsStream("status-cases.json")!!.use { it.readBytes().toString(Charsets.UTF_8) },
    ).jsonObject

    /** The same fields prepareRegistry in phone-rules.js gives the app: the string values of each body. */
    private val entries: List<Entry> = root["entries"]!!.jsonArray.map { el ->
        val e = el.jsonObject
        fun s(k: String) = e[k]!!.jsonPrimitive.content
        val fields = e["body"]!!.jsonObject.mapNotNull { (k, v) -> (v as? JsonPrimitive)?.takeIf { it.isString }?.let { k to it.content } }.toMap()
        Entry(e["seq"]!!.jsonPrimitive.int, s("ts"), s("type"), s("actor"), s("keyId"), s("prevHash"), s("sig"), s("hash"), "", fields)
    }
    private val index = StatusIndex(entries)

    private fun status(id: String, at: String): String =
        index.status(entries.last { it.type == "message.sign" && it.fields["messageId"] == id }, Instant.parse(at))

    @Test fun everySharedCaseMatchesTheServer() {
        val cases = root["cases"]!!.jsonArray.map { it.jsonObject }
        assertTrue(cases.size >= 5)
        for (c in cases) {
            fun s(k: String) = c[k]!!.jsonPrimitive.content
            assertEquals("${s("messageId")} at ${s("now")}: ${s("why")}", s("status"), status(s("messageId"), s("now")))
        }
    }

    private val before = "2026-12-10T12:00:00Z"
    private val after = "2026-12-21T12:00:00Z"

    @Test fun correctionForLaterLeavesTheNoticeInForce() {
        assertEquals("current", status("msg_future", before))
        assertEquals("not-yet-valid", status("msg_future_fix", before))
    }

    @Test fun replacementByAnotherIssuerIsIgnored() = assertEquals("current", status("msg_cross", before))

    @Test fun withdrawalByAnotherIssuerIsIgnored() = assertEquals("current", status("msg_cross_revoke", before))

    @Test fun startedReplacementBySameIssuerSupersedes() {
        assertEquals("superseded", status("msg_replaced", before))
        assertEquals("superseded", status("msg_future", after))
    }

    @Test fun withdrawalBySameIssuerRevokes() = assertEquals("revoked", status("msg_revoked", before))
}
