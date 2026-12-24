package madoyomi.core.local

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
import java.io.IOException
import java.nio.file.AtomicMoveNotSupportedException
import java.nio.file.Files
import java.nio.file.InvalidPathException
import java.nio.file.Path
import java.nio.file.StandardCopyOption

/** A folder of the user's own videos, as `local-videos.json` keeps it. */
@Serializable
data class LocalVideoFolder(
    /**
     * What the folder's titles are stored under (`ANIME.url` is `<key>/<path in the folder>`): the folder's name when it
     * was added, made unique. It stays when the folder moves ([LocalVideoFolders.change]), so its titles keep their
     * place in the library, their progress and their history.
     */
    val key: String,
    /** Absolute. */
    val path: String,
)

@Serializable
data class LocalVideoSettings(
    val folders: List<LocalVideoFolder> = emptyList(),
)

/**
 * The folders of the user's own videos (Settings, Local videos), kept in `<data dir>/local-videos.json`, and the only
 * way from a stored url to a file: [resolve] answers with a real path inside one of them, or not at all.
 *
 * Nothing in these folders is ever written, renamed, moved or deleted. A folder that isn't there (an unplugged drive)
 * stays chosen and is reported as unreachable; its titles stay in the library.
 */
object LocalVideoFolders {
    private val logger = KotlinLogging.logger {}
    private val applicationDirs: ApplicationDirs by injectLazy()
    private val json =
        Json {
            ignoreUnknownKeys = true
            encodeDefaults = true
            prettyPrint = true
            coerceInputValues = true
        }

    const val FILE_NAME = "local-videos.json"

    /** Tests: another file than the data dir's. */
    @Volatile
    var fileOverride: File? = null

    private var loaded: Pair<File, LocalVideoSettings>? = null

    data class Status(
        val key: String,
        val path: String,
        /** The folder is there (one on an unplugged drive isn't). */
        val reachable: Boolean,
    )

    /** A file or folder of a chosen folder: [path] and [root] are real paths, [path] strictly inside [root]. */
    data class Resolved(
        val folder: LocalVideoFolder,
        val root: Path,
        val path: Path,
        /** Its place in the folder, from the url. */
        val segments: List<String>,
    )

    fun file(): File = fileOverride ?: File(applicationDirs.dataRoot, FILE_NAME)

    /** The chosen folders (read once per file, then kept until they change). */
    @Synchronized
    fun list(): List<LocalVideoFolder> {
        val file = file().absoluteFile
        loaded?.let { (f, s) -> if (f == file) return s.folders }
        val settings = read(file)
        loaded = file to settings
        return settings.folders
    }

    /** The chosen folders and whether each one is there. Looks at the disk, so it can take a while for a network drive. */
    fun status(): List<Status> = list().map { Status(it.key, it.path, File(it.path).isDirectory) }

    /** Forgets what was read, so the next [list] reads the file again (after a restore, and for tests). */
    @Synchronized
    fun reload() {
        loaded = null
    }

    /** Adds the folder [path]. `BAD_REQUEST` says what is wrong with it. */
    fun add(path: String): LocalVideoFolder {
        val folder = checked(path)
        synchronized(this) {
            val before = list()
            checkApart(folder, before)
            val added = LocalVideoFolder(uniqueKey(folder, before.map { it.key }), folder.path)
            save(before + added)
            logger.info { "local videos: a folder was added (${before.size + 1} now)" }
            return added
        }
    }

    /** The folder [key] is at [path] now (it moved, or its drive got another letter): its titles stay the same ones. */
    fun change(
        key: String,
        path: String,
    ): LocalVideoFolder {
        val folder = checked(path)
        synchronized(this) {
            val before = list()
            val old = before.firstOrNull { it.key == key } ?: throw unknown(key)
            checkApart(folder, before - old)
            val changed = old.copy(path = folder.path)
            save(before.map { if (it == old) changed else it })
            logger.info { "local videos: a folder was moved" }
            return changed
        }
    }

    /** Takes the folder [key] off the list. Its files stay, and so do its titles in the library. */
    fun remove(key: String) {
        synchronized(this) {
            val before = list()
            val old = before.firstOrNull { it.key == key } ?: throw unknown(key)
            save(before - old)
            logger.info { "local videos: a folder was removed (${before.size - 1} left)" }
        }
    }

    /**
     * The file or folder the stored [url] names (`<key>/<path in the folder>`). A url is data (a restored backup can
     * hold any): each part must be a plain name, and the real path, links followed, must be inside the real folder.
     * Throws `LOCAL_VIDEOS_UNREACHABLE` when the folder isn't there or isn't chosen any more, and `NOT_FOUND` for
     * anything else that can't be read.
     */
    fun resolve(url: String): Resolved {
        val parts = url.split('/')
        val segments = parts.drop(1)
        if (segments.isEmpty() || !parts.all(::isPlainName)) throw notFound()
        val folder =
            list().firstOrNull { it.key == parts.first() }
                ?: throw MadoyomiException(
                    ErrorCode.LOCAL_VIDEOS_UNREACHABLE,
                    "Its folder (${parts.first()}) isn't one of the chosen folders any more",
                )
        val root = realRoot(folder)
        val path =
            try {
                root.resolve(segments.joinToString("/")).toRealPath()
            } catch (_: IOException) {
                throw notFound()
            } catch (_: InvalidPathException) {
                throw notFound()
            }
        if (path == root || !path.startsWith(root)) throw notFound()
        return Resolved(folder, root, path, segments)
    }

    /** The real path of [folder], or `LOCAL_VIDEOS_UNREACHABLE`. */
    fun realRoot(folder: LocalVideoFolder): Path =
        try {
            Path.of(folder.path).toRealPath().also { if (!Files.isDirectory(it)) throw unreachable(listOf(folder)) }
        } catch (_: IOException) {
            throw unreachable(listOf(folder))
        } catch (_: InvalidPathException) {
            throw unreachable(listOf(folder))
        }

    fun unreachable(folders: List<LocalVideoFolder>) =
        MadoyomiException(
            ErrorCode.LOCAL_VIDEOS_UNREACHABLE,
            if (folders.size == 1) {
                "The folder isn't reachable: ${folders.single().path}"
            } else {
                "None of the ${folders.size} folders is reachable"
            },
        )

    /** Madoyomi's own folders, which are never listed when they are inside a chosen one. */
    internal fun ownFolders(): List<Path> =
        listOf(applicationDirs.downloadsRoot, applicationDirs.dataRoot).mapNotNull { own ->
            runCatching { Path.of(own).toRealPath() }.getOrNull()
        }

    private fun notFound() = MadoyomiException(ErrorCode.NOT_FOUND, "The file isn't in its folder any more")

    private fun unknown(key: String) = MadoyomiException(ErrorCode.NOT_FOUND, "No such folder: $key", mapOf("key" to key))

    /** A name that stays where it is put: no separator, drive, stream or `..`. */
    private fun isPlainName(name: String): Boolean =
        name.isNotBlank() && name != "." && name != ".." && name.none { it == '\\' || it == '/' || it == ':' || it < ' ' }

    private fun checked(path: String): File {
        val text = path.trim().removeSurrounding("\"").trim()
        if (text.isEmpty() || text.any { it < ' ' }) bad("Not a folder path")
        val file = File(text)
        if (!file.isAbsolute) bad("Choose a full path, with its drive (${file.path} isn't one)")
        val folder =
            runCatching {
                file
                    .toPath()
                    .toAbsolutePath()
                    .normalize()
                    .toFile()
            }.getOrElse { bad("Not a folder path: $text") }
        if (folder.isFile) bad("${folder.path} is a file, not a folder")
        if (!folder.isDirectory) bad("${folder.path} isn't there")
        if (folder.list() == null) bad("${folder.path} can't be read")
        return folder
    }

    private fun checkApart(
        folder: File,
        others: List<LocalVideoFolder>,
    ) {
        val real = realOf(folder)
        for (other in others) {
            val at = realOf(File(other.path))
            when {
                real == at -> bad("${folder.path} is one of the folders already")
                real.startsWith(at) -> bad("${folder.path} is inside ${other.path}, which is one of the folders already")
                at.startsWith(real) -> bad("${folder.path} holds ${other.path}, which is one of the folders already: remove that one first")
            }
        }
        if (ownFolders().any { real.startsWith(it) }) bad("Choose a folder outside Madoyomi's own data and downloads folders")
    }

    private fun realOf(file: File): Path {
        val path = file.toPath().toAbsolutePath().normalize()
        return runCatching { path.toRealPath() }.getOrDefault(path)
    }

    private fun uniqueKey(
        folder: File,
        taken: List<String>,
    ): String {
        // a drive has no name: its letter, or a share's server and name
        val name =
            folder.name.ifBlank {
                folder.path
                    .split(Regex("""[\\/:]+"""))
                    .filter { it.isNotBlank() }
                    .joinToString("-")
            }
        val base = name.ifBlank { "videos" }
        return generateSequence(1) { it + 1 }
            .map { if (it == 1) base else "$base-$it" }
            .first { candidate -> taken.none { it.equals(candidate, ignoreCase = true) } }
    }

    private fun save(folders: List<LocalVideoFolder>) {
        val file = file().absoluteFile
        val settings = LocalVideoSettings(folders)
        write(file, settings)
        loaded = file to settings
    }

    private fun read(file: File): LocalVideoSettings {
        if (!file.isFile) return LocalVideoSettings()
        val settings =
            runCatching { json.decodeFromString(LocalVideoSettings.serializer(), file.readText(Charsets.UTF_8)) }
                .onFailure { logger.warn(it) { "could not read ${file.path}; no local video folders" } }
                .getOrDefault(LocalVideoSettings())
        return LocalVideoSettings(
            settings.folders
                .filter { isPlainName(it.key) && File(it.path).isAbsolute }
                .distinctBy { it.key.lowercase() },
        )
    }

    private fun write(
        file: File,
        settings: LocalVideoSettings,
    ) {
        file.parentFile?.mkdirs()
        val tmp = File(file.parentFile, "${file.name}.tmp")
        tmp.writeText(json.encodeToString(LocalVideoSettings.serializer(), settings) + "\n", Charsets.UTF_8)
        try {
            Files.move(tmp.toPath(), file.toPath(), StandardCopyOption.REPLACE_EXISTING, StandardCopyOption.ATOMIC_MOVE)
        } catch (_: AtomicMoveNotSupportedException) {
            Files.move(tmp.toPath(), file.toPath(), StandardCopyOption.REPLACE_EXISTING)
        }
    }

    private fun bad(message: String): Nothing = throw MadoyomiException(ErrorCode.BAD_REQUEST, message)
}
