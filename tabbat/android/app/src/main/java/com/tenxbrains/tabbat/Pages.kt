package com.tenxbrains.tabbat

import android.annotation.SuppressLint
import android.content.Intent
import android.graphics.Bitmap
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.KeyboardArrowRight
import androidx.compose.material.icons.automirrored.filled.List
import androidx.compose.material.icons.filled.Create
import androidx.compose.material.icons.filled.Info
import androidx.compose.material.icons.filled.Notifications
import androidx.compose.material.icons.filled.Person
import androidx.compose.material.icons.filled.Phone
import androidx.compose.material.icons.filled.Settings
import androidx.compose.material.icons.filled.Share
import androidx.compose.material.icons.filled.Star
import androidx.compose.material.icons.filled.Warning
import androidx.compose.material3.Icon
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.toArgb
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.core.net.toUri

/** A website page shown inside the app. */
data class WebPage(val path: String, val title: String, val blurb: String, val icon: ImageVector)

/** Every website page that has no screen of its own in the app, grouped like the website's sidebar. */
val webPages: List<Pair<String, List<WebPage>>> = listOf(
    "For voters" to listOf(
        WebPage("/phone", "Basic Phone", "Check by SMS or USSD", Icons.Filled.Phone),
        WebPage("/social", "Social Feed", "Tag @TabbatCheck under a post", Icons.Filled.Share),
    ),
    "For teams" to listOf(
        WebPage("/monitor", "Monitoring", "See rumours as they spread", Icons.Filled.Notifications),
        WebPage("/review", "Fact-Checkers", "Rate claims nobody signed", Icons.Filled.Person),
        WebPage("/issuer", "Issuer Console", "Sign and withdraw notices", Icons.Filled.Create),
    ),
    "Public record" to listOf(
        WebPage("/ai", "Ask Tabbat", "Questions about the election", Icons.Filled.Star),
        WebPage("/dashboard", "Dashboard", "What people are checking", Icons.AutoMirrored.Filled.List),
        WebPage("/transparency", "Transparency", "What Tabbat kept and got wrong", Icons.Filled.Info),
    ),
)

const val SETTINGS_PAGE = "settings"

fun pageTitle(key: String): String =
    if (key == SETTINGS_PAGE) "Settings" else webPages.flatMap { it.second }.firstOrNull { it.path == key }?.title ?: "Tabbat"

@Composable
fun MoreScreen(onOpen: (String) -> Unit, modifier: Modifier = Modifier) {
    Column(modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        webPages.forEach { (group, pages) ->
            Section(group) { pages.forEach { p -> PageRow(p.icon, p.title, p.blurb) { onOpen(p.path) } } }
        }
        Section("App") { PageRow(Icons.Filled.Settings, "Settings", "Theme, language, server, privacy") { onOpen(SETTINGS_PAGE) } }
        Footnote("Website pages load from your Tabbat server. The phone checks signatures only on the Check and Registry screens.")
    }
}

@Composable
private fun PageRow(icon: ImageVector, title: String, blurb: String, onClick: () -> Unit) {
    val t = TabbatTheme.colors
    Row(
        Modifier.fillMaxWidth().clickable(role = Role.Button, onClick = onClick).padding(vertical = 6.dp),
        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Icon(icon, contentDescription = null, tint = t.brand, modifier = Modifier.size(22.dp))
        Column(Modifier.weight(1f)) {
            Text(title, fontWeight = FontWeight.SemiBold)
            Text(blurb, style = MaterialTheme.typography.bodySmall, color = t.ink2)
        }
        Icon(Icons.AutoMirrored.Filled.KeyboardArrowRight, contentDescription = null, tint = t.ink2)
    }
}

/**
 * A website page in a WebView. The user agent carries "TabbatApp/<theme>" so the site hides its own
 * navigation and uses the app's theme. Links to other sites open in the browser.
 */
@SuppressLint("SetJavaScriptEnabled")
@Composable
fun WebPageScreen(path: String, theme: String, modifier: Modifier = Modifier) {
    val t = TabbatTheme.colors
    val origin = Settings.server
    var loading by remember { mutableStateOf(true) }
    var failed by remember { mutableStateOf(false) }
    var canBack by remember { mutableStateOf(false) }
    var web by remember { mutableStateOf<WebView?>(null) }
    BackHandler(enabled = canBack) { web?.goBack() }

    Box(modifier.fillMaxSize()) {
        key(path, theme, origin) {
            AndroidView(
                modifier = Modifier.fillMaxSize(),
                factory = { ctx ->
                    WebView(ctx).apply {
                        settings.javaScriptEnabled = true
                        settings.domStorageEnabled = true
                        settings.userAgentString = "${settings.userAgentString} TabbatApp/$theme"
                        setBackgroundColor(t.bg.toArgb())
                        webViewClient = object : WebViewClient() {
                            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                                val url = request.url.toString()
                                if (url == origin || url.startsWith("$origin/")) return false
                                runCatching { view.context.startActivity(Intent(Intent.ACTION_VIEW, url.toUri())) }
                                return true
                            }
                            override fun onPageStarted(view: WebView, url: String?, favicon: Bitmap?) { loading = true; failed = false }
                            override fun onPageFinished(view: WebView, url: String?) { loading = false; canBack = view.canGoBack() }
                            override fun onReceivedError(view: WebView, request: WebResourceRequest, error: WebResourceError) {
                                if (request.isForMainFrame) failed = true
                            }
                        }
                        loadUrl(origin + path)
                        web = this
                    }
                },
                onRelease = { it.destroy() },
            )
        }
        if (loading && !failed) LinearProgressIndicator(Modifier.fillMaxWidth(), color = t.brand, trackColor = t.tile2)
        if (failed) {
            Column(Modifier.fillMaxSize().padding(16.dp)) {
                Column(Modifier.tile(), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                        Icon(Icons.Filled.Warning, contentDescription = null, tint = t.bad)
                        Text("Cannot reach Tabbat.", color = t.bad, fontWeight = FontWeight.SemiBold)
                    }
                    Text("Check your internet and the server address in Settings.")
                    LimeButton("Try again", onClick = { failed = false; web?.reload() })
                }
            }
        }
    }
}
