package madoyomi.core.local

/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import io.github.oshai.kotlinlogging.KotlinLogging
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.Semaphore
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.sync.withPermit
import kotlinx.coroutines.withContext
import madoyomi.core.downloads.DownloadTools
import madoyomi.core.downloads.ToolProcess
import madoyomi.core.error.ErrorCode
import madoyomi.core.error.MadoyomiException
import suwayomi.tachidesk.manga.impl.util.storage.ImageResponse
import suwayomi.tachidesk.manga.impl.util.storage.ImageUtil
import suwayomi.tachidesk.server.ApplicationDirs
import uy.kohesive.injekt.injectLazy
import java.io.File
import java.io.IOException
import java.io.InputStream
import java.nio.file.Files
import java.nio.file.Path
import java.util.Locale
import java.util.concurrent.ConcurrentHashMap

/**
 * The covers and episode previews of [LocalVideoSource]: the picture beside a video, or a frame that ffmpeg (the one
 * downloads use) takes from it. Both are copied into upstream's thumbnail cache, never beside the video, under a name
 * with the cover's marker, so a changed picture is read again. What is in the cache shows with the drive unplugged too.
 */
object LocalVideoImages {
    private val logger = KotlinLogging.logger {}
    private val applicationDirs: ApplicationDirs by injectLazy()

    /** A picture larger than this isn't one a cover needs. */
    private const val MAX_PICTURE_BYTES = 32L * 1024 * 1024

    /** How long a video ffmpeg got no frame from is left alone. */
    private const val RETRY_AFTER_MS = 10 * 60 * 1000L

    private const val FFMPEG_TIMEOUT_MS = 30_000L

    // one request at a time makes an image, and two frames at a time keep the disk usable
    private val locks = Array(64) { Mutex() }
    private val frames = Semaphore(2)
    private val failed = ConcurrentHashMap<String, Long>()

    /** The cover of the title [url], stored as anime [animeId] with the thumbnail [marker]. */
    suspend fun cover(
        animeId: Int,
        url: String,
        marker: String?,
    ): Pair<InputStream, String> =
        image("anime-$animeId-${hash(marker)}") {
            val title = LocalVideoLibrary.title(url)
            "${title.folderUrl}/${title.cover.file.name}" to title.cover.kind
        }

    /** The preview of the episode [url] of the series [animeUrl], stored as [episodeId] with the preview [marker]. */
    suspend fun preview(
        episodeId: Int,
        url: String,
        animeUrl: String,
        marker: String,
    ): Pair<InputStream, String> =
        image("episode-$episodeId-${hash(marker)}") {
            val title = LocalVideoLibrary.title(animeUrl)
            val at = title.videos.indexOfFirst { title.urlOf(it) == url }
            val preview = title.previews.getOrNull(at) ?: throw noImage()
            "${title.folderUrl}/${preview.file.name}" to preview.kind
        }

    private fun hash(marker: String?) = Integer.toHexString(marker.orEmpty().hashCode())

    private fun noImage() = MadoyomiException(ErrorCode.NOT_FOUND, "There is no picture of it")

    private suspend fun image(
        name: String,
        find: suspend () -> Pair<String, LocalVideoLibrary.CoverKind>,
    ): Pair<InputStream, String> {
        val cache = applicationDirs.tempThumbnailCacheRoot
        withContext(Dispatchers.IO) { cached(cache, name) }?.let { return it }
        return locks[Math.floorMod(name.hashCode(), locks.size)].withLock {
            withContext(Dispatchers.IO) {
                cached(cache, name)?.let { return@withContext it }
                failed[name]?.let { if (System.currentTimeMillis() - it < RETRY_AFTER_MS) throw noImage() }
                val (url, kind) = find()
                val file = LocalVideoFolders.resolve(url).path
                File(cache).mkdirs()
                when (kind) {
                    LocalVideoLibrary.CoverKind.PICTURE -> {
                        if (!isPicture(file)) throw fail(name, "a picture that isn't one")
                        ImageResponse.saveImage("$cache/$name", Files.newInputStream(file), null)
                    }

                    LocalVideoLibrary.CoverKind.FRAME -> {
                        frames.withPermit {
                            val dir = Files.createTempDirectory("madoyomi-frame")
                            try {
                                val frame = frame(file, dir) ?: throw fail(name, "a video ffmpeg got no frame from")
                                ImageResponse.saveImage("$cache/$name", Files.newInputStream(frame), "image/jpeg")
                            } finally {
                                dir.toFile().deleteRecursively()
                            }
                        }
                    }
                }
                cached(cache, name) ?: throw noImage()
            }
        }
    }

    private fun fail(
        name: String,
        what: String,
    ): MadoyomiException {
        failed[name] = System.currentTimeMillis()
        logger.debug { "local videos: no image $name: $what" }
        return noImage()
    }

    private fun cached(
        cache: String,
        name: String,
    ): Pair<InputStream, String>? =
        ImageResponse
            .findFileNameStartingWith(cache, name)
            ?.takeIf { !it.endsWith(".tmp") }
            ?.let { ImageResponse.getCachedImageResponse(it, "$cache/$name") }

    private fun isPicture(file: Path): Boolean =
        Files.isRegularFile(file) &&
            Files.size(file) in 1..MAX_PICTURE_BYTES &&
            ImageUtil.findImageType { Files.newInputStream(file) } != null

    private val DURATION = Regex("""Duration: (\d+):(\d{2}):(\d{2}(?:\.\d+)?)""")

    /**
     * A frame of [video] as a JPEG in [dir], or null: from a fifth of its length, past the opening titles, the most
     * telling of a few dozen (ffmpeg's `thumbnail` filter leaves out black ones).
     */
    private suspend fun frame(
        video: Path,
        dir: Path,
    ): Path? {
        val ffmpeg =
            try {
                DownloadTools.find(DownloadTools.Tool.FFMPEG).file.path
            } catch (e: DownloadTools.NotFound) {
                throw MadoyomiException(ErrorCode.NOT_FOUND, "No cover without ffmpeg: ${e.message}")
            }
        // only this file: a playlist or a reference inside it is never followed to an address
        val input = listOf("-protocol_whitelist", "file", "-i", LocalVideoLibrary.playerPath(video))
        val base = listOf(ffmpeg, "-hide_banner", "-nostdin")
        var seconds = 0.0
        run(base + input, dir) { line ->
            DURATION.find(line)?.let { m ->
                val (h, min, s) = m.destructured
                seconds = h.toInt() * 3600 + min.toInt() * 60 + s.toDouble()
            }
        }
        val out = dir.resolve("frame.jpg")
        // the start too, for a file whose length is wrong or that can't be searched
        for (start in listOf(seconds / 5, 0.0).distinct()) {
            val seek = if (start > 0) listOf("-ss", String.format(Locale.ROOT, "%.2f", start)) else emptyList()
            // V: a video stream that isn't an attached picture
            val picture =
                listOf("-map", "0:V:0", "-an", "-sn", "-dn", "-vf", "thumbnail=48,scale='min(640,iw)':-2", "-frames:v", "1", "-q:v", "3")
            run(base + seek + input + picture + listOf("-y", out.toString()), dir)
            if (Files.isRegularFile(out) && Files.size(out) > 0) return out
        }
        return null
    }

    private suspend fun run(
        command: List<String>,
        dir: Path,
        onLine: (String) -> Unit = {},
    ) {
        try {
            ToolProcess.run(command, dir.toFile(), onStderr = onLine, idleTimeoutMs = FFMPEG_TIMEOUT_MS)
        } catch (e: CancellationException) {
            throw e
        } catch (e: IOException) {
            logger.debug { "local videos: ffmpeg failed: ${e.javaClass.simpleName}" }
        }
    }
}
