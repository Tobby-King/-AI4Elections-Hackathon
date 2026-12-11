package com.tenxbrains.tabbat

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material.icons.filled.KeyboardArrowDown
import androidx.compose.material.icons.filled.KeyboardArrowUp
import androidx.compose.material.icons.filled.Warning
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.launch
import kotlin.coroutines.cancellation.CancellationException

/** A group of rows on a tile, with an optional header and footer, like a section of an iOS list. */
@Composable
fun Section(header: String? = null, footer: String? = null, content: @Composable ColumnScope.() -> Unit) {
    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
        header?.let {
            Text(it, style = MaterialTheme.typography.labelLarge, color = TabbatTheme.colors.ink2,
                modifier = Modifier.padding(horizontal = 18.dp).semantics { heading() })
        }
        Column(Modifier.tile(), verticalArrangement = Arrangement.spacedBy(12.dp), content = content)
        footer?.let { Text(it, style = MaterialTheme.typography.bodySmall, color = TabbatTheme.colors.ink2, modifier = Modifier.padding(horizontal = 18.dp)) }
    }
}

@Composable
internal fun Screen(modifier: Modifier = Modifier, content: @Composable ColumnScope.() -> Unit) {
    Column(
        modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(18.dp), content = content,
    )
}

private fun Throwable.text(): String = message ?: toString()

@Composable
fun TicketsScreen(modifier: Modifier = Modifier) {
    val t = TabbatTheme.colors
    val scope = rememberCoroutineScope()
    var code by rememberSaveable { mutableStateOf("") }
    var saved by remember { mutableStateOf(Tickets.all) }
    val answers = remember { mutableStateMapOf<String, String>() }
    fun key(s: String) = s.trim().uppercase()
    fun look(s: String) {
        val k = key(s)
        if (k.isEmpty()) return
        answers[k] = "Looking…"
        scope.launch {
            answers[k] = try { Client.ticket(k).sentence } catch (e: CancellationException) { throw e } catch (e: Exception) { e.text() }
        }
    }

    Screen(modifier) {
        Section("Look up a ticket") {
            OutlinedTextField(
                value = code, onValueChange = { code = it }, singleLine = true,
                placeholder = { Text("TQ-4M9X", fontFamily = FontFamily.Monospace) },
                textStyle = MaterialTheme.typography.bodyLarge.copy(fontFamily = FontFamily.Monospace),
                keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Characters, autoCorrectEnabled = false, imeAction = ImeAction.Search),
                keyboardActions = KeyboardActions(onSearch = { look(code) }),
                modifier = Modifier.fillMaxWidth(),
            )
            LimeButton("Look up", onClick = { look(code) }, enabled = code.isNotBlank())
            if (code.isNotEmpty()) answers[key(code)]?.let { Text(it) }
        }
        Section("Saved on this phone", "Only the code is saved, not your message. Use the bin to delete.") {
            if (saved.isEmpty()) Text("None yet. When a person must review a message, its ticket appears here.", color = t.ink2)
            saved.forEach { s ->
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Column(
                        Modifier.weight(1f).clickable(role = Role.Button) { look(s) }.padding(vertical = 4.dp),
                        verticalArrangement = Arrangement.spacedBy(4.dp),
                    ) {
                        Text(s, fontFamily = FontFamily.Monospace, fontWeight = FontWeight.Bold)
                        Text(answers[s] ?: "Tap for the answer", style = MaterialTheme.typography.bodyMedium, color = t.ink2)
                    }
                    IconButton(onClick = { saved = saved - s; Tickets.all = saved }) {
                        Icon(Icons.Filled.Delete, contentDescription = "Delete $s", tint = t.ink2)
                    }
                }
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun RegistryScreen(modifier: Modifier = Modifier) {
    val t = TabbatTheme.colors
    val scope = rememberCoroutineScope()
    val from = "20 February 2027"
    val to = "27 February 2027"
    var json by remember { mutableStateOf<String?>(null) }
    var reg by remember { mutableStateOf<Registry?>(null) }
    var tamper by rememberSaveable { mutableStateOf(false) }
    var rewritten by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    var refreshing by remember { mutableStateOf(false) }
    // Set when the server could not be reached and the list shown is the copy saved on this phone.
    var savedAt by remember { mutableStateOf<java.time.Instant?>(null) }

    suspend fun build() {
        var j = json ?: return
        try {
            if (tamper) j = j.replaceFirst(from, to)
            val r = Registry.build(j, PhoneRules.get())
            reg = r
            if (!tamper && savedAt == null) {
                rewritten = !Pin.matches(r, Settings.server)
                if (r.ok && !rewritten) { Pin.save(r, Settings.server); SavedList.keep(r, Settings.server) }
            }
        } catch (e: CancellationException) { throw e } catch (e: Exception) { error = e.text() }
    }
    suspend fun load() {
        try { json = Client.registryJSON(); error = null; savedAt = null; build() }
        catch (e: CancellationException) { throw e } catch (e: Exception) {
            // With no connection, show the saved copy. It is checked again here, never saved again.
            val copy = try { SavedList.load(Settings.server) } catch (c: CancellationException) { throw c } catch (_: Exception) { null }
            if (copy != null) { json = copy.registry.source; savedAt = copy.savedAt; error = null; build() }
            else { error = e.text(); reg = null }
        }
    }
    fun refresh() { scope.launch { refreshing = true; try { load() } finally { refreshing = false } } }

    LaunchedEffect(Unit) { load() }
    LaunchedEffect(tamper) { build() }

    PullToRefreshBox(isRefreshing = refreshing, onRefresh = ::refresh, modifier = modifier.fillMaxSize()) {
        Screen {
            Section(footer = "Keys and issuers are invented for the demo. ${pinNote()}") {
                val r = reg
                val e = error
                when {
                    e != null -> Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Icon(Icons.Filled.Warning, contentDescription = null, tint = t.bad, modifier = Modifier.size(20.dp))
                        Text(e, color = t.bad)
                    }
                    r?.wrongKey == true -> {
                        Status("Wrong registry", false)
                        Text("This server's signed list was not started by the registry key built into this app. Do not trust its answers. Check the server address in Settings.")
                    }
                    rewritten -> {
                        Status("The list was rewritten", false)
                        Text("An entry this phone saw before is gone or changed. This also happens when a demo server is reset.")
                        TextButton(onClick = { Pin.forget(Settings.server); rewritten = false; refresh() }) { Text("Trust the new list", color = t.bad) }
                    }
                    r != null -> {
                        Status(if (r.ok) "Chain intact" else "Chain broken", r.ok)
                        savedAt?.let { at ->
                            val old = SavedList.isStale(at)
                            Footnote(
                                "No connection. This is the copy saved on ${SavedList.show(at)}, checked again on this phone." +
                                    if (old) " It is over 7 days old, so newer notices or withdrawals may be missing." else "",
                                if (old) t.warn else t.ink2,
                            )
                        }
                        Text(
                            if (r.ok) "This phone checked all ${r.entries.count()} entries and signatures."
                            else "${if (tamper) "Simulated. " else ""}Entry #${r.problems.firstOrNull()?.seq ?: 0}: ${r.problems.take(2).joinToString(", ") { it.text }}."
                        )
                    }
                    else -> CircularProgressIndicator(Modifier.size(28.dp), color = t.ink2)
                }
                TextButton(onClick = ::refresh, enabled = !refreshing) { Text("Refresh", color = t.ink2) }
            }
            Section(footer = "Changes “$from” to “$to” in this phone's copy only.") {
                Row(
                    Modifier.fillMaxWidth().toggleable(value = tamper, role = Role.Switch) { tamper = it },
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Text("Simulate tampering", modifier = Modifier.weight(1f))
                    Switch(checked = tamper, onCheckedChange = null)
                }
            }
            Section("Signed notices") {
                val r = reg
                r?.notices?.reversed()?.forEach { n -> key(n.seq) { NoticeRow(r, n) } }
            }
        }
    }
}

/** Says whether this build carries the operator's public key. */
private fun pinNote(): String = Pinning.operatorKey?.let { "This app only accepts the registry whose key starts ${it.take(8)}." }
    ?: "This test build has no registry key built in, so it trusts the key the server sends."

@Composable
private fun Status(s: String, ok: Boolean) {
    val c = if (ok) TabbatTheme.colors.brand else TabbatTheme.colors.bad
    Row(Modifier.testTag("chain"), horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
        Icon(if (ok) Icons.Filled.CheckCircle else Icons.Filled.Warning, contentDescription = null, tint = c)
        Text(s, color = c, style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold, modifier = Modifier.semantics { heading() })
    }
}

@Composable
private fun NoticeRow(r: Registry, n: Entry) {
    var open by rememberSaveable { mutableStateOf(false) }
    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
        Row(
            Modifier.fillMaxWidth()
                .clickable(role = Role.Button, onClickLabel = if (open) "Hide" else "Show") { open = !open }
                .semantics { stateDescription = if (open) "Expanded" else "Collapsed" },
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                Text(n.fields["title"] ?: "", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold)
                Footnote("${r.issuerName(n.actor)} · ${r.status(n).replace("-", " ")}")
            }
            Icon(if (open) Icons.Filled.KeyboardArrowUp else Icons.Filled.KeyboardArrowDown, contentDescription = null, tint = TabbatTheme.colors.ink2)
        }
        if (open) {
            SelectionContainer { Text(n.fields["text"] ?: "") }
            Footnote("${n.fields["checkCode"] ?: ""} · entry #${n.seq} · signed ${Dates.show(n.ts)}")
        }
    }
}
