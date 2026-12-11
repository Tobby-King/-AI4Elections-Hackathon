package com.tenxbrains.tabbat

import android.content.Context
import android.content.Intent
import android.speech.tts.TextToSpeech
import java.util.Locale

/** Reads answers aloud with the phone's own text-to-speech voice. Nothing leaves the phone. */
object Speaker {
    private var tts: TextToSpeech? = null
    private var ready = false
    private var pending: Pair<String, Lang>? = null

    fun say(text: String, lang: Lang) {
        val t = tts
        if (t == null) {
            pending = text to lang
            tts = TextToSpeech(Settings.app) { status ->
                ready = status == TextToSpeech.SUCCESS
                pending?.let { (s, l) -> if (ready) speak(s, l) }
                pending = null
            }
        } else if (ready) speak(text, lang) else pending = text to lang
    }

    fun stop() { tts?.stop() }

    private fun speak(text: String, lang: Lang) {
        val t = tts ?: return
        // Nigerian English first; Hausa, Yoruba and Igbo voices are rare, so fall back to the phone's voice.
        val want = Locale.forLanguageTag(if (lang == Lang.EN || lang == Lang.PCM) "en-NG" else lang.code)
        val ok = t.isLanguageAvailable(want) >= TextToSpeech.LANG_AVAILABLE
        t.language = if (ok) want else Locale.getDefault()
        t.speak(text, TextToSpeech.QUEUE_FLUSH, null, "answer")
    }
}

/** Where the answer came from, when there was no connection. */
fun Checked.savedNote(): String? {
    val at = savedAt ?: return null
    val base = "No connection. Checked against the signed list saved on ${SavedList.show(at)}."
    return if (stale) "$base That list is ${SavedList.days(at)} days old, so newer notices or withdrawals may be missing." else base
}

/** What the answer says, in plain sentences, for reading aloud and sharing. */
fun Checked.spoken(): String = listOfNotNull(answerText(), savedNote()).joinToString(" ")

private fun Checked.answerText(): String {
    val r = result
    return when (val p = proof) {
        is LocalProof.Failed -> "Not confirmed. ${p.why} Do not treat this message as official."
        LocalProof.CodeOnly -> "Compare the words. This code belongs to a signed notice. It does not prove your message."
        else -> buildString {
            append(word()).append(' ')
            if (r.lang != Lang.EN) append(r.headline).append(' ')
            append(r.body)
        }
    }
}

/** Opens the share sheet with the answer. The checked message itself is not included. */
fun shareAnswer(context: Context, c: Checked) {
    val text = buildString {
        append("Tabbat says: ").append(c.spoken())
        c.result.message?.let { m -> append("\n\nSigned notice: ").append(m.title).append(" (").append(m.checkCode).append(", ").append(m.issuer.name).append(")") }
        c.result.ticket?.let { append("\nTicket: ").append(it) }
        c.result.factCheck?.let { f -> f.source.url?.takeIf { it.startsWith("https://") }?.let { append("\nFact-check by ").append(f.source.name).append(": ").append(it) } }
        append("\n\nDemo with invented data. Not an INEC service.")
    }
    val send = Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, text)
    context.startActivity(Intent.createChooser(send, "Share the answer"))
}
