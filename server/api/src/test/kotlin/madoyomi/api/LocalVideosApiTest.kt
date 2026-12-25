package madoyomi.api

/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import kotlinx.coroutines.runBlocking
import madoyomi.core.anime.AnimeThumbnails
import madoyomi.core.anime.EpisodePreviews
import madoyomi.core.anime.model.table.AnimeTable
import madoyomi.core.backup.BackupFiles
import madoyomi.core.backup.BackupSettingsStore
import madoyomi.core.backup.MadoyomiBackupRestore
import madoyomi.core.backup.RestoreState
import madoyomi.core.downloads.DownloadTools
import madoyomi.core.downloads.ProcessArgs
import madoyomi.core.error.ErrorCode
import madoyomi.core.error.MadoyomiException
import madoyomi.core.library.AnimeHistory
import madoyomi.core.library.LibraryUpdater
import madoyomi.core.local.LocalVideoFolders
import madoyomi.core.local.LocalVideoLibrary
import madoyomi.core.local.LocalVideoSource
import madoyomi.core.player.PlaybackSessions
import org.jetbrains.exposed.v1.core.eq
import org.jetbrains.exposed.v1.jdbc.deleteWhere
import org.jetbrains.exposed.v1.jdbc.update
import org.junit.jupiter.api.AfterEach
import org.junit.jupiter.api.Assumptions.assumeTrue
import org.junit.jupiter.api.BeforeEach
import org.junit.jupiter.api.io.TempDir
import suwayomi.tachidesk.manga.impl.util.storage.ImageResponse
import suwayomi.tachidesk.server.ApplicationDirs
import suwayomi.tachidesk.server.database.dbTransaction
import uy.kohesive.injekt.Injekt
import uy.kohesive.injekt.api.get
import java.awt.image.BufferedImage
import java.io.File
import java.nio.file.Path
import java.util.concurrent.TimeUnit
import javax.imageio.ImageIO
import kotlin.test.Test
import kotlin.test.assertContentEquals
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith
import kotlin.test.assertFalse
import kotlin.test.assertNotNull
import kotlin.test.assertTrue

/**
 * The user's own videos through the API: the folders' settings, "Local videos" beside the extensions' sources, browsing,
 * covers, playing from the file, the library update, a backup and the log export. All files are made up.
 */
class LocalVideosApiTest : AnimeApiTest() {
    @TempDir
    lateinit var tmp: Path

    private val videos: File get() = tmp.resolve("Videos").toFile()

    private val id = LocalVideoSource.ID

    @BeforeEach
    fun setUp() {
        videos.mkdirs()
        LocalVideoFolders.fileOverride = tmp.resolve("local-videos.json").toFile()
        LocalVideoFolders.reload()
        LocalVideoLibrary.reset()
        BackupFiles.dirOverride = tmp.resolve("backups").toFile()
        BackupSettingsStore.fileOverride = tmp.resolve("backup-settings.json").toFile()
        BackupSettingsStore.reload()
        // ids repeat across the per-test databases, the cached pictures don't
        ImageResponse.clearImages(Injekt.get<ApplicationDirs>().tempThumbnailCacheRoot)
    }

    @AfterEach
    fun tearDown() {
        BackupFiles.dirOverride = null
        BackupSettingsStore.fileOverride = null
        BackupSettingsStore.reload()
        LocalVideoFolders.fileOverride = null
        LocalVideoFolders.reload()
        LocalVideoLibrary.reset()
    }

    private fun put(path: String): File =
        File(videos, path).apply {
            parentFile.mkdirs()
            writeText(path)
        }

    private fun quoted(file: File) = "\"${file.path.replace("\\", "\\\\")}\""

    private fun add(folder: File = videos) =
        graphql("mutation { addLocalVideoFolder(input: {path: ${quoted(folder)}}) { localVideoFolders { key path reachable } } }")

    private fun browse(type: String = "POPULAR"): Map<String, Int> =
        graphql("""mutation { fetchSourceAnime(input: {source: "$id", type: $type, page: 1}) { animes { id title } } }""")
            .assertNoErrors()
            .dataPath("fetchSourceAnime", "animes")
            .asList
            .associate { it.path("title") as String to it.path("id") as Int }

    private fun fetchEpisodes(animeId: Int): List<Int> =
        graphql("mutation { fetchAnimeAndEpisodes(input: {id: $animeId, fetchAnime: true, fetchEpisodes: true}) { episodes { id } } }")
            .assertNoErrors()
            .dataPath("fetchAnimeAndEpisodes", "episodes")
            .asList
            .map { it.path("id") as Int }

    private fun library(animeId: Int) = dbTransaction { AnimeTable.update({ AnimeTable.id eq animeId }) { it[inLibrary] = true } }

    @Test
    fun `the folders are chosen, moved and removed, and a wrong one is refused`() {
        assertEquals(emptyList<Any>(), graphql("{ localVideoFolders { key } }").assertNoErrors().dataPath("localVideoFolders"))
        assertEquals(
            listOf(mapOf("key" to "Videos", "path" to videos.path, "reachable" to true)),
            add().assertNoErrors().dataPath("addLocalVideoFolder", "localVideoFolders"),
        )
        assertEquals("BAD_REQUEST", add().errorCode, "twice")
        assertEquals("BAD_REQUEST", add(File(videos, "nope")).errorCode)

        val moved = tmp.resolve("Moved").toFile()
        assertTrue(videos.renameTo(moved))
        assertEquals(false, graphql("{ localVideoFolders { reachable } }").dataPath("localVideoFolders", "0", "reachable"))
        assertEquals(
            listOf(mapOf("key" to "Videos", "path" to moved.path)),
            graphql(
                """mutation { changeLocalVideoFolder(input: {key: "Videos", path: ${quoted(
                    moved,
                )}}) { localVideoFolders { key path } } }""",
            ).assertNoErrors().dataPath("changeLocalVideoFolder", "localVideoFolders"),
        )
        val remove = """mutation { removeLocalVideoFolder(input: {key: "Videos"}) { localVideoFolders { key } } }"""
        assertEquals(emptyList<Any>(), graphql(remove).assertNoErrors().dataPath("removeLocalVideoFolder", "localVideoFolders"))
        assertEquals("NOT_FOUND", graphql(remove).errorCode)
        assertTrue(moved.isDirectory)
    }

    @Test
    fun `Local videos is a source like the others, but no extension`() {
        put("Drama/Some Film [2019]/Some Film.mkv")
        add().assertNoErrors()

        val sources =
            graphql(
                """{ animeSources { nodes { id name lang supportsLatest isConfigurable preferences { __typename }
                    filters { __typename ... on SortFilter { name } ... on SelectFilter { name values } }
                    extension { pkgName isTrusted isLoaded } } } }""",
            ).assertNoErrors().dataPath("animeSources", "nodes").asList
        val local = sources.single()
        assertEquals(id.toString(), local.path("id"))
        assertEquals("Local videos", local.path("name"))
        assertEquals(true, local.path("supportsLatest"))
        assertEquals(false, local.path("isConfigurable"))
        assertEquals(emptyList<Any>(), local.path("preferences"))
        assertEquals(listOf("All folders", "Drama"), local.path("filters", "1", "values"))
        assertEquals(true, local.path("extension", "isLoaded"))
        assertEquals(
            emptyList<Any>(),
            graphql("""{ extensions(condition: {type: ANIME}) { nodes { pkgName } } }""").assertNoErrors().dataPath("extensions", "nodes"),
        )
        assertEquals(
            1,
            graphql("""{ animeSources(condition: {id: "$id"}) { nodes { id } } }""").dataPath("animeSources", "nodes").asList.size,
        )
        assertEquals(
            0,
            graphql("""{ animeSources(condition: {lang: "en"}) { nodes { id } } }""").dataPath("animeSources", "nodes").asList.size,
        )

        val animeId = browse().getValue("Some Film")
        assertEquals(animeId, browse("LATEST").getValue("Some Film"))
        val anime = graphql("{ anime(id: $animeId) { thumbnailUrl source { id name extension { name } } } }").assertNoErrors()
        assertEquals("Local videos", anime.dataPath("anime", "source", "name"))
        assertEquals("/api/v1/anime/$animeId/thumbnail", anime.dataPath("anime", "thumbnailUrl"))
    }

    @Test
    fun `the cover is the picture beside the video, and shows with the folder gone`() {
        put("Some Film/Some Film.mkv")
        put("Not A Picture/Not A Picture.mkv")
        put("Not A Picture/poster.jpg")
        val poster = File(videos, "Some Film/poster.png")
        ImageIO.write(BufferedImage(2, 3, BufferedImage.TYPE_INT_RGB), "png", poster)
        add().assertNoErrors()
        val titles = browse()
        val film = titles.getValue("Some Film")

        fun cover(animeId: Int) =
            runBlocking { AnimeThumbnails.get(animeId) }.let { (stream, type) -> stream.use { it.readBytes() } to type }
        val (bytes, type) = cover(film)
        assertEquals("image/png", type)
        assertContentEquals(poster.readBytes(), bytes)
        val bad = assertFailsWith<MadoyomiException> { cover(titles.getValue("Not A Picture")) }
        assertEquals(ErrorCode.NOT_FOUND, bad.code)

        assertTrue(videos.renameTo(tmp.resolve("Unplugged").toFile()))
        assertContentEquals(bytes, cover(film).first)
    }

    @Test
    fun `a video without a picture gets a frame of it, and so does each episode of a series`() {
        val ffmpeg = runCatching { DownloadTools.find(DownloadTools.Tool.FFMPEG, override = null).file }.getOrNull()
        assumeTrue(ffmpeg != null, "ffmpeg isn't there")

        fun video(path: String) {
            val file = File(videos, path).apply { parentFile.mkdirs() }
            val command =
                "-hide_banner -loglevel error -y -f lavfi -i testsrc=duration=5:size=800x450:rate=10 -c:v mpeg4".split(' ') + file.path
            val process = ProcessBuilder(ProcessArgs.forPlatform(listOf(ffmpeg!!.path) + command)).redirectErrorStream(true).start()
            val output = process.inputStream.bufferedReader().readText()
            check(process.waitFor(60, TimeUnit.SECONDS) && process.exitValue() == 0) { output }
        }
        video("Some Film \u00e9 \u6620\u753b/Some Film \u00e9 \u6620\u753b.mkv")
        video("Some Show/1x01.mp4")
        video("Some Show/1x02.mp4")
        put("Broken/Broken.mkv")
        add().assertNoErrors()
        val titles = browse()

        val (stream, type) = runBlocking { AnimeThumbnails.get(titles.getValue("Some Film \u00e9 \u6620\u753b")) }
        assertEquals("image/jpeg", type)
        val picture = assertNotNull(stream.use(ImageIO::read))
        assertEquals(640 to 360, picture.width to picture.height)

        val episodes = fetchEpisodes(titles.getValue("Some Show"))
        assertEquals(2, episodes.size)
        episodes.forEach { episode ->
            assertEquals(640, runBlocking { EpisodePreviews.get(episode) }.first.use(ImageIO::read).width)
        }
        assertEquals(
            ErrorCode.NOT_FOUND,
            assertFailsWith<MadoyomiException> { runBlocking { AnimeThumbnails.get(titles.getValue("Broken")) } }.code,
        )
        assertEquals(
            setOf(
                "Some Show/1x01.mp4",
                "Some Show/1x02.mp4",
                "Broken/Broken.mkv",
                "Some Film \u00e9 \u6620\u753b/Some Film \u00e9 \u6620\u753b.mkv",
            ),
            videos
                .walkTopDown()
                .filter { it.isFile }
                .map { it.relativeTo(videos).invariantSeparatorsPath }
                .toSet(),
            "nothing is written beside the videos",
        )
    }

    @Test
    fun `an episode plays from its file with its subtitles, and can't be downloaded or deleted`() {
        val file = put("Some Film/Some Film.mkv")
        val subtitle = put("Some Film/Some Film.en.srt")
        add().assertNoErrors()
        val episodeId = fetchEpisodes(browse().getValue("Some Film")).single()

        val classes =
            File(
                FakeMpv::class.java.protectionDomain.codeSource.location
                    .toURI(),
            ).path
        val java =
            ProcessHandle
                .current()
                .info()
                .command()
                .get()
        val defaultExecutable = PlaybackSessions.executable
        PlaybackSessions.executable = { listOf(java, "-cp", classes, "madoyomi.api.FakeMpv") }
        try {
            val session =
                graphql("mutation { playDownloadedEpisode(input: {episodeId: $episodeId, startSeconds: 42}) { session { id title } } }")
                    .assertNoErrors()
                    .dataPath("playDownloadedEpisode", "session")
            assertEquals("Some Film - Movie", session.path("title"))
            val record = File(System.getProperty("java.io.tmpdir"), "madoyomi-fake-mpv/madoyomi-mpv-${session.path("id")}.txt")
            val deadline = System.currentTimeMillis() + 20_000
            while (!record.isFile) {
                check(System.currentTimeMillis() < deadline) { "the fake mpv recorded nothing" }
                Thread.sleep(50)
            }
            val text = record.readText().also { record.delete() }
            assertTrue("ARG ${file.toPath().toRealPath()}\n" in text.replace("\r", ""), text)
            assertTrue("ARG --start=42" in text)
            assertTrue("sub-auto=%2%no" in text, text)
        } finally {
            PlaybackSessions.stop()
            PlaybackSessions.executable = defaultExecutable
        }

        assertEquals(
            0,
            graphql("mutation { enqueueDownloads(input: {kind: ANIME, itemIds: [$episodeId]}) { queued } }")
                .assertNoErrors()
                .dataPath("enqueueDownloads", "queued"),
        )
        assertEquals(
            0,
            graphql("mutation { deleteDownloads(input: {kind: ANIME, itemIds: [$episodeId]}) { deleted } }")
                .assertNoErrors()
                .dataPath("deleteDownloads", "deleted"),
        )
        assertTrue(file.isFile && subtitle.isFile)

        LocalVideoFolders.remove("Videos")
        assertEquals(
            "LOCAL_VIDEOS_UNREACHABLE",
            graphql("mutation { playDownloadedEpisode(input: {episodeId: $episodeId}) { session { id } } }").errorCode,
        )
    }

    @Test
    fun `a library update finds a new episode, without a pause between the titles`() {
        put("Some Show/1x01.mkv")
        put("Some Show/1x02.mkv")
        repeat(5) { put("Film $it/Film $it.mkv") }
        add().assertNoErrors()
        browse().values.forEach {
            fetchEpisodes(it)
            library(it)
        }
        put("Some Show/1x03.mkv")
        LibraryUpdater.reset()
        // a pause that a test would notice
        val stagger = LibraryUpdater.staggerMs
        LibraryUpdater.staggerMs = 60_000
        try {
            graphql("mutation { startLibraryUpdate(input: {kind: ANIME}) { libraryCheck { total } } }").assertNoErrors()
            val deadline = System.currentTimeMillis() + 20_000
            while (LibraryUpdater.status.value.running) {
                check(System.currentTimeMillis() < deadline) { "${LibraryUpdater.status.value}" }
                Thread.sleep(20)
            }
            val status = LibraryUpdater.status.value
            assertEquals(6, status.done)
            assertEquals(emptyList(), status.failures)
            assertEquals("Some Show" to 1, status.found.single().let { it.entry.title to it.newCount })
        } finally {
            LibraryUpdater.reset()
            LibraryUpdater.staggerMs = stagger
        }
    }

    private fun sync() =
        graphql("mutation { syncLocalVideos(input: {}) { added removed updated } }").assertNoErrors().dataPath("syncLocalVideos")

    private fun changes(
        added: Int = 0,
        removed: Int = 0,
        updated: Int = 0,
    ) = mapOf("added" to added, "removed" to removed, "updated" to updated)

    /** The library's titles with the names of their categories. */
    private fun library(): Map<String, List<String>> =
        graphql("{ animes(condition: {inLibrary: true}) { nodes { title categories { name } } } }")
            .assertNoErrors()
            .dataPath("animes", "nodes")
            .asList
            .associate { node -> node.path("title") as String to node.path("categories").asList.map { it.path("name") as String } }

    private fun setInLibrary(
        animeId: Int,
        inLibrary: Boolean,
    ) = graphql("mutation { updateAnime(input: {id: $animeId, patch: {inLibrary: $inLibrary}}) { anime { id } } }").assertNoErrors()

    private fun show(inLibrary: Boolean) =
        graphql(
            """mutation { showLocalVideoFolder(input: {key: "Videos", inLibrary: $inLibrary}) { localVideoFolders { key showInLibrary } } }""",
        )

    @Test
    fun `the titles of a folder are in the library by themselves, and what the user takes out stays out`() {
        put("Some Film/Some Film.mkv")
        put("Some Show/1x01.mkv")
        put("Some Show/1x02.mkv")
        assertEquals(changes(), sync())
        add().assertNoErrors()
        assertEquals(changes(added = 2), sync())
        val tab = listOf("Local videos")
        assertEquals(mapOf("Some Film" to tab, "Some Show" to tab), library())

        val film = browse().getValue("Some Film")
        setInLibrary(film, false)
        assertEquals(changes(), sync())
        assertEquals(setOf("Some Show"), library().keys)
        setInLibrary(film, true)
        assertEquals(mapOf("Some Film" to tab, "Some Show" to tab), library())

        assertEquals(
            listOf(mapOf("key" to "Videos", "showInLibrary" to false)),
            show(false).assertNoErrors().dataPath("showLocalVideoFolder", "localVideoFolders"),
        )
        assertEquals(emptyMap(), library())
        assertEquals(changes(), sync())
        show(true).assertNoErrors()
        assertEquals(changes(added = 2), sync())

        graphql("""mutation { removeLocalVideoFolder(input: {key: "Videos"}) { localVideoFolders { key } } }""").assertNoErrors()
        assertEquals(emptyMap(), library())
        assertEquals("NOT_FOUND", show(true).errorCode)
    }

    @Test
    fun `a library update brings new titles in and takes gone ones out before it checks`() {
        put("Some Film/Some Film.mkv")
        val gone = put("Gone Film/Gone Film.mkv")
        add().assertNoErrors()
        sync()
        assertTrue(gone.delete())
        put("New Film/New Film.mkv")
        LibraryUpdater.reset()
        try {
            graphql("mutation { startLibraryUpdate(input: {kind: ANIME}) { libraryCheck { total } } }").assertNoErrors()
            runBlocking { LibraryUpdater.awaitIdle() }
            assertEquals(2, LibraryUpdater.status.value.done)
            assertEquals(emptyList(), LibraryUpdater.status.value.failures)
        } finally {
            LibraryUpdater.reset()
        }
        assertEquals(setOf("Some Film", "New Film"), library().keys)
    }

    @Test
    fun `the log export has no path or title of the local videos`() {
        put("Some Film/Some Film.mkv")
        add().assertNoErrors()
        sync()
        val report = graphql("{ diagnostics }").assertNoErrors().dataPath("diagnostics") as String
        assertFalse("Some Film" in report)
        assertFalse(videos.path.replace("\\", "\\\\") in report, "where the videos are stays out")
        assertTrue(Regex(""""localVideos": \{\s*"folders": 1,\s*"reachable": 1""") in report, report)
    }

    private fun backup(): String =
        graphql("mutation { createMadoyomiBackup(input: {}) { backup { name } } }")
            .assertNoErrors()
            .dataPath("createMadoyomiBackup", "backup", "name") as String

    private fun restore(
        name: String,
        mode: String,
    ) {
        graphql("""mutation { restoreMadoyomiBackup(input: {name: "$name", mode: $mode, settings: false}) { status { state } } }""")
            .assertNoErrors()
        val status = runBlocking { MadoyomiBackupRestore.awaitEnd() }
        assertEquals(RestoreState.SUCCESS, status.state, "${status.problems}")
    }

    private fun watched(animeId: Int) = graphql("{ anime(id: $animeId) { episodes { nodes { isWatched } } } }").assertNoErrors()

    @Test
    fun `a backup holds the local videos only when it is told to, and restoring one without them leaves them alone`() {
        put("Some Film/Some Film.mkv")
        add().assertNoErrors()
        sync()
        val film = browse().getValue("Some Film")
        val episode = fetchEpisodes(film).single()
        graphql("mutation { updateEpisode(input: {id: $episode, patch: {isWatched: true}}) { episode { id } } }").assertNoErrors()
        AnimeHistory.stamp(episode, 1_700_000_000)

        fun report(name: String) =
            graphql(
                """{ validateMadoyomiBackup(name: "$name") { anime animeCategories animeHistory settingsFiles missingSources { id } } }""",
            ).assertNoErrors()
                .dataPath("validateMadoyomiBackup")

        val without = backup()
        assertEquals(listOf<Any?>(0, 0, 0), listOf("anime", "animeCategories", "animeHistory").map { report(without).path(it) })
        assertFalse(LocalVideoFolders.FILE_NAME in report(without).path("settingsFiles").asList)
        restore(without, "REPLACE")
        assertEquals(mapOf("Some Film" to listOf("Local videos")), library())
        assertEquals(1_700_000_000L, AnimeHistory.lastSeenOf(listOf(episode))[episode])

        assertEquals(
            true,
            graphql("mutation { setMadoyomiBackupSettings(input: {includeLocalVideos: true}) { settings { includeLocalVideos } } }")
                .assertNoErrors()
                .dataPath("setMadoyomiBackupSettings", "settings", "includeLocalVideos"),
        )
        Thread.sleep(1_100) // a backup's name has the second it was made
        val with = backup()
        assertEquals(listOf<Any?>(1, 1, 1), listOf("anime", "animeCategories", "animeHistory").map { report(with).path(it) })
        assertEquals(emptyList<Any>(), report(with).path("missingSources"))
        assertTrue(LocalVideoFolders.FILE_NAME in report(with).path("settingsFiles").asList)
        // a new PC, where the titles were never seen
        dbTransaction { AnimeTable.deleteWhere { AnimeTable.sourceReference eq LocalVideoSource.ID } }
        restore(with, "MERGE")
        assertEquals(mapOf("Some Film" to listOf("Local videos")), library())
        assertEquals(changes(), sync())
        assertEquals(true, watched(browse().getValue("Some Film")).dataPath("anime", "episodes", "nodes", "0", "isWatched"))
    }
}
