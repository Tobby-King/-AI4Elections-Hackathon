package com.tenxbrains.tabbat

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.selection.toggleable
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.ArrowDropDown
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.SegmentedButton
import androidx.compose.material3.SegmentedButtonDefaults
import androidx.compose.material3.SingleChoiceSegmentedButtonRow
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp

private val themes = listOf("system" to "System", "light" to "Light", "dark" to "Dark")

private fun Lang?.choice(): String = when {
    this == null -> "Auto"
    reviewed -> label
    else -> "$label (draft translation)"
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun SettingsScreen(theme: String, onTheme: (String) -> Unit, onIntro: () -> Unit = {}, modifier: Modifier = Modifier) {
    val t = TabbatTheme.colors
    val context = LocalContext.current
    val version = remember {
        runCatching { context.packageManager.getPackageInfo(context.packageName, 0).versionName }.getOrNull() ?: "?"
    }
    var lang by rememberSaveable { mutableStateOf(Settings.defaultLang) }
    var langOpen by remember { mutableStateOf(false) }
    var speak by rememberSaveable { mutableStateOf(Settings.speakAnswers) }
    var server by rememberSaveable { mutableStateOf(Settings.server) }
    var serverNote by rememberSaveable { mutableStateOf<String?>(null) }
    var tickets by remember { mutableStateOf(Tickets.all.size) }
    var ask by rememberSaveable { mutableStateOf<String?>(null) } // "tickets" or "pin"
    var dataNote by rememberSaveable { mutableStateOf<String?>(null) }

    Screen(modifier) {
        Section("Appearance") {
            SingleChoiceSegmentedButtonRow(Modifier.fillMaxWidth()) {
                themes.forEachIndexed { i, (key, name) ->
                    SegmentedButton(
                        selected = theme == key,
                        onClick = { onTheme(key) },
                        shape = SegmentedButtonDefaults.itemShape(index = i, count = themes.size),
                        colors = SegmentedButtonDefaults.colors(
                            activeContainerColor = t.lime, activeContentColor = t.onLime, activeBorderColor = t.ink2,
                            inactiveContainerColor = t.tile, inactiveContentColor = t.ink, inactiveBorderColor = t.ink2,
                        ),
                        label = { Text(name) },
                    )
                }
            }
        }

        Section("Answers", "Uses your phone's text-to-speech voice.") {
            Box {
                Row(
                    Modifier.fillMaxWidth().clickable(role = Role.DropdownList) { langOpen = true }.padding(vertical = 4.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Text("Answer language", modifier = Modifier.weight(1f))
                    Text(lang.choice(), color = t.ink2)
                    Icon(Icons.Filled.ArrowDropDown, contentDescription = null, tint = t.ink2)
                }
                DropdownMenu(expanded = langOpen, onDismissRequest = { langOpen = false }) {
                    (listOf<Lang?>(null) + Lang.entries).forEach { l ->
                        DropdownMenuItem(
                            text = { Text(l.choice()) },
                            onClick = { lang = l; Settings.defaultLang = l; langOpen = false },
                        )
                    }
                }
            }
            Row(
                Modifier.fillMaxWidth().toggleable(value = speak, role = Role.Switch) { speak = it; Settings.speakAnswers = it },
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text("Read answers aloud", modifier = Modifier.weight(1f))
                Switch(
                    checked = speak, onCheckedChange = null,
                    colors = SwitchDefaults.colors(checkedTrackColor = t.lime, checkedThumbColor = t.onLime),
                )
            }
        }

        Section("Server", "Use only a server you trust. It sees every message you check.\nOn the Android emulator, 10.0.2.2 is your computer.") {
            OutlinedTextField(
                value = server, onValueChange = { server = it }, singleLine = true,
                placeholder = { Text("https://…") },
                keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.None, autoCorrectEnabled = false, keyboardType = KeyboardType.Uri),
                modifier = Modifier.fillMaxWidth(),
            )
            LimeButton("Save address", onClick = {
                val s = Settings.clean(server)
                if (s != null) { Settings.server = s; server = s; serverNote = "Saved." }
                else serverNote = "Use https. Plain http works only on your own network."
            })
            TextButton(onClick = {
                Settings.server = Settings.DEFAULT_SERVER; server = Settings.DEFAULT_SERVER; serverNote = "Reset to the default address."
            }) { Text("Reset to default", color = t.ink2) }
            serverNote?.let { Text(it, style = MaterialTheme.typography.bodySmall) }
        }

        Section("Data on this phone") {
            Text("Saved tickets: $tickets")
            TextButton(onClick = { ask = "tickets" }, enabled = tickets > 0) { Text("Clear tickets", color = t.bad) }
            TextButton(onClick = { ask = "pin" }) { Text("Forget the trusted list", color = t.bad) }
            dataNote?.let { Text(it, style = MaterialTheme.typography.bodySmall) }
        }

        TextButton(onClick = onIntro) { Text("Show the introduction", color = t.brand) }

        Section("Photo credits") {
            OnboardingCredits.full.forEach { (text, link) ->
                TextButton(onClick = { runCatching { context.startActivity(android.content.Intent(android.content.Intent.ACTION_VIEW, android.net.Uri.parse(link))) } }) {
                    Text(text, color = t.ink2, style = MaterialTheme.typography.bodySmall)
                }
            }
        }

        Section("What this is") {
            Text("A hackathon prototype by 10x Brains. The notices, keys and the date 20 February 2027 are invented. INEC has not endorsed it. Do not use it for real voting decisions.")
        }
        Section("How answers work") {
            Text("Only a signature can say official. Only a person can say a claim is false. If neither exists, the message goes to people.")
            Text("Matching misses most known rumours: the final test found 11 of 144. “In review” does not mean true or false.")
        }
        Section("Privacy") {
            Text("The text you check is sent to the server set above. Text that matches nothing is partly redacted and kept for 30 days by default. Names and addresses may remain. This phone keeps ticket codes, settings, a marker of the last signed list, and a copy of the last signed list that passed its checks, for checking with no connection. That list holds only public signed notices. It does not save messages.")
        }

        Text("Tabbat $version", style = MaterialTheme.typography.bodySmall, color = t.ink2, modifier = Modifier.padding(horizontal = 18.dp))
        DemoNotice()
    }

    ask?.let { which ->
        val clear = which == "tickets"
        AlertDialog(
            onDismissRequest = { ask = null },
            title = { Text(if (clear) "Clear saved tickets?" else "Forget the trusted list?") },
            text = {
                Text(
                    if (clear) "The ticket codes on this phone will be deleted. You can still look a ticket up if you have its code."
                    else "The phone will trust the next list it downloads from this server, as on first use. The saved copy for checking with no connection is deleted too."
                )
            },
            confirmButton = {
                TextButton(onClick = {
                    if (clear) { Tickets.all = emptyList(); tickets = 0; dataNote = "Tickets cleared." }
                    else { Pin.forget(Settings.server); dataNote = "Trusted list forgotten." }
                    ask = null
                }) { Text(if (clear) "Clear" else "Forget", color = t.bad) }
            },
            dismissButton = { TextButton(onClick = { ask = null }) { Text("Cancel", color = t.ink2) } },
            containerColor = t.tile,
        )
    }
}
