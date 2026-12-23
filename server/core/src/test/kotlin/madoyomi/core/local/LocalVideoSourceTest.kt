package madoyomi.core.local

/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import eu.kanade.tachiyomi.animesource.model.AnimeFilterList
import eu.kanade.tachiyomi.animesource.model.SAnime
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.runBlocking
import madoyomi.core.anime.AnimeBrowse
import madoyomi.core.anime.AnimeDetails
import madoyomi.core.anime.AnimeEntries
import madoyomi.core.anime.AnimeGetSource
import madoyomi.core.anime.FakeAnimeSource
import madoyomi.core.anime.ScratchDatabase
import madoyomi.core.anime.model.table.AnimeTable
import madoyomi.core.anime.model.table.EpisodeTable
import madoyomi.core.downloads.AnimeDownloads
import madoyomi.core.downloads.DownloadSettings
import madoyomi.core.downloads.DownloadSettingsStore
import madoyomi.core.downloads.ReadingDownloads
import madoyomi.core.error.ErrorCode
import madoyomi.core.error.MadoyomiException
import madoyomi.exthost.ExtensionKind
import org.jetbrains.exposed.v1.core.eq
import org.jetbrains.exposed.v1.jdbc.selectAll
import org.jetbrains.exposed.v1.jdbc.update
import org.junit.jupiter.api.AfterAll
import org.junit.jupiter.api.AfterEach
import org.junit.jupiter.api.BeforeAll
import org.junit.jupiter.api.BeforeEach
import org.junit.jupiter.api.io.TempDir
import suwayomi.tachidesk.server.database.dbTransaction
import suwayomi.tachidesk.test.ApplicationTest
import java.io.File
import java.nio.file.Files
import java.nio.file.Path
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith
import kotlin.test.assertFalse
import kotlin.test.assertNotEquals
import kotlin.test.assertNotNull
import kotlin.test.assertNull
import kotlin.test.assertSame
import kotlin.test.assertTrue

/** [LocalVideoSource] and what it stands on, over folders of made-up files. */
class LocalVideoSourceTest {
    companion object {
        private lateinit var db: ScratchDatabase

        @BeforeAll
        @JvmStatic
        fun beforeAll() {
            ApplicationTest.testingSetup()
            db = ScratchDatabase()
        }

        @AfterAll
        @JvmStatic
        fun afterAll() {
            db.close()
        }
    }

    @TempDir
    lateinit var tmp: Path

    private val videos: File get() = tmp.resolve("Videos").toFile()

    @BeforeEach
    fun setUp() {
        videos.mkdirs()
        LocalVideoFolders.fileOverride = tmp.resolve("local-videos.json").toFile()
        LocalVideoFolders.reload()
        LocalVideoLibrary.reset()
        FakeAnimeSource.clearRows(LocalVideoSource.ID)
    }

    @AfterEach
    fun tearDown() {
        LocalVideoFolders.fileOverride = null
        LocalVideoFolders.reload()
        LocalVideoLibrary.reset()
        FakeAnimeSource.clearRows(LocalVideoSource.ID)
    }

    private fun put(
        path: String,
        text: String = path,
        root: File = videos,
    ): File =
        File(root, path).apply {
            parentFile.mkdirs()
            writeText(text)
        }

    /** The layout people have: groups of folders, a folder per movie, a series, things that aren't videos. */
    private fun library() {
        put("# Some Universe/2. Some Film - Part Two [2019]/Some Film - Part Two.mkv")
        put("# Some Universe/2. Some Film - Part Two [2019]/Some Film - Part Two.srt")
        put("# Some Universe/12. Some Film - The End [2023]/Some Film - The End.mp4")
        put("- Drama/Quiet Collection/1 Quiet [2001]/Quiet.avi")
        put("- Drama/Quiet Collection/1 Quiet [2001]/desktop.ini")
        put("- Drama/Quiet Collection/2 Quieter [2003]/Quieter.mkv")
        put("1408 [2030]/1408.mkv")
        put("Some Show/Some Show S01E02 - Two.mkv")
        put("Some Show/Some Show S01E10 - Ten.mkv")
        put("Some Show/Some Show S01E01 - One.mkv")
        put("Loose Film.mp4")
        put("Nothing Here [1999]/Nothing Here.srt")
        put("Zipped [1998]/Zipped.zip")
        LocalVideoFolders.add(videos.path)
    }

    private fun titles(
        query: String = "",
        filters: AnimeFilterList = LocalVideoSource.getFilterList(),
        page: Int = 1,
    ) = runBlocking { LocalVideoSource.getSearchAnime(page, query, filters).animes.map { it.title } }

    private fun browse(page: Int = 1) = runBlocking { AnimeBrowse.fetch(LocalVideoSource.ID, AnimeBrowse.Type.POPULAR, page) }

    private fun row(id: Int) = dbTransaction { AnimeTable.selectAll().where { AnimeTable.id eq id }.single() }

    private fun idOf(title: String): Int = browse().animeIds.single { row(it)[AnimeTable.title] == title }

    private fun fetch(animeId: Int) = runBlocking { AnimeDetails.fetch(animeId) }

    private fun episodes(animeId: Int) =
        dbTransaction { EpisodeTable.selectAll().where { EpisodeTable.anime eq animeId }.sortedBy { it[EpisodeTable.sourceOrder] } }

    private fun codeOf(block: () -> Unit) = assertFailsWith<MadoyomiException> { block() }.code

    // --- titles ---

    @Test
    fun `a folder with one video is a movie, one with several a series, and folders of folders only group`() {
        library()

        assertEquals(
            listOf("1408", "Loose Film", "Quiet", "Quieter", "Some Film - Part Two", "Some Film - The End", "Some Show"),
            browse().animeIds.map { row(it)[AnimeTable.title] },
            "titled as they are, and nothing for a folder without a video",
        )
        val movie = idOf("Some Film - Part Two")
        assertEquals("Videos/# Some Universe/2. Some Film - Part Two [2019]", row(movie)[AnimeTable.url])
        fetch(movie)
        val episode = episodes(movie).single()
        assertEquals("Movie", episode[EpisodeTable.name])
        assertEquals("Videos/# Some Universe/2. Some Film - Part Two [2019]/Some Film - Part Two.mkv", episode[EpisodeTable.url])
        assertTrue("[2019]" in row(movie)[AnimeTable.description]!!, "the year is in the folder's name")
        assertNotNull(row(movie)[AnimeTable.thumbnailUrl])
        assertNull(episode[EpisodeTable.previewUrl], "its cover says it all")

        val series = idOf("Some Show")
        val listed = fetch(series).episodeIds
        assertEquals(
            listOf("Some Show S01E01 - One", "Some Show S01E02 - Two", "Some Show S01E10 - Ten"),
            episodes(series).map { it[EpisodeTable.name] },
        )
        assertEquals(listOf(1f, 2f, 10f), episodes(series).map { it[EpisodeTable.episodeNumber] })
        assertEquals(episodes(series).map { it[EpisodeTable.id].value }.reversed(), listed, "the newest first, as sources list them")
        assertEquals(3, episodes(series).mapNotNull { it[EpisodeTable.previewUrl] }.toSet().size)

        val loose = idOf("Loose Film")
        assertEquals("Videos/Loose Film.mp4", row(loose)[AnimeTable.url])
        fetch(loose)
        assertEquals("Movie", episodes(loose).single()[EpisodeTable.name])
    }

    @Test
    fun `search looks at the title and its folders, and the filters pick a folder and an order`() {
        library()

        assertEquals(listOf("Some Film - Part Two"), titles("part TWO"))
        assertEquals(listOf("Quieter"), titles("2003"), "the year in the folder's name")
        assertEquals(listOf("Quiet", "Quieter"), titles("drama"))
        assertEquals(emptyList(), titles("nowhere"))
        assertEquals(
            listOf("Some Film - Part Two", "Some Film - The End", "Quiet", "Quieter", "1408", "Loose Film", "Some Show"),
            titles(),
            "in the folders' order, 2 before 12",
        )

        val filters = LocalVideoSource.getFilterList()
        val folder = filters.filterIsInstance<LocalVideoSource.FolderFilter>().single()
        assertEquals(listOf("All folders", "# Some Universe", "- Drama", "- Drama / Quiet Collection"), folder.values.toList())
        folder.state = 2
        assertEquals(listOf("Quiet", "Quieter"), titles(filters = filters))
        filters.filterIsInstance<LocalVideoSource.SortFilter>().single().state =
            eu.kanade.tachiyomi.animesource.model.AnimeFilter.Sort
                .Selection(LocalVideoSource.SortFilter.TITLE, false)
        assertEquals(listOf("Quieter", "Quiet"), titles(filters = filters))

        // a second folder: each one is a group too
        put("Home Clip.mov", root = tmp.resolve("Clips").toFile())
        LocalVideoFolders.add(tmp.resolve("Clips").toString())
        val both = LocalVideoSource.getFilterList().filterIsInstance<LocalVideoSource.FolderFilter>().single()
        assertEquals(listOf("All folders", "Clips", "Videos", "Videos / # Some Universe"), both.values.take(4))
    }

    @Test
    fun `thousands of files with long and non-ASCII names are listed a page at a time by one scan`() {
        val name = "\u6620\u753b \u00e9t\u00e9 "
        repeat(1_500) { i -> put("Group ${i % 7}/$name$i/$name$i.mkv", "x") }
        // a name as long as Windows takes, in folders that go past its old path limit
        val long = "L".repeat(180)
        put("$long/$long/$long.mkv", "x")
        LocalVideoFolders.add(videos.path)

        val seen = mutableListOf<Int>()
        var page = 1
        do {
            val result = browse(page++)
            seen += result.animeIds
        } while (result.hasNextPage)
        assertEquals(1_501, seen.toSet().size)
        assertEquals(1_501, seen.size)
        assertEquals(listOf("${name}77"), titles("ete 77").take(1))
        val longId = seen.single { row(it)[AnimeTable.title] == long }
        fetch(longId)
        assertEquals(1, episodes(longId).size)

        // callers that ask at the same time share a scan
        LocalVideoLibrary.reset()
        val scans = runBlocking { List(8) { async { LocalVideoLibrary.scan() } }.awaitAll() }
        assertTrue(scans.toSet().size <= 2, "${scans.toSet().size} scans for 8 callers")
    }

    @Test
    fun `an added video shows on the next opening, and a replaced file keeps its progress`() {
        library()
        val movie = idOf("Quiet")
        fetch(movie)
        val before = episodes(movie).single()
        dbTransaction {
            EpisodeTable.update({ EpisodeTable.id eq before[EpisodeTable.id] }) {
                it[lastSecondSeen] = 90_000
                it[totalSeconds] = 600_000
            }
        }
        // the same movie in another format
        val folder = File(videos, "- Drama/Quiet Collection/1 Quiet [2001]")
        File(folder, "Quiet.avi").delete()
        put("- Drama/Quiet Collection/1 Quiet [2001]/Quiet.mkv")
        put("New Film [2024]/New Film.mkv")

        assertTrue("New Film" in browse().animeIds.map { row(it)[AnimeTable.title] })
        fetch(movie)
        val after = episodes(movie).single()
        assertTrue(after[EpisodeTable.url].endsWith("Quiet.mkv"))
        assertEquals(90_000, after[EpisodeTable.lastSecondSeen])
    }

    // --- the folders ---

    @Test
    fun `a folder is checked before it is added, and its key stays when it moves`() {
        put("A.mkv")
        put("Sub/B.mkv")
        val added = LocalVideoFolders.add("\"${videos.path}\"")
        assertEquals("Videos", added.key)
        LocalVideoFolders.reload()
        assertEquals(listOf(added), LocalVideoFolders.list(), "kept in the file")

        for (bad in listOf(
            "",
            "Videos",
            videos.path,
            File(videos, "Sub").path,
            tmp.toString(),
            File(videos, "A.mkv").path,
            "${videos.path}-gone",
        )) {
            assertEquals(ErrorCode.BAD_REQUEST, codeOf { LocalVideoFolders.add(bad) }, bad)
        }
        val other = tmp.resolve("Other/videos").toFile().apply { mkdirs() }
        assertEquals("videos-2", LocalVideoFolders.add(other.path).key, "another folder of that name")

        val id = idOf("A")
        val moved = tmp.resolve("Moved").toFile()
        assertTrue(videos.renameTo(moved))
        assertEquals(listOf(false, true), LocalVideoFolders.status().map { it.reachable })
        LocalVideoFolders.change("Videos", moved.path)
        assertEquals(id, idOf("A"), "the same title")
        fetch(id)

        LocalVideoFolders.remove("Videos")
        assertEquals(listOf("videos-2"), LocalVideoFolders.list().map { it.key })
        assertEquals(ErrorCode.LOCAL_VIDEOS_UNREACHABLE, codeOf { fetch(id) })
        assertEquals(ErrorCode.NOT_FOUND, codeOf { LocalVideoFolders.remove("Videos") })
    }

    @Test
    fun `a folder that isn't there keeps its titles and says so`() {
        library()
        val series = idOf("Some Show")
        fetch(series)
        dbTransaction { AnimeTable.update({ AnimeTable.id eq series }) { it[inLibrary] = true } }
        val gone = tmp.resolve("Unplugged").toFile()
        assertTrue(videos.renameTo(gone))

        assertEquals(ErrorCode.LOCAL_VIDEOS_UNREACHABLE, codeOf { browse() })
        assertEquals(ErrorCode.LOCAL_VIDEOS_UNREACHABLE, codeOf { fetch(series) })
        assertEquals(
            ErrorCode.LOCAL_VIDEOS_UNREACHABLE,
            codeOf { AnimeDownloads.play(episodes(series).first()[EpisodeTable.id].value, null) },
        )
        assertEquals(3, episodes(series).size, "nothing is taken from the library")
        assertTrue(row(series)[AnimeTable.inLibrary])

        // another folder that is there still shows
        put("Clip.mkv", root = tmp.resolve("Clips").toFile())
        LocalVideoFolders.add(tmp.resolve("Clips").toString())
        assertEquals(listOf("Clip"), browse().animeIds.map { row(it)[AnimeTable.title] })

        assertTrue(gone.renameTo(videos))
        assertEquals(3, fetch(series).episodeIds.size)
        // a title's own folder that is gone, or empty now, changes nothing stored either
        File(videos, "Some Show").listFiles()!!.forEach { it.delete() }
        assertEquals(ErrorCode.NOT_FOUND, codeOf { fetch(series) })
        File(videos, "Some Show").delete()
        assertEquals(ErrorCode.NOT_FOUND, codeOf { fetch(series) })
        assertEquals(3, episodes(series).size)
    }

    @Test
    fun `no folder chosen is an empty list`() {
        assertEquals(emptyList(), browse().animeIds)
        assertEquals(1, LocalVideoSource.getFilterList().size)
    }

    // --- the limits ---

    @Test
    fun `a url that leads outside the folder is refused`() {
        library()
        val secret = put("secret.mkv", root = tmp.toFile())
        put("notes.txt")
        val crafted =
            listOf(
                "Videos/../secret.mkv",
                "Videos/Some Show/../../secret.mkv",
                "Videos/..",
                "Videos/.",
                "Videos",
                "Videos/",
                "Videos//secret.mkv",
                "../secret.mkv",
                "Videos/..\\secret.mkv",
                "Videos/${secret.path}",
                secret.path,
                "/etc/passwd",
                "Videos/Loose Film.mp4:stream",
                "https://example.com/film.mkv",
                "",
            )
        for (url in crafted) {
            assertFailsWith<MadoyomiException>(url) { LocalVideoLibrary.playable(url) }
            assertFailsWith<MadoyomiException>(url) { runBlocking { LocalVideoLibrary.title(url) } }
        }
        assertEquals(ErrorCode.NOT_FOUND, codeOf { LocalVideoLibrary.playable("Videos/notes.txt") }, "not a video")
        assertEquals(ErrorCode.NOT_FOUND, codeOf { LocalVideoLibrary.playable("Videos/Some Show") }, "a folder")
        assertEquals(
            "Loose Film.mp4",
            LocalVideoLibrary
                .playable("Videos/Loose Film.mp4")
                .file.fileName
                .toString(),
        )
    }

    @Test
    fun `a link that leads outside is neither listed nor played`() {
        library()
        val outside = tmp.resolve("Outside").toFile()
        put("Private Film/Private Film.mkv", root = outside)
        val link = File(videos, "Linked")
        // a junction needs no rights on Windows, a symbolic link does
        val made =
            if (File.separatorChar == '\\') {
                ProcessBuilder("cmd", "/c", "mklink", "/J", link.path, outside.path).start().waitFor() == 0
            } else {
                runCatching { Files.createSymbolicLink(link.toPath(), outside.toPath()) }.isSuccess
            }
        assertTrue(made && link.isDirectory, "the link was made")

        assertFalse("Private Film" in browse().animeIds.map { row(it)[AnimeTable.title] })
        assertEquals(ErrorCode.NOT_FOUND, codeOf { LocalVideoLibrary.playable("Videos/Linked/Private Film/Private Film.mkv") })
        assertEquals(ErrorCode.NOT_FOUND, codeOf { runBlocking { LocalVideoLibrary.title("Videos/Linked/Private Film") } })
        // and one that goes in circles ends
        val circle = File(videos, "Circle")
        if (File.separatorChar == '\\') {
            ProcessBuilder("cmd", "/c", "mklink", "/J", circle.path, videos.path).start().waitFor()
        } else {
            Files.createSymbolicLink(circle.toPath(), videos.toPath())
        }
        assertEquals(7, browse().animeIds.size)
        // the links go before the temporary folder is deleted
        Files.delete(circle.toPath())
        Files.delete(link.toPath())
    }

    /** Every file below [root] with what a change would show in. */
    private fun fingerprint(root: File): Map<String, List<Any>> =
        root.walkTopDown().associate {
            it.relativeTo(root).path to
                listOf(it.isFile, it.lastModified(), if (it.isFile) it.readText() else "")
        }

    @Test
    fun `nothing changes a file, not deleting downloads, not deleting after watching`() {
        library()
        val before = fingerprint(videos)
        DownloadSettingsStore.fileOverride = tmp.resolve("downloads.json").toFile()
        DownloadSettingsStore.reload()
        try {
            DownloadSettingsStore.update(DownloadSettings.Patch(autoDownload = true, downloadAhead = 3, deleteAfterWatching = true))
            val series = idOf("Some Show")
            fetch(series)
            dbTransaction { AnimeTable.update({ AnimeTable.id eq series }) { it[inLibrary] = true } }
            val ids = episodes(series).map { it[EpisodeTable.id].value }

            assertEquals(0, AnimeDownloads.enqueue(1, ids), "nothing to download")
            assertEquals(0, ReadingDownloads.ahead(ExtensionKind.ANIME, 1, ids.first()))
            dbTransaction { EpisodeTable.update({ EpisodeTable.anime eq series }) { it[watched] = true } }
            assertFalse(runBlocking { ReadingDownloads.finished(ExtensionKind.ANIME, 1, ids.first()) })
            assertEquals(0, runBlocking { AnimeDownloads.delete(ids) })
            // out of the library, and its rows gone
            dbTransaction { AnimeTable.update({ AnimeTable.id eq series }) { it[inLibrary] = false } }
            FakeAnimeSource.clearRows(LocalVideoSource.ID)
            LocalVideoFolders.remove("Videos")
        } finally {
            DownloadSettingsStore.fileOverride = null
            DownloadSettingsStore.reload()
        }
        assertEquals(before, fingerprint(videos))
    }

    @Test
    fun `only its own id is answered without an extension, and it survives a drop of all sources`() {
        AnimeGetSource.registerSource(FakeAnimeSource(LocalVideoSource.ID))
        assertSame(LocalVideoSource, runBlocking { AnimeGetSource.getSource(LocalVideoSource.ID) }, "no extension takes its place")
        AnimeGetSource.unregisterAllSources()
        assertSame(LocalVideoSource, AnimeGetSource.cached(LocalVideoSource.ID))
        assertSame(LocalVideoSource, runBlocking { AnimeGetSource.getSource(LocalVideoSource.ID) })

        assertNotEquals(0L, LocalVideoSource.ID)
        for (other in listOf(0L, LocalVideoSource.ID + 1, -LocalVideoSource.ID)) {
            assertNull(AnimeGetSource.cached(other))
            assertEquals(ErrorCode.NOT_FOUND, codeOf { runBlocking { AnimeGetSource.getSource(other) } })
        }
    }

    @Test
    fun `the player gets the file and its subtitles, and is told not to look for more`() {
        library()
        val url = "Videos/# Some Universe/2. Some Film - Part Two [2019]/Some Film - Part Two.mkv"
        val video = LocalVideoLibrary.playable(url).toVideo()
        val file = File(videos, url.removePrefix("Videos/")).toPath().toRealPath()
        assertEquals(file.toString(), video.videoUrl)
        assertEquals(listOf(file.resolveSibling("Some Film - Part Two.srt").toString()), video.subtitleTracks.map { it.url })
        assertEquals(listOf("sub-auto" to "no"), video.mpvArgs)
        assertEquals("Local file", video.videoTitle, "the log doesn't name it")

        val sAnime = SAnime.create().apply { this.url = "Videos/Some Show" }
        val update = runBlocking { LocalVideoSource.getAnimeEpisodeUpdate(sAnime, emptyList(), fetchDetails = false, fetchEpisodes = true) }
        assertEquals(3, update.episodes.size)
        assertSame(sAnime, update.anime)
    }

    @Test
    fun `a changed picture changes the cover's marker, and poster comes before the video's own`() {
        library()

        fun cover() = runBlocking { LocalVideoLibrary.title("Videos/1408 [2030]") }.cover
        assertEquals(LocalVideoLibrary.CoverKind.FRAME, cover().kind)
        val frame = cover().marker
        put("1408 [2030]/1408.png")
        assertEquals("1408.png", cover().file.name)
        put("1408 [2030]/Cover.JPG")
        assertEquals("Cover.JPG", cover().file.name)
        put("1408 [2030]/poster.webp")
        assertEquals("poster.webp", cover().file.name)
        assertNotEquals(frame, cover().marker)
        val poster = cover().marker
        put("1408 [2030]/poster.webp", "another picture")
        assertNotEquals(poster, cover().marker)
        // a poster in the chosen folder itself is no movie's
        put("poster.jpg")
        assertEquals(LocalVideoLibrary.CoverKind.FRAME, runBlocking { LocalVideoLibrary.title("Videos/Loose Film.mp4") }.cover.kind)
        assertEquals(AnimeEntries.animeRow(idOf("1408"))[AnimeTable.thumbnailUrl], cover().marker)
    }
}
