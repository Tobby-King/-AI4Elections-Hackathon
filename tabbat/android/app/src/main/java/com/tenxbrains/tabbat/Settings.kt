package com.tenxbrains.tabbat

import android.content.Context
import android.content.SharedPreferences
import kotlinx.serialization.Serializable
import kotlinx.serialization.builtins.ListSerializer
import kotlinx.serialization.builtins.serializer
import java.net.URI

/** Settings kept on this phone. */
object Settings {
    /** Debug: http://10.0.2.2:3000, the host computer seen from the emulator. Release: the hosted demo. */
    const val DEFAULT_SERVER = BuildConfig.DEFAULT_SERVER
    const val MAX_LENGTH = 4000

    @Volatile private var context: Context? = null
    @Volatile private var prefs: SharedPreferences? = null

    /** MainActivity calls this first. */
    fun init(context: Context) {
        val app = context.applicationContext ?: context
        this.context = app
        prefs = app.getSharedPreferences("tabbat", Context.MODE_PRIVATE)
    }

    val app: Context get() = context ?: error("Settings.init was not called.")
    internal val store: SharedPreferences get() = prefs ?: error("Settings.init was not called.")

    var server: String
        get() = store.getString("server", null) ?: DEFAULT_SERVER
        set(value) { store.edit().putString("server", value).apply() }

    /** "system", "light" or "dark". */
    var theme: String
        get() = store.getString("theme", null) ?: "system"
        set(value) { store.edit().putString("theme", value).apply() }

    /** Answer language picked in Settings; null means Auto (the server detects it). */
    var defaultLang: Lang?
        get() = store.getString("lang", null)?.let { c -> Lang.entries.firstOrNull { it.code == c } }
        set(value) { store.edit().putString("lang", value?.code).apply() }

    /** The introduction has been seen. */
    var onboarded: Boolean
        get() = store.getBoolean("onboarded", false)
        set(value) { store.edit().putBoolean("onboarded", value).apply() }

    /** Read each answer aloud when it arrives. */
    var speakAnswers: Boolean
        get() = store.getBoolean("speak", false)
        set(value) { store.edit().putBoolean("speak", value).apply() }

    /** Accepts https anywhere, and plain http only on this device or the local network. */
    fun clean(raw: String): String? {
        var s = raw.trim()
        while (s.endsWith("/")) s = s.dropLast(1)
        val u = try { URI(s) } catch (_: Exception) { return null }
        val scheme = u.scheme?.lowercase() ?: return null
        val host = u.host?.lowercase() ?: return null
        if (host.isEmpty() || u.rawUserInfo != null || u.rawQuery != null || u.rawFragment != null || u.isOpaque) return null
        if (!u.rawPath.isNullOrEmpty()) return null
        if (scheme == "https") return s
        return if (scheme == "http" && isLocal(host)) s else null
    }

    fun isLocal(host: String): Boolean {
        if (host == "localhost" || host.endsWith(".local")) return true
        val parts = host.split(".")
        val p = parts.mapNotNull { it.toUByteOrNull()?.toInt() }
        if (p.size != 4 || parts.size != 4) return false
        return p[0] == 127 || p[0] == 10 || (p[0] == 192 && p[1] == 168) || (p[0] == 172 && p[1] in 16..31)
    }
}

/** Ticket codes kept on this phone. Message text is never saved. */
object Tickets {
    private val list = ListSerializer(String.serializer())

    var all: List<String>
        get() = Settings.store.getString("tickets", null)?.let { runCatching { json.decodeFromString(list, it) }.getOrNull() } ?: emptyList()
        set(value) { Settings.store.edit().putString("tickets", json.encodeToString(list, value.take(50))).apply() }

    @Synchronized fun add(code: String) { all = listOf(code) + all.filter { it != code } }
}

/** Remembers the newest entry seen from a server. A later list must still contain it. */
object Pin {
    @Serializable private data class Saved(val seq: Int, val hash: String)

    private fun key(server: String) = "pin.$server"

    fun matches(r: Registry, server: String): Boolean {
        val p = Settings.store.getString(key(server), null)?.let { runCatching { json.decodeFromString(Saved.serializer(), it) }.getOrNull() }
            ?: return true
        return p.seq >= 0 && p.seq < r.entries.size && r.entries[p.seq].hash == p.hash
    }

    fun save(r: Registry, server: String) {
        val h = r.head ?: return
        Settings.store.edit().putString(key(server), json.encodeToString(Saved.serializer(), Saved(h.seq, h.hash))).commit()
    }

    fun forget(server: String) { Settings.store.edit().remove(key(server)).commit() }
}
