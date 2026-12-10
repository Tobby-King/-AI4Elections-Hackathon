package com.tenxbrains.tabbat

import android.content.Intent
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalFocusManager
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.SystemBarStyle
import androidx.activity.enableEdgeToEdge
import android.graphics.Color as AndroidColor
import androidx.compose.runtime.DisposableEffect
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.core.splashscreen.SplashScreen.Companion.installSplashScreen
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.consumeWindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.Email
import androidx.compose.material.icons.filled.Home
import androidx.compose.material.icons.filled.Menu
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material3.IconButton
import androidx.activity.compose.BackHandler
import androidx.compose.material.icons.filled.Lock
import androidx.compose.material3.CenterAlignedTopAppBar
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.NavigationBarItemDefaults
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.ExperimentalComposeUiApi
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.testTagsAsResourceId
import androidx.lifecycle.ViewModelProvider

private class Tab(val label: String, val title: String, val icon: ImageVector)

private val tabs = listOf(
    Tab("Home", "", Icons.Filled.Home),
    Tab("Check", "Check a message", Icons.Filled.CheckCircle),
    Tab("Tickets", "Tickets", Icons.Filled.Email),
    Tab("Registry", "Registry", Icons.Filled.Lock),
    Tab("More", "More", Icons.Filled.Menu),
)
private const val HOME = 0
private const val CHECK = 1
private const val MORE = 4

class MainActivity : ComponentActivity() {
    private lateinit var check: CheckModel
    /** A tab asked for by an intent, picked up by the UI. */
    private var wanted by mutableStateOf<Int?>(null)
    /** "--ez intro true" shows the introduction again; false skips it, for tests and screenshots. */
    private var introWanted: Boolean? = null

    @OptIn(ExperimentalMaterial3Api::class, ExperimentalComposeUiApi::class)
    override fun onCreate(savedInstanceState: Bundle?) {
        Settings.init(this)
        installSplashScreen()
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        check = ViewModelProvider(this)[CheckModel::class.java]
        // After rotation the intent is the same one, so it must not be handled twice.
        if (savedInstanceState == null) handle(intent)

        setContent {
            var theme by rememberSaveable { mutableStateOf(Settings.theme) }
            val dark = when (theme) { "light" -> false; "dark" -> true; else -> isSystemInDarkTheme() }
            // Status bar icons follow the app's theme, which can differ from the phone's.
            DisposableEffect(dark) {
                val bars = if (dark) SystemBarStyle.dark(AndroidColor.TRANSPARENT) else SystemBarStyle.light(AndroidColor.TRANSPARENT, AndroidColor.TRANSPARENT)
                enableEdgeToEdge(bars, bars)
                onDispose {}
            }
            TabbatTheme(dark) {
                val c = TabbatTheme.colors
                var intro by rememberSaveable { mutableStateOf(introWanted ?: !Settings.onboarded) }
                if (intro) {
                    Onboarding(done = { Settings.onboarded = true; intro = false })
                    return@TabbatTheme
                }
                val focus = LocalFocusManager.current
                var tab by rememberSaveable { mutableIntStateOf(HOME) }
                LaunchedEffect(wanted) { wanted?.let { tab = it; wanted = null } }
                // A page opened from More: a website path, or SETTINGS_PAGE.
                var page by rememberSaveable { mutableStateOf<String?>(null) }
                LaunchedEffect(tab) { if (tab == CHECK) check.useDefault() }
                BackHandler(enabled = tab == MORE && page != null) { page = null }
                Scaffold(
                    modifier = Modifier.semantics { testTagsAsResourceId = true },
                    containerColor = c.bg,
                    topBar = {
                        // Home shows the logo instead of a title bar.
                        val open = page.takeIf { tab == MORE }
                        if (tab != HOME) CenterAlignedTopAppBar(
                            title = { Text(open?.let { pageTitle(it) } ?: tabs[tab].title) },
                            navigationIcon = {
                                if (open != null) IconButton(onClick = { page = null }) {
                                    Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "Back")
                                }
                            },
                            colors = TopAppBarDefaults.centerAlignedTopAppBarColors(containerColor = c.bg, titleContentColor = c.ink),
                        )
                    },
                    bottomBar = {
                        NavigationBar(containerColor = c.tile) {
                            tabs.forEachIndexed { i, t ->
                                NavigationBarItem(
                                    selected = tab == i, onClick = { if (tab == i && i == MORE) page = null; tab = i },
                                    icon = { Icon(t.icon, contentDescription = null) }, label = { Text(t.label) },
                                    colors = NavigationBarItemDefaults.colors(
                                        selectedIconColor = c.brand, selectedTextColor = c.brand, indicatorColor = c.tile2,
                                        unselectedIconColor = c.ink2, unselectedTextColor = c.ink2,
                                    ),
                                )
                            }
                        }
                    },
                ) { padding ->
                    // A tap anywhere outside a text field closes the keyboard. Buttons and fields still get their taps.
                    Box(Modifier.fillMaxSize().padding(padding).consumeWindowInsets(padding).imePadding()
                        .pointerInput(Unit) { detectTapGestures { focus.clearFocus() } }) {
                        when (tab) {
                            HOME -> HomeScreen(
                                onCheck = { tab = CHECK },
                                onCheckText = { check.receive(it, fromShare = false, autoRun = false); tab = CHECK },
                                onTickets = { tab = 2 }, onRegistry = { tab = 3 },
                            )
                            CHECK -> CheckScreen(check)
                            2 -> TicketsScreen()
                            3 -> RegistryScreen()
                            else -> when (val p = page) {
                                null -> MoreScreen(onOpen = { page = it })
                                SETTINGS_PAGE -> SettingsScreen(theme, onTheme = { theme = it; Settings.theme = it }, onIntro = { intro = true })
                                else -> WebPageScreen(p, theme)
                            }
                        }
                    }
                }
            }
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        handle(intent)
    }

    private fun handle(i: Intent?) {
        if (i == null || (i.flags and Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0) return
        // Shared or selected text is only filled in. Nothing is sent until Check is tapped.
        val shared = when (i.action) {
            Intent.ACTION_SEND -> (i.getCharSequenceExtra(Intent.EXTRA_TEXT) ?: i.getCharSequenceExtra(Intent.EXTRA_SUBJECT))?.toString()
            Intent.ACTION_PROCESS_TEXT -> i.getCharSequenceExtra(Intent.EXTRA_PROCESS_TEXT)?.toString()
            else -> null
        }
        if (shared != null) {
            check.receive(shared, fromShare = true, autoRun = false)
            wanted = CHECK
            return
        }
        // For demos and screenshots: adb shell am start -n com.tenxbrains.tabbat/.MainActivity --ei tab 2 --es check "..." --es server "..."
        if (i.hasExtra("intro")) introWanted = i.getBooleanExtra("intro", false)
        i.getStringExtra("server")?.let { s -> Settings.clean(s)?.let { Settings.server = it } }
        if (i.hasExtra("tab")) wanted = i.getIntExtra("tab", HOME).coerceIn(0, tabs.lastIndex)
        i.getStringExtra("check")?.let {
            check.receive(it, fromShare = false, autoRun = true)
            wanted = CHECK
        }
    }
}
