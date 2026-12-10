package com.tenxbrains.tabbat

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import java.time.Instant
import java.time.OffsetDateTime
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.util.Locale

val json = Json { ignoreUnknownKeys = true }

class TabbatError(message: String) : Exception(message)

@Serializable
enum class Lang(val label: String) {
    @SerialName("en") EN("English"),
    @SerialName("pcm") PCM("Pidgin"),
    @SerialName("ha") HA("Hausa"),
    @SerialName("yo") YO("Yorùbá"),
    @SerialName("ig") IG("Igbo");

    val code: String get() = name.lowercase()
    /** Only English has been approved by a native speaker (see docs/language-review.md). */
    val reviewed: Boolean get() = this == EN
}

@Serializable
enum class Outcome {
    @SerialName("verified") VERIFIED,
    @SerialName("altered") ALTERED,
    @SerialName("outdated") OUTDATED,
    @SerialName("factcheck") FACTCHECK,
    @SerialName("unverified") UNVERIFIED;

    val key: String get() = name.lowercase()
}

@Serializable data class PublicIssuer(val id: String, val name: String, val shortName: String)

@Serializable
data class PublicMessage(
    val messageId: String, val checkCode: String, val issuer: PublicIssuer,
    val title: String, val text: String, val validFrom: String, val validUntil: String,
    val signedAt: String, val status: String, val seq: Int,
)

@Serializable data class DiffOp(val op: String, val text: String)

@Serializable
data class FactCheck(val claim: String, val rating: String, val summary: String, val source: Source, val publishedAt: String) {
    @Serializable data class Source(val name: String, val url: String? = null)
}

@Serializable
data class VerifyResult(
    val outcome: Outcome,
    val lang: Lang,
    val detected: Detected,
    val headline: String,
    val body: String,
    val checkCode: String? = null,
    val message: PublicMessage? = null,
    val current: PublicMessage? = null,
    val outdatedReason: String? = null,
    val diff: List<DiffOp>? = null,
    val factCheck: FactCheck? = null,
    val ticket: String? = null,
    val claimedIssuer: String? = null,
    val trace: List<Step>,
    val disclaimer: String,
) {
    @Serializable data class Detected(val lang: Lang, val certain: Boolean, val chosen: Boolean)
    @Serializable data class Step(val layer: Int, val step: String, val result: String)
}

@Serializable
data class TicketResult(val found: Boolean, val status: String? = null, val answer: FactCheck? = null) {
    val sentence: String
        get() {
            if (!found) return "No ticket with that code."
            answer?.let { return "Fact-checked: ${it.rating.replace("-", " ")}. ${it.summary} (${it.source.name})" }
            if (status == "dismissed") return "Reviewed. No verdict was published."
            return "Still with fact-checkers. Rely on official INEC channels until then."
        }
}

object BigWords {
    /** Copied from BIG_WORDS in src/lib/i18n.ts. Change both together. */
    private val table: Map<Lang, Map<String, String>> = mapOf(
        Lang.EN to mapOf("verified" to "Official", "altered" to "Altered", "outdated" to "Outdated", "factcheck" to "Fact-checked", "unverified" to "In review", "revoked" to "Withdrawn", "not-yet-valid" to "Not yet valid", "no-match" to "No match"),
        Lang.PCM to mapOf("verified" to "Na official", "altered" to "Dem change am", "outdated" to "E don old", "factcheck" to "Dem don check am", "unverified" to "Dem dey check am", "revoked" to "Dem withdraw am", "not-yet-valid" to "E never start", "no-match" to "We no see am"),
        Lang.HA to mapOf("verified" to "Na gaske, an sa hannu", "altered" to "An canza", "outdated" to "Ya tsufa", "factcheck" to "An tantance", "unverified" to "Ana dubawa", "revoked" to "An janye", "not-yet-valid" to "Bai fara ba", "no-match" to "Ba a samu ba"),
        Lang.YO to mapOf("verified" to "Ojúlówó, a fọwọ́ sí i", "altered" to "Wọ́n yí i padà", "outdated" to "Ó ti pẹ́", "factcheck" to "A ti yẹ̀ ẹ́ wò", "unverified" to "À ń yẹ̀ ẹ́ wò", "revoked" to "Wọ́n fà á sẹ́yìn", "not-yet-valid" to "Kò tíì bẹ̀rẹ̀", "no-match" to "A kò rí i"),
        Lang.IG to mapOf("verified" to "Ezigbo, e binyere aka", "altered" to "A gbanwere ya", "outdated" to "Oge ya agafeela", "factcheck" to "E nyochara ya", "unverified" to "A na-enyocha ya", "revoked" to "E wepụrụ ya", "not-yet-valid" to "Ọ malitebeghị", "no-match" to "Ahụghị ya"),
    )

    fun word(r: VerifyResult): String {
        var key = r.outcome.key
        if (r.outcome == Outcome.UNVERIFIED && r.ticket == null) key = "no-match"
        if (r.outcome == Outcome.OUTDATED && (r.outdatedReason == "revoked" || r.outdatedReason == "not-yet-valid")) key = r.outdatedReason
        return table[r.lang]?.get(key) ?: r.headline
    }
}

object Dates {
    private val shown = DateTimeFormatter.ofPattern("d MMM yyyy", Locale.forLanguageTag("en-NG")).withZone(ZoneId.of("Africa/Lagos"))
    fun parse(s: String): Instant? = try { OffsetDateTime.parse(s).toInstant() } catch (_: Exception) { null }
    fun show(s: String): String = parse(s)?.let { shown.format(it) } ?: s
}
