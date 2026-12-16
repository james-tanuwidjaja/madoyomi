package madoyomi.core.downloads

/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import io.github.oshai.kotlinlogging.KotlinLogging
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import madoyomi.core.error.ErrorCode
import madoyomi.core.error.MadoyomiException
import suwayomi.tachidesk.server.ApplicationDirs
import uy.kohesive.injekt.injectLazy
import java.io.File
import java.nio.file.AtomicMoveNotSupportedException
import java.nio.file.Files
import java.nio.file.StandardCopyOption

/**
 * The download settings (Settings → Downloads), for both kinds, kept by the backend in
 * `<data dir>/downloads.json` because the backend applies them.
 */
@Serializable
data class DownloadSettings(
    /** Downloads at once, all sources and both kinds together (1 to 10). */
    val maxParallel: Int = 3,
    /** Downloads at once from one source (1 to 3). */
    val perSource: Int = 1,
    /**
     * Queue the new chapters a library update check finds, for the entries in categories with Downloads on (upstream's
     * `includeInDownload` rule). Off on a fresh install (the user's decision).
     */
    val autoDownload: Boolean = false,
    /** The ffmpeg to download HLS episodes with ("": [DownloadTools]' own search). */
    val ffmpegPath: String = "",
    /** The yt-dlp to fall back on when ffmpeg fails ("": [DownloadTools]' own search). */
    val ytDlpPath: String = "",
    /**
     * The downloads folder of one's choice, an absolute path ("": `<data dir>/downloads`). Changed only
     * through [DownloadsFolder.change], which moves what is downloaded or starts an empty folder.
     */
    val folder: String = "",
    /**
     * Download ahead (since 0.4.0): opening a chapter or playing an episode of a library title queues the next this
     * many unread chapters or unwatched episodes after it. 0 is off (the default); otherwise one of [AHEAD].
     */
    val downloadAhead: Int = 0,
    /** Delete a downloaded chapter once it was read to the end in the reader and left (bookmarked ones kept). Since 0.4.0. */
    val deleteAfterReading: Boolean = false,
    /** Delete a downloaded episode once it was watched in the player and playback ended (bookmarked ones kept). Since 0.4.0. */
    val deleteAfterWatching: Boolean = false,
) {
    /** Only the fields that aren't null change ([DownloadSettingsStore.update]); a blank path clears it. */
    data class Patch(
        val maxParallel: Int? = null,
        val perSource: Int? = null,
        val autoDownload: Boolean? = null,
        val ffmpegPath: String? = null,
        val ytDlpPath: String? = null,
        val downloadAhead: Int? = null,
        val deleteAfterReading: Boolean? = null,
        val deleteAfterWatching: Boolean? = null,
    )

    companion object {
        val PARALLEL = 1..10
        val PER_SOURCE = 1..3

        /** Download ahead's choices: off, then how many items. */
        val AHEAD = listOf(0, 2, 3, 5, 10)
    }
}

/**
 * Where the [DownloadSettings] live: `<data dir>/downloads.json`, read once per data dir and written on every change
 * (to a temporary file, then moved over), as the other settings files. A missing file is the defaults; one that can't
 * be read is logged and the defaults used; a limit out of range is brought into it.
 */
object DownloadSettingsStore {
    private val logger = KotlinLogging.logger {}
    private val applicationDirs: ApplicationDirs by injectLazy()
    private val json =
        Json {
            ignoreUnknownKeys = true
            encodeDefaults = true
            prettyPrint = true
            coerceInputValues = true
        }

    const val FILE_NAME = "downloads.json"

    /** Tests: another file than the data dir's. */
    @Volatile
    var fileOverride: File? = null

    private var loaded: Pair<File, DownloadSettings>? = null

    /** Called after every change, outside the lock (the queue starts what the new limits allow). */
    @Volatile
    var onChange: ((DownloadSettings) -> Unit)? = null

    fun file(): File = fileFor(applicationDirs.dataRoot)

    /** The settings file of the data dir [dataRoot] (`ApplicationDirs` asks before it is injected). */
    fun fileFor(dataRoot: String): File = fileOverride ?: File(dataRoot, FILE_NAME)

    fun current(): DownloadSettings = currentAt(file())

    /** The settings in [file] (read once, then kept until it changes or another file is asked for). */
    @Synchronized
    fun currentAt(file: File): DownloadSettings {
        val absolute = file.absoluteFile
        loaded?.let { (f, s) -> if (f == absolute) return s }
        val settings = read(absolute)
        loaded = absolute to settings
        return settings
    }

    /** Records the downloads folder ([DownloadsFolder.change] only; "" is the default). */
    internal fun setFolder(folder: String) {
        synchronized(this) {
            val before = current()
            if (before.folder == folder) return
            val next = before.copy(folder = folder)
            write(file().absoluteFile, next)
            loaded = file().absoluteFile to next
        }
        logger.info { "downloads folder: ${folder.ifEmpty { "(the data dir's downloads)" }}" }
    }

    /** Applies [patch] (validated first: nothing changes if a field is wrong), writes the file, returns the result. */
    fun update(patch: DownloadSettings.Patch): DownloadSettings {
        patch.maxParallel?.let { check("maxParallel", it, DownloadSettings.PARALLEL) }
        patch.perSource?.let { check("perSource", it, DownloadSettings.PER_SOURCE) }
        patch.downloadAhead?.let {
            if (it !in DownloadSettings.AHEAD) {
                throw MadoyomiException(
                    ErrorCode.BAD_REQUEST,
                    "downloadAhead: must be one of ${DownloadSettings.AHEAD.joinToString()}",
                    mapOf("field" to "downloadAhead", "value" to it),
                )
            }
        }
        listOf("ffmpegPath" to patch.ffmpegPath, "ytDlpPath" to patch.ytDlpPath).forEach { (field, value) ->
            if (value != null && value.any { it == '\n' || it == '\r' || it == '\u0000' }) {
                throw MadoyomiException(ErrorCode.BAD_REQUEST, "$field: not a path", mapOf("field" to field))
            }
        }
        val (before, next) =
            synchronized(this) {
                val before = current()
                val next =
                    before.copy(
                        maxParallel = patch.maxParallel ?: before.maxParallel,
                        perSource = patch.perSource ?: before.perSource,
                        autoDownload = patch.autoDownload ?: before.autoDownload,
                        ffmpegPath = patch.ffmpegPath?.let(::cleanPath) ?: before.ffmpegPath,
                        ytDlpPath = patch.ytDlpPath?.let(::cleanPath) ?: before.ytDlpPath,
                        downloadAhead = patch.downloadAhead ?: before.downloadAhead,
                        deleteAfterReading = patch.deleteAfterReading ?: before.deleteAfterReading,
                        deleteAfterWatching = patch.deleteAfterWatching ?: before.deleteAfterWatching,
                    )
                if (next != before) {
                    write(file().absoluteFile, next)
                    loaded = file().absoluteFile to next
                }
                before to next
            }
        if (next != before) {
            logger.info {
                "download settings changed: maxParallel=${next.maxParallel} perSource=${next.perSource} autoDownload=${next.autoDownload}" +
                    " ffmpeg=${next.ffmpegPath.ifEmpty { "(search)" }} yt-dlp=${next.ytDlpPath.ifEmpty { "(search)" }}" +
                    " downloadAhead=${next.downloadAhead} deleteAfterReading=${next.deleteAfterReading}" +
                    " deleteAfterWatching=${next.deleteAfterWatching}"
            }
            onChange?.invoke(next)
        }
        return next
    }

    /** Tests: forget what was read, so the next [current] reads the file again. */
    @Synchronized
    fun reload() {
        loaded = null
    }

    /** A path as given in Settings: trimmed, surrounding quotes dropped. */
    private fun cleanPath(path: String): String = path.trim().removeSurrounding("\"").trim()

    private fun check(
        field: String,
        value: Int,
        range: IntRange,
    ) {
        if (value !in range) {
            throw MadoyomiException(
                ErrorCode.BAD_REQUEST,
                "$field: must be ${range.first} to ${range.last}",
                mapOf("field" to field, "value" to value),
            )
        }
    }

    private fun read(file: File): DownloadSettings {
        if (!file.isFile) return DownloadSettings()
        return runCatching {
            val s = json.decodeFromString(DownloadSettings.serializer(), file.readText(Charsets.UTF_8))
            s.copy(
                maxParallel = s.maxParallel.coerceIn(DownloadSettings.PARALLEL),
                perSource = s.perSource.coerceIn(DownloadSettings.PER_SOURCE),
                downloadAhead = s.downloadAhead.takeIf { it in DownloadSettings.AHEAD } ?: 0,
            )
        }.onFailure { logger.warn(it) { "could not read ${file.path}; using the default download settings" } }
            .getOrDefault(DownloadSettings())
    }

    private fun write(
        file: File,
        settings: DownloadSettings,
    ) {
        file.parentFile?.mkdirs()
        val tmp = File(file.parentFile, "${file.name}.tmp")
        tmp.writeText(json.encodeToString(DownloadSettings.serializer(), settings) + "\n", Charsets.UTF_8)
        try {
            Files.move(tmp.toPath(), file.toPath(), StandardCopyOption.REPLACE_EXISTING, StandardCopyOption.ATOMIC_MOVE)
        } catch (_: AtomicMoveNotSupportedException) {
            Files.move(tmp.toPath(), file.toPath(), StandardCopyOption.REPLACE_EXISTING)
        }
    }
}
