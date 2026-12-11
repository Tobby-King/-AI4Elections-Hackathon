package com.tenxbrains.tabbat

import android.content.Context
import android.content.SharedPreferences
import kotlinx.serialization.Serializable
import kotlinx.serialization.builtins.ListSerializer
import kotlinx.serialization.builtins.serializer
import java.io.File
import java.net.URI
import java.time.Duration
import java.time.Instant
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.util.Locale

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

    /** Also deletes the saved copy, so the phone trusts nothing it kept from this server. */
    fun forget(server: String) {
        Settings.store.edit().remove(key(server)).commit()
        SavedList.forget(server)
    }
}

/**
 * The last signed list that passed every check on this phone, kept so messages can be checked with no connection.
 * Only a list that passed the full check (built-in key, signatures, hash chain, and the newest entry seen before)
 * is saved. On reading it back, every check runs again; a copy that fails is ignored and deleted.
 */
object SavedList {
    /** Older than this, answers warn that newer notices or withdrawals may be missing. */
    val MAX_AGE: Duration = Duration.ofDays(7)

    data class Copy(val registry: Registry, val savedAt: Instant)

    @Serializable private data class Saved(val server: String, val savedAt: String, val registry: String)

    val folder: File get() = File(Settings.app.filesDir, "signed-lists")

    private fun file(server: String, dir: File) = File(dir, Registry.sha256(server).take(24) + ".json")

    /** Saves the list only if it passed every check. Returns whether it was saved. */
    fun keep(
        reg: Registry, server: String, at: Instant = Instant.now(), dir: File = folder,
        pinOk: (Registry) -> Boolean = { Pin.matches(it, server) },
    ): Boolean {
        if (!reg.ok || reg.wrongKey || !pinOk(reg)) return false
        return try {
            dir.mkdirs()
            val tmp = File(dir, "saving-${System.nanoTime()}.tmp")
            tmp.writeText(json.encodeToString(Saved.serializer(), Saved(server, at.toString(), reg.source)))
            tmp.renameTo(file(server, dir)) || run { tmp.delete(); false }
        } catch (_: Exception) { false }
    }

    /** The saved copy for this server, checked again from the start, or null. */
    suspend fun load(
        server: String, dir: File = folder,
        verify: suspend (String) -> Registry = { Registry.build(it, PhoneRules.get()) },
        pinOk: (Registry) -> Boolean = { Pin.matches(it, server) },
    ): Copy? {
        val f = file(server, dir)
        if (!f.isFile) return null
        val copy = try {
            val s = json.decodeFromString(Saved.serializer(), f.readText())
            val reg = verify(s.registry)
            if (s.server == server && reg.ok && !reg.wrongKey && pinOk(reg)) Copy(reg, Instant.parse(s.savedAt)) else null
        } catch (e: kotlinx.coroutines.CancellationException) {
            throw e
        } catch (_: Exception) { null }
        if (copy == null) f.delete()
        return copy
    }

    fun forget(server: String, dir: File = folder) { runCatching { file(server, dir).delete() } }

    fun isStale(savedAt: Instant, now: Instant = Instant.now()): Boolean = Duration.between(savedAt, now) > MAX_AGE

    /** Whole days, for the warning on an old copy. */
    fun days(savedAt: Instant, now: Instant = Instant.now()): Long = maxOf(0, Duration.between(savedAt, now).toDays())

    private val shown = DateTimeFormatter.ofPattern("d MMM, HH:mm", Locale.forLanguageTag("en-NG")).withZone(ZoneId.of("Africa/Lagos"))

    /** "11 Dec, 14:02", in Nigerian time like every other date in the app. */
    fun show(at: Instant): String = shown.format(at)
}
