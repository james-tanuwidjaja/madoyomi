package madoyomi.core.local

/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.runBlocking
import madoyomi.core.anime.AnimeCategories
import madoyomi.core.anime.AnimeEntries
import madoyomi.core.anime.FakeAnimeSource
import madoyomi.core.anime.ScratchDatabase
import madoyomi.core.anime.model.table.AnimeCategoryTable
import madoyomi.core.anime.model.table.AnimeTable
import madoyomi.core.anime.model.table.EpisodeTable
import madoyomi.core.library.LibraryUpdateMarks
import madoyomi.core.library.LibraryUpdatesFeed
import madoyomi.core.local.LocalVideoShelf.Changes
import org.jetbrains.exposed.v1.core.ResultRow
import org.jetbrains.exposed.v1.core.eq
import org.jetbrains.exposed.v1.jdbc.deleteWhere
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
import java.nio.file.Path
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNull
import kotlin.test.assertTrue

/** [LocalVideoShelf]: the library follows the folders, over made-up files. */
class LocalVideoShelfTest {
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
        clear()
    }

    @AfterEach
    fun tearDown() {
        LocalVideoFolders.fileOverride = null
        clear()
    }

    private fun clear() {
        LocalVideoFolders.reload()
        LocalVideoLibrary.reset()
        FakeAnimeSource.clearRows(LocalVideoSource.ID)
        dbTransaction { AnimeCategoryTable.deleteWhere { AnimeCategoryTable.isDefaultCategory eq false } }
    }

    private fun put(
        path: String,
        root: File = videos,
    ): File =
        File(root, path).apply {
            parentFile.mkdirs()
            writeText(path)
        }

    private fun files() {
        put("Quiet [2001]/Quiet.mkv")
        put("Some Show/1x01.mkv")
        put("Some Show/1x02.mkv")
        put("Loose Film.mp4")
    }

    private fun sync(newEpisodes: Boolean = true) = runBlocking { LocalVideoShelf.sync(newEpisodes = newEpisodes) }

    private fun rows() = dbTransaction { AnimeTable.selectAll().where { AnimeTable.sourceReference eq LocalVideoSource.ID }.toList() }

    private fun library() = rows().filter { it[AnimeTable.inLibrary] }.map { it[AnimeTable.title] }.sorted()

    private fun row(title: String): ResultRow = rows().single { it[AnimeTable.title] == title }

    private fun id(title: String) = row(title)[AnimeTable.id].value

    private fun episodes(animeId: Int) =
        dbTransaction { EpisodeTable.selectAll().where { EpisodeTable.anime eq animeId }.sortedBy { it[EpisodeTable.sourceOrder] } }

    private fun categories() = AnimeCategories.list().filterNot { it[AnimeCategoryTable.isDefaultCategory] }

    private fun categoryNames(title: String) =
        AnimeCategories
            .categoriesOf(listOf(id(title)))
            .values
            .single()
            .map { it[AnimeCategoryTable.name] }

    /** As the library's button does. */
    private fun setInLibrary(
        title: String,
        inLibrary: Boolean,
    ) {
        val id = id(title)
        LocalVideoShelf.changedByUser(listOf(id), inLibrary)
        dbTransaction { AnimeTable.update({ AnimeTable.id eq id }) { it[AnimeTable.inLibrary] = inLibrary } }
    }

    private val all = listOf("Loose Film", "Quiet", "Some Show")

    @Test
    fun `every title of a folder is in the library, in its own category, with its episodes and none of them new`() {
        files()
        assertEquals(Changes(), sync(), "no folder")
        assertTrue(categories().isEmpty())
        LocalVideoFolders.add(videos.path)

        assertEquals(Changes(added = 3), sync())
        assertEquals(all, library())
        all.forEach { assertEquals(listOf("Local videos"), categoryNames(it)) }
        assertEquals(listOf("1x01", "1x02"), episodes(id("Some Show")).map { it[EpisodeTable.name] })
        val quiet = row("Quiet")
        assertTrue(quiet[AnimeTable.initialized], "nothing left to fetch when it is opened")
        assertEquals(File(videos, "Quiet [2001]/Quiet.mkv").lastModified() / 1000, quiet[AnimeTable.addedAt])
        assertEquals(emptyList(), LibraryUpdateMarks.anime())
        assertEquals(emptyList(), LibraryUpdatesFeed.anime(50, 0).items)

        assertEquals(Changes(), sync(), "nothing changed")
    }

    @Test
    fun `a new episode is added and marked, and a new cover or name is taken over`() {
        files()
        LocalVideoFolders.add(videos.path)
        sync()
        val show = id("Some Show")
        dbTransaction { EpisodeTable.update({ EpisodeTable.anime eq show }) { it[fetchedAt] = 1 } }
        put("Some Show/1x03.mkv")
        put("Quiet [2001]/poster.jpg")

        assertEquals(Changes(), sync(newEpisodes = false), "left to the library update")
        assertEquals(2, episodes(show).size)
        assertEquals(Changes(updated = 2), sync())
        assertEquals(listOf("1x01", "1x02", "1x03"), episodes(show).map { it[EpisodeTable.name] })
        assertEquals(listOf(show to 1), LibraryUpdateMarks.anime().map { it.entryId to it.newCount })
        assertTrue(row("Quiet")[AnimeTable.thumbnailUrl]!!.startsWith("local:picture:"))

        // a second video makes a series of a film
        put("Quiet [2001]/Quiet 2.mkv")
        assertEquals(Changes(updated = 1), sync())
        assertEquals(listOf("Loose Film", "Quiet [2001]", "Some Show"), library())
    }

    @Test
    fun `a title whose files are gone leaves, and is back with its progress and category`() {
        files()
        LocalVideoFolders.add(videos.path)
        sync()
        val quiet = id("Quiet")
        val mine = AnimeCategories.create("Mine")
        AnimeCategories.assign(listOf(quiet), add = listOf(mine), clear = true)
        dbTransaction { EpisodeTable.update({ EpisodeTable.anime eq quiet }) { it[watched] = true } }
        assertTrue(File(videos, "Quiet [2001]/Quiet.mkv").delete())

        assertEquals(Changes(removed = 1), sync())
        assertEquals(listOf("Loose Film", "Some Show"), library())
        put("Quiet [2001]/Quiet.mkv")
        assertEquals(Changes(added = 1), sync())
        assertEquals(quiet, id("Quiet"))
        assertTrue(episodes(quiet).single()[EpisodeTable.watched])
        assertEquals(listOf("Mine"), categoryNames("Quiet"))
    }

    @Test
    fun `an unplugged drive takes nothing out`() {
        files()
        LocalVideoFolders.add(videos.path)
        sync()
        val gone = tmp.resolve("Unplugged").toFile()
        assertTrue(videos.renameTo(gone))
        assertEquals(Changes(), sync())
        assertEquals(all, library())

        // the other folders still count
        put("Clip.mkv", root = tmp.resolve("Clips").toFile())
        LocalVideoFolders.add(tmp.resolve("Clips").toString())
        assertEquals(Changes(added = 1), sync())
        assertEquals(listOf("Clip") + all, library())
        assertTrue(gone.renameTo(videos))
        assertEquals(Changes(), sync())
    }

    @Test
    fun `a folder that couldn't be read says nothing about its titles`() {
        val scan = LocalVideoLibrary.Snapshot(emptyList(), emptyList(), emptyList(), listOf("Videos/Drama"), 0, 0)
        assertTrue(scan.isUnread("Videos/Drama"))
        assertTrue(scan.isUnread("Videos/Drama/Quiet"))
        assertFalse(scan.isUnread("Videos/Drama 2/Quiet"))
        assertFalse(scan.isUnread("Videos"))
    }

    @Test
    fun `a title the user takes out stays out until they add it again`() {
        files()
        LocalVideoFolders.add(videos.path)
        sync()
        setInLibrary("Quiet", false)
        assertEquals(Changes(), sync())
        LocalVideoFolders.reload()
        LocalVideoLibrary.reset()
        assertEquals(Changes(), sync(), "after a restart too")
        assertEquals(listOf("Loose Film", "Some Show"), library())

        setInLibrary("Quiet", true)
        assertEquals(emptyList(), LocalVideoFolders.settings().removed)
        sync()
        assertEquals(all, library())
    }

    @Test
    fun `a folder that doesn't show in the library leaves it alone, and hiding or removing one takes its titles out`() {
        files()
        val key = LocalVideoFolders.add(videos.path).key
        put("Clip.mkv", root = tmp.resolve("Clips").toFile())
        val clips = LocalVideoFolders.add(tmp.resolve("Clips").toString()).key
        sync()

        LocalVideoFolders.show(key, false)
        runBlocking { LocalVideoShelf.folderHidden(key) }
        assertEquals(listOf("Clip"), library())
        assertEquals(Changes(), sync())
        // one added by hand stays, and taking it out again isn't remembered
        setInLibrary("Quiet", true)
        assertEquals(Changes(), sync())
        assertEquals(listOf("Clip", "Quiet"), library())
        setInLibrary("Quiet", false)
        assertEquals(emptyList(), LocalVideoFolders.settings().removed)

        LocalVideoFolders.remove(clips)
        runBlocking { LocalVideoShelf.folderHidden(clips) }
        assertEquals(emptyList(), library())
        assertTrue(categories().isEmpty(), "the empty category goes with the last folder shown")

        LocalVideoFolders.show(key, true)
        assertEquals(Changes(added = 3), sync())
        assertEquals(listOf("Local videos"), categoryNames("Quiet"))
    }

    @Test
    fun `the category can be renamed, and isn't made again after the user deletes it`() {
        files()
        LocalVideoFolders.add(videos.path)
        sync()
        val tab = categories().single()[AnimeCategoryTable.id].value
        AnimeCategories.update(tab, name = "On this PC")
        put("New Film.mkv")
        sync()
        assertEquals(listOf("On this PC"), categoryNames("New Film"))

        AnimeCategories.delete(tab)
        put("Newer Film.mkv")
        assertEquals(Changes(added = 1), sync())
        assertTrue(categories().isEmpty())
        assertEquals(5, library().size)

        // adding a folder asks for it again, and the titles in no category go into it
        put("Clip.mkv", root = tmp.resolve("Clips").toFile())
        LocalVideoFolders.add(tmp.resolve("Clips").toString())
        sync()
        assertEquals(listOf("Local videos"), categoryNames("Clip"))
        assertEquals(listOf("Local videos"), categoryNames("Newer Film"))
    }

    @Test
    fun `titles added by hand before go into the new category, but not out of another`() {
        files()
        LocalVideoFolders.add(videos.path)
        LocalVideoFolders.show("Videos", false)
        runBlocking { LocalVideoSource.getPopularAnime(1) }.let { AnimeEntries.upsert(LocalVideoSource.ID, it.animes) }
        setInLibrary("Quiet", true)
        setInLibrary("Some Show", true)
        val named = AnimeCategories.create("local VIDEOS")
        val mine = AnimeCategories.create("Mine")
        AnimeCategories.assign(listOf(id("Some Show")), add = listOf(mine))

        LocalVideoFolders.show("Videos", true)
        assertEquals(1, sync().added)
        assertEquals(listOf("local VIDEOS"), categoryNames("Quiet"), "the user's own category of that name is taken")
        assertEquals(listOf("local VIDEOS"), categoryNames("Loose Film"))
        assertEquals(listOf("Mine"), categoryNames("Some Show"))
        assertEquals(named, categories().single { LocalVideoShelf.isTab(it) }[AnimeCategoryTable.id].value)
    }

    @Test
    fun `an older settings file shows its folders`() {
        files()
        LocalVideoFolders.file().writeText(
            """{"folders": [{"key": "Videos", "path": "${videos.path.replace("\\", "\\\\")}"}]}""",
        )
        LocalVideoFolders.reload()
        assertEquals(Changes(added = 3), sync())
    }

    @Test
    fun `thousands of titles are added at once, by several callers`() {
        repeat(1_500) { put("Group ${it % 7}/Film $it/Film $it.mkv") }
        LocalVideoFolders.add(videos.path)
        val startedAt = System.nanoTime()
        val changes = runBlocking { List(3) { async { LocalVideoShelf.sync() } }.awaitAll() }
        println("1500 titles added in ${(System.nanoTime() - startedAt) / 1_000_000} ms")
        assertEquals(1_500, changes.sumOf { it.added })
        assertEquals(1_500, library().size)
        assertNull(rows().firstOrNull { episodes(it[AnimeTable.id].value).size != 1 })
        val again = System.nanoTime()
        assertEquals(Changes(), sync())
        println("1500 titles checked in ${(System.nanoTime() - again) / 1_000_000} ms")
    }
}
