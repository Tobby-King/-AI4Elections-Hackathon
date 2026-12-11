package com.tenxbrains.tabbat

import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.res.painterResource
import androidx.compose.material.icons.filled.Lock
import androidx.compose.material.icons.filled.Info
import androidx.compose.material.icons.filled.Edit
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.background
import androidx.compose.foundation.Image
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.DateRange
import androidx.compose.material.icons.filled.Email
import androidx.compose.material.icons.automirrored.filled.KeyboardArrowRight
import androidx.compose.material.icons.filled.Search
import androidx.compose.material.icons.filled.Warning
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalClipboard
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.launch
import kotlin.coroutines.cancellation.CancellationException

@Composable
fun HomeScreen(onCheck: () -> Unit, onCheckText: (String) -> Unit, onTickets: () -> Unit, onRegistry: () -> Unit, modifier: Modifier = Modifier) {
    val t = TabbatTheme.colors
    val context = LocalContext.current
    val clipboard = LocalClipboard.current
    val scope = rememberCoroutineScope()
    var reg by remember { mutableStateOf<Registry?>(null) }
    var rewritten by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    // When the server cannot be reached: when the signed list saved on this phone was fetched.
    var savedAt by remember { mutableStateOf<java.time.Instant?>(null) }
    var attempt by remember { mutableIntStateOf(0) }
    val tickets = Tickets.all

    // The Signed list screen is the one that saves the pin.
    LaunchedEffect(attempt) {
        error = null
        try {
            val r = Registry.build(Client.registryJSON(), PhoneRules.get())
            rewritten = !Pin.matches(r, Settings.server)
            SavedList.keep(r, Settings.server) // only if it passed every check, for checking with no connection
            reg = r; savedAt = null
        } catch (e: CancellationException) { throw e } catch (e: Exception) {
            reg = null; error = e.message ?: e.toString()
            savedAt = try { SavedList.load(Settings.server)?.savedAt } catch (c: CancellationException) { throw c } catch (_: Exception) { null }
        }
    }

    Column(
        modifier.fillMaxSize().verticalScroll(rememberScrollState()).statusBarsPadding().padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        // Logo and one line, then straight to the action.
        Column(Modifier.fillMaxWidth().padding(top = 8.dp), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Image(painterResource(R.drawable.logo), contentDescription = "Tabbat", modifier = Modifier.size(88.dp))
            Text("Did INEC really send this?", fontSize = 26.sp, lineHeight = 32.sp, fontWeight = FontWeight.Bold, textAlign = TextAlign.Center, modifier = Modifier.semantics { heading() })
            Text("Check before you forward.", style = MaterialTheme.typography.bodyLarge, color = t.ink2)
        }

        LimeButton("Check a message", onClick = onCheck)
        OutlinedButton(
            onClick = {
                scope.launch {
                    val s = clipboard.getClipEntry()?.clipData?.takeIf { it.itemCount > 0 }?.getItemAt(0)?.coerceToText(context)?.toString()
                    if (s.isNullOrBlank()) onCheck() else onCheckText(s)
                }
            },
            shape = CircleShape, modifier = Modifier.fillMaxWidth().heightIn(min = 50.dp),
        ) { Text("Paste and check", color = t.ink, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold) }

        // One line about the signed list; the Registry tab has the details.
        Row(
            Modifier.tile().clickable(role = Role.Button, onClickLabel = "Open signed list", onClick = onRegistry),
            verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            val r = reg
            val e = error
            Box(Modifier.weight(1f)) {
                val at = savedAt
                when {
                    e != null && at != null -> Column {
                        val old = SavedList.isStale(at)
                        StatusLine("Offline · signed list saved ${SavedList.show(at)}", Icons.Filled.Warning, if (old) t.warn else t.ink)
                        Footnote(if (old) "Over 7 days old. Checks still work, but may miss newer notices." else "Checks still work with this copy.")
                    }
                    e != null -> StatusLine("Can't reach the server", Icons.Filled.Warning, t.bad)
                    r == null -> CircularProgressIndicator(Modifier.size(22.dp), color = t.ink2, strokeWidth = 2.dp)
                    r?.wrongKey == true -> StatusLine("Signed list is from another registry", Icons.Filled.Warning, t.bad)
                    rewritten -> StatusLine("Signed list was rewritten", Icons.Filled.Warning, t.bad)
                    r.ok -> StatusLine("Signed list checked · ${r.notices.count { r.status(it) == "current" }} notices", Icons.Filled.CheckCircle, t.brand)
                    else -> StatusLine("Signed list is broken", Icons.Filled.Warning, t.bad)
                }
            }
            if (error != null) TextButton(onClick = { attempt++ }) { Text("Retry", color = t.ink2) }
            else Icon(Icons.AutoMirrored.Filled.KeyboardArrowRight, contentDescription = null, tint = t.ink2)
        }

        if (tickets.isNotEmpty()) {
            Row(
                Modifier.tile().clickable(role = Role.Button, onClick = onTickets),
                verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                Icon(Icons.Filled.Email, contentDescription = null, tint = t.ink2)
                Text("${tickets.size} waiting for fact-checkers", modifier = Modifier.weight(1f), fontWeight = FontWeight.SemiBold)
                Icon(Icons.AutoMirrored.Filled.KeyboardArrowRight, contentDescription = null, tint = t.ink2)
            }
        }

        // How it works, as three icons instead of paragraphs.
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            Step(Icons.Filled.Edit, "Paste", Modifier.weight(1f))
            Step(Icons.Filled.Search, "Compare", Modifier.weight(1f))
            Step(Icons.Filled.Lock, "Verify on phone", Modifier.weight(1f))
        }

        Row(Modifier.tile(), horizontalArrangement = Arrangement.spacedBy(10.dp), verticalAlignment = Alignment.CenterVertically) {
            Icon(Icons.Filled.Info, contentDescription = null, tint = t.warn)
            Text("INEC never asks for your PVC number, BVN or money by message.", style = MaterialTheme.typography.bodyMedium)
        }

        DemoNotice()
    }
}

@Composable
private fun Step(icon: ImageVector, label: String, modifier: Modifier) {
    val t = TabbatTheme.colors
    Column(
        modifier.background(t.tile, RoundedCornerShape(18.dp)).padding(vertical = 16.dp, horizontal = 6.dp),
        horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        Icon(icon, contentDescription = null, tint = t.brand, modifier = Modifier.size(26.dp))
        Text(label, style = MaterialTheme.typography.labelLarge, textAlign = TextAlign.Center)
    }
}

@Composable
private fun StatusLine(s: String, icon: ImageVector, color: Color) {
    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
        Icon(icon, contentDescription = null, tint = color, modifier = Modifier.size(20.dp))
        Text(s, color = color, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold)
    }
}

