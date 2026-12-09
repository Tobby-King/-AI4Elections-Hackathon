package com.tenxbrains.tabbat

import org.bouncycastle.crypto.params.Ed25519PrivateKeyParameters
import org.bouncycastle.crypto.signers.Ed25519Signer
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.security.SecureRandom
import java.util.Base64

/** The built-in operator key. Builds a small signed list on the JVM, so no phone or server is needed. */
class PinningTest {
    private class Signer {
        val key = Ed25519PrivateKeyParameters(SecureRandom())
        val pub: String = b64(key.generatePublicKey().encoded)
        fun sign(s: String): String = b64(Ed25519Signer().run {
            init(true, key)
            val m = s.toByteArray(Charsets.UTF_8)
            update(m, 0, m.size)
            generateSignature()
        })
    }

    companion object {
        fun b64(b: ByteArray): String = Base64.getUrlEncoder().withoutPadding().encodeToString(b)
    }

    private val operator = Signer()
    private val issuer = Signer()

    /** Appends an entry signed by [by], linked to the one before. */
    private fun MutableList<Entry>.add(type: String, actor: String, keyId: String, by: Signer, fields: Map<String, String>, normalized: String? = null) {
        val seq = size
        val prev = lastOrNull()?.hash ?: "0".repeat(64)
        val bytes = """{"seq":$seq,"type":"$type","actor":"$actor","keyId":"$keyId","fields":"${fields.hashCode()}","prevHash":"$prev"}"""
        val sig = by.sign(bytes)
        add(Entry(seq, "2026-12-01T00:00:00Z", type, actor, keyId, prev, sig, Registry.sha256("$bytes.$sig"), bytes, fields, normalized))
    }

    private fun chain(op: Signer = operator): List<Entry> = mutableListOf<Entry>().apply {
        add("registry.genesis", "registry", "k_op", op, mapOf("publicKey" to op.pub))
        add("issuer.register", "registry", "k_op", op, mapOf("issuerId" to "inec", "keyId" to "k_inec", "publicKey" to issuer.pub))
        val text = "polls open at 8am"
        add("message.sign", "inec", "k_inec", issuer, mapOf("messageId" to "m1", "fingerprint" to Registry.sha256(text), "text" to text), text)
    }

    @Test fun unpinnedChainPasses() {
        assertEquals(emptyList<Problem>(), Registry.check(chain(), null))
    }

    @Test fun matchingBuiltInKeyIsAccepted() {
        assertEquals(emptyList<Problem>(), Registry.check(chain(), operator.pub))
    }

    @Test fun otherRegistryKeyIsRejected() {
        // A server that starts its own list with its own key: every signature is fine, but the key is wrong.
        val forged = chain(Signer())
        assertEquals(emptyList<Problem>(), Registry.check(forged, null))
        val p = Registry.check(forged, operator.pub)
        assertEquals(listOf(Problem(0, Registry.WRONG_KEY)), p)
    }

    @Test fun genesisClaimingThePinnedKeyButSignedByAnotherIsRejected() {
        val other = Signer()
        val c = chain(other).toMutableList()
        val g = c[0]
        c[0] = g.copy(fields = mapOf("publicKey" to operator.pub))
        val p = Registry.check(c, operator.pub)
        assertTrue(p.toString(), p.any { it.seq == 0 && it.text == "signature invalid" })
    }

    @Test fun tamperedEntryIsRejectedWithBuiltInKey() {
        val c = chain().toMutableList()
        c[2] = c[2].copy(bytes = c[2].bytes.replace("message.sign", "message.sigN"))
        val p = Registry.check(c, operator.pub)
        assertTrue(p.toString(), p.any { it.seq == 2 })
        assertFalse(p.any { it.text == Registry.WRONG_KEY })
    }

    @Test fun missingGenesisIsRejectedWhenPinned() {
        val p = Registry.check(chain().drop(1), operator.pub)
        assertTrue(p.toString(), p.any { it.text == Registry.WRONG_KEY })
    }

    @Test fun keysAreComparedAsBytes() {
        assertTrue(Registry.sameKey(operator.pub, operator.pub))
        assertFalse(Registry.sameKey(operator.pub, issuer.pub))
        assertFalse(Registry.sameKey("not a key", "not a key"))
        assertNull(Pinning.clean("  \n"))
        assertNull(Pinning.clean(null))
    }

    @Test fun repoBuildHasNoKeyOrAValidOne() {
        val k = BuildConfig.OPERATOR_KEY
        assertTrue(k, k.isEmpty() || Regex("^[A-Za-z0-9_-]{43}$").matches(k))
    }
}
