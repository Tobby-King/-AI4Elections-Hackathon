package com.tenxbrains.tabbat

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.DateRange
import androidx.compose.material.icons.filled.Email
import androidx.compose.material.icons.filled.KeyboardArrowDown
import androidx.compose.material.icons.filled.KeyboardArrowUp
import androidx.compose.material.icons.filled.Lock
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material.icons.filled.Share
import androidx.compose.material.icons.filled.Search
import androidx.compose.material.icons.filled.Warning
import androidx.compose.material.icons.outlined.Info
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

/** The big word a person sees first, also used for the TalkBack announcement. */
fun Checked.word(): String = when {
    proof is LocalProof.Failed -> "Not confirmed."
    proof == LocalProof.CodeOnly -> "Compare the words."
    else -> BigWords.word(result) + "."
}

@Composable
fun VerdictView(c: Checked, modifier: Modifier = Modifier) {
    val r = c.result
    val t = TabbatTheme.colors
    // Set when the server's answer rests on a notice this phone could not prove.
    val failure = (c.proof as? LocalProof.Failed)?.why
    val codeOnly = c.proof == LocalProof.CodeOnly
    // An old saved list may be missing a withdrawal, so its "Official" is not shown in the all-clear colour.
    val color = if (failure != null || codeOnly || (c.stale && r.outcome == Outcome.VERIFIED)) t.warn else when (r.outcome) {
        Outcome.VERIFIED -> t.brand
        Outcome.ALTERED -> t.bad
        Outcome.OUTDATED -> t.warn
        Outcome.FACTCHECK -> t.indigo2
        Outcome.UNVERIFIED -> t.ink
    }
    val icon = if (failure != null || codeOnly) Icons.Filled.Warning else when (r.outcome) {
        Outcome.VERIFIED -> Icons.Filled.CheckCircle
        Outcome.ALTERED -> Icons.Filled.Warning
        Outcome.OUTDATED -> Icons.Filled.DateRange
        Outcome.FACTCHECK -> Icons.Filled.Search
        Outcome.UNVERIFIED -> if (r.ticket == null) Icons.Outlined.Info else Icons.Filled.Email
    }
    var why by rememberSaveable { mutableStateOf(false) }

    Column(modifier.tile(), verticalArrangement = Arrangement.spacedBy(14.dp)) {
        Icon(icon, contentDescription = null, tint = color, modifier = Modifier.size(32.dp))
        // A code proves that a notice exists, not that the message is that notice.
        Text(
            c.word(), color = color, fontSize = 34.sp, lineHeight = 40.sp, fontWeight = FontWeight.Bold,
            modifier = Modifier.semantics { heading() }.testTag("verdict"),
        )
        c.savedAt?.let { SavedCopyNote(it) }
        if (failure != null) {
            Text("$failure Do not treat this message as official.", style = MaterialTheme.typography.bodyLarge)
        } else {
            if (r.lang != Lang.EN && !codeOnly) Text(r.headline, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold)
            if (!codeOnly) SelectionContainer { Text(r.body, style = MaterialTheme.typography.bodyLarge) }
            if (!r.lang.reviewed && !codeOnly) Footnote("Draft translation, not yet reviewed")
            ProofLine(c.proof)
            if (r.outcome == Outcome.ALTERED) r.diff?.let { DiffView(it) }
            r.message?.let { NoticeView(it, if (r.outcome == Outcome.OUTDATED) "Old notice" else "Signed notice") }
            r.current?.let { NoticeView(it, "Current notice") }
            r.factCheck?.let { FactCheckBox(it) }
        }
        r.ticket?.let { code ->
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                Text("Ticket", color = t.ink2)
                SelectionContainer {
                    Text(code, fontFamily = FontFamily.Monospace, fontWeight = FontWeight.Bold, modifier = Modifier.testTag("ticket"))
                }
            }
            Footnote("Saved on this phone. Look in Tickets for the answer.")
        }
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            val ctx = LocalContext.current
            OutlinedButton(onClick = { Speaker.say(c.spoken(), r.lang) }) {
                Icon(Icons.Filled.PlayArrow, contentDescription = null, modifier = Modifier.size(18.dp)); Text("  Read aloud", color = t.ink)
            }
            OutlinedButton(onClick = { shareAnswer(ctx, c) }) {
                Icon(Icons.Filled.Share, contentDescription = null, modifier = Modifier.size(18.dp)); Text("  Share", color = t.ink)
            }
        }
        Column {
            Row(
                Modifier.fillMaxWidth()
                    .clickable(role = Role.Button, onClickLabel = if (why) "Hide" else "Show") { why = !why }
                    .semantics { stateDescription = if (why) "Expanded" else "Collapsed" }
                    .padding(vertical = 6.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text("Why", modifier = Modifier.weight(1f), color = t.ink)
                Icon(if (why) Icons.Filled.KeyboardArrowUp else Icons.Filled.KeyboardArrowDown, contentDescription = null, tint = t.ink2)
            }
            if (why) {
                Column(Modifier.fillMaxWidth().padding(top = 8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    r.trace.forEach { s -> Footnote("${s.layer}. ${s.step}: ${s.result}") }
                    Text(r.disclaimer, style = MaterialTheme.typography.bodySmall)
                }
            }
        }
    }
}

/** Says the answer came from the signed list saved on this phone, and how old that list is. */
@Composable
fun SavedCopyNote(savedAt: java.time.Instant) {
    val t = TabbatTheme.colors
    val old = SavedList.isStale(savedAt)
    val color = if (old) t.warn else t.ink
    Column(Modifier.inset().testTag("savedCopy").semantics(mergeDescendants = true) {}, verticalArrangement = Arrangement.spacedBy(6.dp)) {
        Text("No connection. Checked against the signed list saved on ${SavedList.show(savedAt)}.", color = color, style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.SemiBold)
        if (old) Text(
            "This saved list is ${SavedList.days(savedAt)} days old. Newer notices, corrections or withdrawals may be missing. Check again when you are online before you rely on it.",
            color = color, style = MaterialTheme.typography.bodyMedium,
        )
    }
}

@Composable
private fun ProofLine(p: LocalProof) {
    when (p) {
        LocalProof.Confirmed -> Proof("Signature and wording checked on this phone", Icons.Filled.Lock, TabbatTheme.colors.brand)
        LocalProof.CodeOnly -> Proof("This code belongs to the signed notice below. It does not prove your message. Compare every word.", Icons.Filled.Warning, TabbatTheme.colors.warn)
        LocalProof.NoticeConfirmed -> Proof("The notice below was checked on this phone", Icons.Filled.Lock, TabbatTheme.colors.brand)
        else -> Unit
    }
}

@Composable
private fun Proof(s: String, icon: ImageVector, color: Color) {
    Row(Modifier.testTag("proof"), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        Icon(icon, contentDescription = null, tint = color, modifier = Modifier.size(18.dp).padding(top = 1.dp))
        Text(s, color = color, style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.SemiBold)
    }
}

@Composable
private fun FactCheckBox(f: FactCheck) {
    Column(Modifier.inset(), verticalArrangement = Arrangement.spacedBy(6.dp)) {
        Text("“${f.claim}”", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold)
        Text("Rated ${f.rating.replace("-", " ")} by ${f.source.name}, ${Dates.show(f.publishedAt)}", style = MaterialTheme.typography.bodyMedium)
        // The outlet's own article: real fact-checkers ask for credit and a link.
        f.source.url?.takeIf { it.startsWith("https://") }?.let { url ->
            val uri = LocalUriHandler.current
            TextButton(onClick = { runCatching { uri.openUri(url) } }, modifier = Modifier.testTag("factCheckLink")) {
                Text("Read it on ${f.source.name} ↗", fontWeight = FontWeight.SemiBold)
            }
        }
        Footnote("The wording was matched by computer. Check that the claim is the same.")
    }
}

@Composable
fun NoticeView(m: PublicMessage, label: String) {
    Column(Modifier.inset(), verticalArrangement = Arrangement.spacedBy(6.dp)) {
        Text(label, style = MaterialTheme.typography.labelMedium, fontWeight = FontWeight.SemiBold, color = TabbatTheme.colors.ink2)
        Text(m.title, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold)
        SelectionContainer { Text(m.text) }
        Footnote("${m.issuer.name} · ${m.checkCode} · signed ${Dates.show(m.signedAt)} · valid ${Dates.show(m.validFrom)} to ${Dates.show(m.validUntil)}")
    }
}

@Composable
fun DiffView(diff: List<DiffOp>) {
    val t = TabbatTheme.colors
    val removed = SpanStyle(color = t.brand, textDecoration = TextDecoration.LineThrough)
    val added = SpanStyle(color = t.bad, fontWeight = FontWeight.Bold, textDecoration = TextDecoration.Underline)
    val text = buildAnnotatedString {
        diff.forEach { d ->
            when (d.op) {
                "removed" -> withStyle(removed) { append(d.text + " ") }
                "added" -> withStyle(added) { append(d.text + " ") }
                else -> append(d.text + " ")
            }
        }
    }
    val spoken = diff.joinToString(" ") {
        when (it.op) { "removed" -> "Signed: ${it.text}."; "added" -> "Received: ${it.text}."; else -> it.text }
    }
    Column(Modifier.inset(), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text("What changed", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold)
        Row(horizontalArrangement = Arrangement.spacedBy(14.dp)) {
            Text("Signed", style = MaterialTheme.typography.bodySmall.merge(removed))
            Text("Received", style = MaterialTheme.typography.bodySmall.merge(added))
        }
        Text(text, modifier = Modifier.clearAndSetSemantics { contentDescription = spoken })
    }
}

@Composable
fun Footnote(s: String, color: Color = TabbatTheme.colors.ink2) {
    Text(s, style = MaterialTheme.typography.bodySmall, color = color)
}
