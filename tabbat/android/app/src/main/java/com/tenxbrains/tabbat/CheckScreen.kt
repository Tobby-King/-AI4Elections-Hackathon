package com.tenxbrains.tabbat

import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.relocation.BringIntoViewRequester
import androidx.compose.foundation.relocation.bringIntoViewRequester
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.ArrowDropDown
import androidx.compose.material.icons.filled.Warning
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TextField
import androidx.compose.material3.TextFieldDefaults
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.runtime.withFrameNanos
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalClipboard
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import kotlinx.coroutines.launch
import kotlin.coroutines.cancellation.CancellationException

/** State of the Check screen. A ViewModel, so an answer survives tab switches and rotation. */
class CheckModel : ViewModel() {
    var text by mutableStateOf("")
        private set
    var lang by mutableStateOf(Settings.defaultLang)
        private set
    var busy by mutableStateOf(false)
        private set
    var checked by mutableStateOf<Checked?>(null)
        private set
    var error by mutableStateOf<String?>(null)
        private set
    /** The text came from another app and has not been sent. */
    var shared by mutableStateOf(false)
        private set

    val trimmed: String get() = text.trim()
    val tooLong: Boolean get() = trimmed.length > Settings.MAX_LENGTH

    fun edit(s: String) {
        text = s
        if (checked?.sent != trimmed) { checked = null; error = null }
        if (s.isEmpty()) shared = false
    }

    /** Picks up a new default language from Settings when no answer is showing. */
    fun useDefault() { if (checked == null && !busy) lang = Settings.defaultLang }

    fun clear() { text = ""; checked = null; error = null; shared = false }

    /** Text from a share, the text-selection menu or a demo extra. Only a demo extra runs it. */
    fun receive(s: String, fromShare: Boolean, autoRun: Boolean, announce: (String) -> Unit = {}) {
        if (busy) return
        text = s; checked = null; error = null; shared = fromShare
        if (autoRun) run(announce)
    }

    fun run(announce: (String) -> Unit) {
        if (busy || trimmed.isEmpty() || tooLong) return
        busy = true; error = null; checked = null; shared = false
        val t = trimmed
        val l = lang
        viewModelScope.launch {
            try {
                val c = Client.check(t, l)
                if (trimmed == t) {
                    checked = c
                    if (Settings.speakAnswers) Speaker.say(c.spoken(), c.result.lang)
                }
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                error = e.message ?: e.toString()
            } finally {
                busy = false
            }
            announce(checked?.let { c -> if (c.proof is LocalProof.Failed || c.proof == LocalProof.CodeOnly) c.word() else c.result.headline } ?: error ?: "")
        }
    }

    /** Shows the last answer in another language without counting it twice. */
    fun choose(l: Lang?) {
        lang = l
        val old = checked
        if (busy || l == null || old == null || old.sent != trimmed) return
        busy = true
        viewModelScope.launch {
            try {
                checked = Client.check(old.sent, l, rerender = true, ticket = old.result.ticket)
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                error = e.message ?: e.toString()
            } finally {
                busy = false
            }
        }
    }
}

@OptIn(ExperimentalFoundationApi::class)
@Composable
fun CheckScreen(model: CheckModel, modifier: Modifier = Modifier) {
    val t = TabbatTheme.colors
    val view = LocalView.current
    val context = LocalContext.current
    val clipboard = LocalClipboard.current
    val focus = LocalFocusManager.current
    val scope = rememberCoroutineScope()
    var menu by remember { mutableStateOf(false) }
    val answer = remember { BringIntoViewRequester() }
    @Suppress("DEPRECATION")
    val announce: (String) -> Unit = { if (it.isNotEmpty()) view.announceForAccessibility(it) }

    Column(
        modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        DemoNotice()
        Column(Modifier.tile(), verticalArrangement = Arrangement.spacedBy(14.dp)) {
            Text(
                "Did INEC really send this?", fontSize = 28.sp, lineHeight = 34.sp, fontWeight = FontWeight.Bold,
                modifier = Modifier.semantics { heading() },
            )
            TextField(
                value = model.text,
                onValueChange = model::edit,
                enabled = !model.busy,
                placeholder = { Text("Paste message or code") },
                minLines = 3, maxLines = 10,
                shape = RoundedCornerShape(14.dp),
                colors = TextFieldDefaults.colors(
                    focusedContainerColor = t.tile2, unfocusedContainerColor = t.tile2, disabledContainerColor = t.tile2,
                    focusedIndicatorColor = Color.Transparent, unfocusedIndicatorColor = Color.Transparent, disabledIndicatorColor = Color.Transparent,
                ),
                modifier = Modifier.fillMaxWidth(),
            )
            if (model.shared) Footnote("Shared text. Nothing is sent until you tap Check.")
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                OutlinedButton(enabled = !model.busy, onClick = {
                    scope.launch {
                        val s = clipboard.getClipEntry()?.clipData?.takeIf { it.itemCount > 0 }?.getItemAt(0)?.coerceToText(context)?.toString()
                        if (!s.isNullOrEmpty()) model.edit(s)
                    }
                }) { Text("Paste", color = t.ink2) }
                if (model.text.isNotEmpty()) TextButton(onClick = model::clear, enabled = !model.busy) { Text("Clear", color = t.ink2) }
                Spacer(Modifier.weight(1f))
                val label = model.lang?.label ?: "Auto"
                Column {
                    TextButton(onClick = { menu = true }, modifier = Modifier.semantics { contentDescription = "Answer language: $label" }) {
                        Text(label, color = t.ink)
                        Icon(Icons.Filled.ArrowDropDown, contentDescription = null, tint = t.ink)
                    }
                    DropdownMenu(expanded = menu, onDismissRequest = { menu = false }) {
                        DropdownMenuItem(text = { Text("Auto") }, onClick = { menu = false; model.choose(null) })
                        Lang.entries.forEach { l ->
                            DropdownMenuItem(text = { Text(l.label) }, onClick = { menu = false; model.choose(l) })
                        }
                    }
                }
            }
            if (model.tooLong) Footnote("Too long. The limit is 4,000 characters.", t.bad)
            LimeButton(
                "Check",
                onClick = { focus.clearFocus(); model.run(announce) },
                enabled = model.trimmed.isNotEmpty() && !model.tooLong,
                busy = model.busy,
            )
            Footnote("Your message is sent to the Tabbat server. Unmatched messages go to fact-checkers, so remove private details first. With no connection, the phone checks it against its saved signed list and sends nothing.")
        }
        model.error?.let { e ->
            Row(Modifier.tile(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Icon(Icons.Filled.Warning, contentDescription = null, tint = t.bad, modifier = Modifier.size(20.dp))
                Text(e, color = t.bad)
            }
        }
        model.checked?.let { c ->
            VerdictView(c, Modifier.bringIntoViewRequester(answer))
            LaunchedEffect(c.result.headline) {
                withFrameNanos { }
                answer.bringIntoView()
            }
        }
    }
}
