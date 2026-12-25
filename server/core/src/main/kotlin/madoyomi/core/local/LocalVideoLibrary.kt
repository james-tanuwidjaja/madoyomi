package madoyomi.core.local

/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import eu.kanade.tachiyomi.animesource.model.Track
import eu.kanade.tachiyomi.animesource.model.Video
import io.github.oshai.kotlinlogging.KotlinLogging
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.currentCoroutineContext
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import madoyomi.core.error.ErrorCode
import madoyomi.core.error.MadoyomiException
import madoyomi.core.player.MpvLocator
import java.io.IOException
import java.nio.file.FileVisitResult
import java.nio.file.Files
import java.nio.file.Path
import java.nio.file.SimpleFileVisitor
import java.nio.file.attribute.BasicFileAttributes

/**
 * What is in the chosen folders ([LocalVideoFolders]), as titles:
 * - a folder at any depth with one video directly in it is a movie, titled like the file;
 * - a folder with several is a series, titled like the folder, with the videos as its episodes;
 * - a video directly in the chosen folder is a movie of its own;
 * - a folder without videos only groups what is below it (the source's folder filter).
 *
 * Names are shown exactly as they are, without the file's extension. Links are left out: one that leads outside must not
 * be followed, and one that leads inside shows what is listed already.
 *
 * [scan] reads all folders, off the caller's thread and one scan at a time; [title] reads one title's folder only.
 */
object LocalVideoLibrary {
    private val logger = KotlinLogging.logger {}

    /** How deep below a chosen folder a scan looks. */
    private const val MAX_DEPTH = 16

    /** The longest url `ANIME.url` and `EPISODE.url` hold. */
    private const val MAX_URL = 2048

    /** Windows' `MAX_PATH`. */
    private const val MAX_PATH = 260

    private val SKIPPED_FOLDERS = setOf("system volume information", "recycler")

    data class LocalFile(
        val name: String,
        val size: Long,
        /** Epoch milliseconds. */
        val modified: Long,
        /** When it was put there: a copy keeps the original's modified time but is created now. */
        val added: Long,
    )

    /** What a folder holds directly. */
    class Listing(
        val files: List<LocalFile>,
        val folders: List<String>,
    )

    enum class CoverKind { PICTURE, FRAME }

    /** What a title's cover is made of: a picture, or a frame of a video. */
    data class Cover(
        val kind: CoverKind,
        val file: LocalFile,
    ) {
        /**
         * `ANIME.thumbnail_url` or `EPISODE.preview_url`: tells that there is a cover, and changes with the file. It is
         * never used as a path.
         */
        val marker: String
            get() = "local:${kind.name.lowercase()}:${Integer.toHexString(file.name.hashCode())}-${file.size}-${file.modified}"
    }

    data class LocalTitle(
        /** `<folder key>/<path>`: the title's folder, or its file directly in the chosen folder. */
        val url: String,
        val title: String,
        /** The folder key, then the folders above the title. */
        val group: List<String>,
        /** Where it is in the chosen folder: its folder, or its file. */
        val path: List<String>,
        /** The url of the folder that holds the videos. */
        val folderUrl: String,
        /** In natural order, the first episode first. Never empty. */
        val videos: List<LocalFile>,
        /** The folder's `poster` or `cover`, else the picture named like the first video, else a frame of that video. */
        val cover: Cover,
        /** A series' pictures, one per video. */
        val previews: List<Cover> = emptyList(),
    ) {
        /** One video: a movie with a single "Movie" episode. */
        val isMovie get() = videos.size == 1

        val added get() = videos.maxOf { it.added }

        fun urlOf(file: LocalFile) = "$folderUrl/${file.name}"
    }

    class Snapshot(
        val folders: List<LocalVideoFolder>,
        val unreachable: List<LocalVideoFolder>,
        val titles: List<LocalTitle>,
        /** The urls of the folders inside a chosen one that couldn't be read. */
        private val unread: List<String>,
        internal val startedAt: Long,
        internal val finishedAt: Long,
    ) {
        /** Whether the title [url] is in a folder that couldn't be read, so it may still be there. */
        fun isUnread(url: String): Boolean = unread.any { url == it || url.startsWith("$it/") }
    }

    private val lock = Mutex()

    @Volatile
    private var last: Snapshot? = null

    /**
     * The titles of all chosen folders: the last scan if it is at most [maxAgeMs] old and of the same folders, else a
     * new one. A scan that began after this call counts as new, so callers that wait for each other share one.
     */
    suspend fun scan(maxAgeMs: Long = 0): Snapshot {
        val asked = System.nanoTime()
        return lock.withLock {
            val folders = LocalVideoFolders.list()
            last
                ?.takeIf { it.folders == folders }
                ?.takeIf { it.startedAt - asked >= 0 || (System.nanoTime() - it.finishedAt) / 1_000_000 < maxAgeMs }
                ?: read(folders).also { last = it }
        }
    }

    /** Tests: forgets the last scan. */
    fun reset() {
        last = null
    }

    private suspend fun read(folders: List<LocalVideoFolder>): Snapshot =
        withContext(Dispatchers.IO) {
            val context = currentCoroutineContext()
            val startedAt = System.nanoTime()
            val own = LocalVideoFolders.ownFolders()
            val unreachable = mutableListOf<LocalVideoFolder>()
            val titles = mutableListOf<LocalTitle>()
            val unread = mutableListOf<String>()
            for (folder in folders) {
                val root = runCatching { LocalVideoFolders.realRoot(folder) }.getOrNull()
                if (root == null) {
                    unreachable += folder
                    continue
                }
                // the folders still to read, by their place in the chosen one
                val todo = ArrayDeque(listOf(emptyList<String>()))
                while (todo.isNotEmpty()) {
                    context.ensureActive()
                    val path = todo.removeLast()
                    val dir = path.fold(root) { p, name -> p.resolve(name) }
                    if (dir in own) continue
                    val listing =
                        try {
                            list(dir)
                        } catch (_: IOException) {
                            if (path.isEmpty()) unreachable += folder else unread += (listOf(folder.key) + path).joinToString("/")
                            continue
                        }
                    titles += titlesIn(folder.key, path, listing)
                    if (path.size < MAX_DEPTH) todo += listing.folders.map { path + it }
                }
            }
            val fitting = titles.filter { t -> t.url.length <= MAX_URL && t.videos.all { t.urlOf(it).length <= MAX_URL } }
            val finishedAt = System.nanoTime()
            logger.info {
                "local videos: ${fitting.size} titles in ${folders.size - unreachable.size} of ${folders.size} folders, " +
                    "${unread.size} folders unreadable, ${titles.size - fitting.size} paths too long, " +
                    "${(finishedAt - startedAt) / 1_000_000} ms"
            }
            Snapshot(folders, unreachable, fitting, unread, startedAt, finishedAt)
        }

    /**
     * The title [url] as it is on the disk now. Throws `LOCAL_VIDEOS_UNREACHABLE` when its folder can't be read, and
     * `NOT_FOUND` when the title is gone or has no video any more, so what is stored of it is left as it is.
     */
    suspend fun title(url: String): LocalTitle =
        withContext(Dispatchers.IO) {
            val at = LocalVideoFolders.resolve(url)
            val key = at.folder.key
            val found =
                if (Files.isDirectory(at.path)) {
                    val listing = readable(at.folder) { list(at.path) }
                    titlesIn(key, at.segments, listing).singleOrNull()
                } else if (at.segments.size == 1) {
                    val listing = readable(at.folder) { list(at.root) }
                    titlesIn(key, emptyList(), listing).firstOrNull { it.url == url }
                } else {
                    null
                }
            found ?: throw MadoyomiException(ErrorCode.NOT_FOUND, "There is no video in its folder any more")
        }

    /** A video of a chosen folder with what is beside it, for playing the stored episode [url]. */
    data class Playable(
        val file: Path,
        /** The subtitle files with their labels. */
        val subtitles: List<Pair<Path, String>>,
    ) {
        fun toVideo() =
            Video(
                videoUrl = playerPath(file),
                // what the player's log calls it, in place of its name
                videoTitle = "Local file",
                preferred = true,
                subtitleTracks = subtitles.map { (file, label) -> Track(playerPath(file), label) },
                // Madoyomi adds the files beside the video itself, with their languages: mpv would add them again
                mpvArgs = listOf("sub-auto" to "no"),
                initialized = true,
            )
    }

    /** [path] as mpv and ffmpeg can open it: one too long for Windows' old limit needs its long form. */
    fun playerPath(path: Path): String {
        val text = path.toString()
        return when {
            !MpvLocator.isWindows || text.length < MAX_PATH || text.startsWith("""\\?\""") -> text
            text.startsWith("""\\""") -> """\\?\UNC\""" + text.drop(2)
            else -> """\\?\""" + text
        }
    }

    /** The video the stored episode [url] names, or `NOT_FOUND`/`LOCAL_VIDEOS_UNREACHABLE`. */
    fun playable(url: String): Playable {
        val at = LocalVideoFolders.resolve(url)
        if (!Files.isRegularFile(at.path) || !LocalVideoNames.isVideo(at.path.fileName.toString())) {
            throw MadoyomiException(ErrorCode.NOT_FOUND, "Not a video of the chosen folders")
        }
        val names =
            runCatching { list(at.path.parent) }
                .getOrNull()
                ?.files
                ?.map { it.name }
                .orEmpty()
        val subtitles =
            LocalVideoNames
                .subtitlesOf(at.path.fileName.toString(), names.filter(LocalVideoNames::isVideo), names)
                .map { (name, label) -> at.path.resolveSibling(name) to label }
        return Playable(at.path, subtitles)
    }

    private fun <T> readable(
        folder: LocalVideoFolder,
        block: () -> T,
    ): T =
        try {
            block()
        } catch (_: IOException) {
            throw LocalVideoFolders.unreachable(listOf(folder))
        }

    /** What [dir] (a real path) holds. Throws an [IOException] when it can't be read to its end. */
    internal fun list(dir: Path): Listing {
        val files = mutableListOf<LocalFile>()
        val folders = mutableListOf<String>()
        // a walk one level deep: its attributes come with the listing, without another look at each file
        Files.walkFileTree(
            dir,
            emptySet(),
            1,
            object : SimpleFileVisitor<Path>() {
                override fun visitFile(
                    file: Path,
                    attrs: BasicFileAttributes,
                ): FileVisitResult {
                    if (file == dir) throw IOException("not a folder")
                    val name = file.fileName.toString()
                    if (name.startsWith(".") || name.startsWith("$") || isLink(file, attrs)) return FileVisitResult.CONTINUE
                    if (attrs.isDirectory) {
                        if (name.lowercase() !in SKIPPED_FOLDERS) folders += name
                    } else {
                        val now = System.currentTimeMillis()
                        val modified = attrs.lastModifiedTime().toMillis()
                        val added = maxOf(modified, attrs.creationTime().toMillis()).coerceIn(1, now)
                        files += LocalFile(name, attrs.size(), modified, added)
                    }
                    return FileVisitResult.CONTINUE
                }

                override fun visitFileFailed(
                    file: Path,
                    exc: IOException,
                ): FileVisitResult = if (file == dir) throw exc else FileVisitResult.CONTINUE
            },
        )
        return Listing(files.sortedWith(compareBy(LocalVideoNames.NATURAL) { it.name }), folders)
    }

    /**
     * Whether [path] is a link or a junction. Windows marks other things the same way as junctions (a file OneDrive
     * keeps online), which are where they seem to be.
     */
    private fun isLink(
        path: Path,
        attrs: BasicFileAttributes,
    ): Boolean = attrs.isSymbolicLink || (attrs.isOther && runCatching { path.toRealPath() }.getOrNull() != path)

    /** The titles directly in the folder [path] of the chosen folder [key]: one for a folder, one per video at its top. */
    private fun titlesIn(
        key: String,
        path: List<String>,
        listing: Listing,
    ): List<LocalTitle> {
        val videos = listing.files.filter { LocalVideoNames.isVideo(it.name) }
        if (videos.isEmpty()) return emptyList()
        val folderUrl = (listOf(key) + path).joinToString("/")
        val pictures = Pictures(listing.files)
        if (path.isEmpty()) {
            return videos.map { video ->
                LocalTitle(
                    url = "$folderUrl/${video.name}",
                    title = LocalVideoNames.baseOf(video.name),
                    group = listOf(key),
                    path = listOf(video.name),
                    folderUrl = folderUrl,
                    videos = listOf(video),
                    cover = coverOf(video, pictures),
                )
            }
        }
        val only = videos.singleOrNull()
        return listOf(
            LocalTitle(
                url = folderUrl,
                title = if (only != null) LocalVideoNames.baseOf(only.name) else path.last(),
                group = listOf(key) + path.dropLast(1),
                path = path,
                folderUrl = folderUrl,
                videos = videos,
                cover =
                    LocalVideoNames.COVER_NAMES.firstNotNullOfOrNull(pictures::named)?.let { Cover(CoverKind.PICTURE, it) }
                        ?: coverOf(videos.first(), pictures),
                previews = if (only != null) emptyList() else videos.map { coverOf(it, pictures) },
            ),
        )
    }

    private class Pictures(
        files: List<LocalFile>,
    ) {
        private val byName =
            files.filter { LocalVideoNames.isPicture(it.name) }.groupBy { LocalVideoNames.baseOf(it.name).lowercase() }

        fun named(name: String): LocalFile? =
            byName[name.lowercase()]
                ?.minByOrNull { LocalVideoNames.PICTURE_EXTENSIONS.indexOf(LocalVideoNames.extensionOf(it.name)) }
    }

    /** The picture named like [video], else a frame of it. */
    private fun coverOf(
        video: LocalFile,
        pictures: Pictures,
    ): Cover = pictures.named(LocalVideoNames.baseOf(video.name))?.let { Cover(CoverKind.PICTURE, it) } ?: Cover(CoverKind.FRAME, video)
}
