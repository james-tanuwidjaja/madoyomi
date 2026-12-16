package madoyomi.api

/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import eu.kanade.tachiyomi.source.Source
import eu.kanade.tachiyomi.source.model.FilterList
import eu.kanade.tachiyomi.source.model.MangasPage
import eu.kanade.tachiyomi.source.model.Page
import eu.kanade.tachiyomi.source.model.SChapter
import eu.kanade.tachiyomi.source.model.SManga
import eu.kanade.tachiyomi.source.model.SMangaUpdate
import kotlinx.serialization.json.JsonObject
import madoyomi.core.anime.AnimeCategories
import madoyomi.core.anime.FakeAnimeSource
import madoyomi.core.anime.model.table.AnimeCategoryTable
import madoyomi.core.anime.model.table.AnimeTable
import madoyomi.core.anime.model.table.EpisodeTable
import madoyomi.core.library.AnimeHistory
import org.jetbrains.exposed.v1.core.and
import org.jetbrains.exposed.v1.core.eq
import org.jetbrains.exposed.v1.jdbc.insert
import org.jetbrains.exposed.v1.jdbc.insertAndGetId
import org.jetbrains.exposed.v1.jdbc.select
import org.jetbrains.exposed.v1.jdbc.selectAll
import org.jetbrains.exposed.v1.jdbc.update
import org.junit.jupiter.api.BeforeEach
import suwayomi.tachidesk.manga.impl.util.source.GetSource
import suwayomi.tachidesk.manga.model.table.CategoryMangaTable
import suwayomi.tachidesk.manga.model.table.ChapterTable
import suwayomi.tachidesk.manga.model.table.ChapterUserTable
import suwayomi.tachidesk.manga.model.table.MangaTable
import suwayomi.tachidesk.manga.model.table.MangaUserTable
import suwayomi.tachidesk.server.database.dbTransaction
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertTrue

/** A scripted manga source for the migration: [chapters] is what it lists, newest first. */
private class MigrationMangaSource(
    override val id: Long,
) : Source {
    override val name = "Migration manga $id"
    override val lang = "en"
    override val supportsLatest = false

    @Volatile
    var chapters: List<SChapter> = emptyList()

    @Volatile
    var fail = false

    override suspend fun getPopularManga(page: Int) = MangasPage(emptyList(), false)

    override suspend fun getLatestUpdates(page: Int) = MangasPage(emptyList(), false)

    override suspend fun getSearchManga(
        page: Int,
        query: String,
        filters: FilterList,
    ) = MangasPage(emptyList(), false)

    override suspend fun getMangaUpdate(
        manga: SManga,
        chapters: List<SChapter>,
        fetchDetails: Boolean,
        fetchChapters: Boolean,
    ): SMangaUpdate {
        if (fail) error("source down")
        return SMangaUpdate(manga.apply { initialized = true }, if (fetchChapters) this.chapters else chapters)
    }

    override suspend fun getPageList(chapter: SChapter) = emptyList<Page>()
}

/**
 * Migrating an entry to another source (`migrateAnime`, `migrateManga`): the target is refreshed, gets the progress
 * by number, the categories and the history; Migrate takes the old entry out and moves the history, Copy keeps it;
 * a source failure changes nothing.
 */
class MigrationApiTest : AnimeApiTest() {
    private companion object {
        const val USER_ID = 1
    }

    // fresh per test: the class's instance is shared (PER_CLASS)
    private var oldAnimeSource = FakeAnimeSource(id = 7_401L)
    private var newAnimeSource = FakeAnimeSource(id = 7_402L)
    private var oldMangaSource = MigrationMangaSource(7_403L)
    private var newMangaSource = MigrationMangaSource(7_404L)

    @BeforeEach
    fun freshSources() {
        oldAnimeSource = FakeAnimeSource(id = 7_401L)
        newAnimeSource = FakeAnimeSource(id = 7_402L)
        oldMangaSource = MigrationMangaSource(7_403L)
        newMangaSource = MigrationMangaSource(7_404L)
    }

    private fun inLibrary(animeId: Int) =
        dbTransaction { AnimeTable.selectAll().where { AnimeTable.id eq animeId }.single()[AnimeTable.inLibrary] }

    private fun episodesOf(animeId: Int) =
        dbTransaction {
            EpisodeTable.selectAll().where { EpisodeTable.anime eq animeId }.associateBy { it[EpisodeTable.episodeNumber] }
        }

    /** A library anime of the old source with episodes 1-3: 1 watched, 2 at 30 s, both with history; in [category]. */
    private fun oldAnime(category: Int?): Pair<Int, List<Int>> {
        val id = animeRow(oldAnimeSource.id, "/old", initialized = true)
        val eps = (1..3).map { episodeRow(id, "/old/ep/$it", order = it) }
        dbTransaction {
            AnimeTable.update({ AnimeTable.id eq id }) {
                it[inLibrary] = true
                it[addedAt] = 1_000
            }
            EpisodeTable.update({ EpisodeTable.id eq eps[0] }) { it[watched] = true }
            EpisodeTable.update({ EpisodeTable.id eq eps[1] }) { it[lastSecondSeen] = 30_000 }
        }
        AnimeHistory.stamp(eps[0], 100)
        AnimeHistory.stamp(eps[1], 200)
        if (category != null) AnimeCategories.assign(listOf(id), add = listOf(category))
        return id to eps
    }

    private fun newAnime(): Int {
        newAnimeSource.episodes = { _ -> (4 downTo 1).map { FakeAnimeSource.episode("/new/ep/$it", it.toFloat()) } }
        return animeRow(newAnimeSource.id, "/new")
    }

    private fun migrateAnime(
        from: Int,
        to: Int,
        options: String = "",
    ) = graphql(
        """mutation { migrateAnime(input: {fromId: $from, toId: $to${if (options.isEmpty()) "" else ", options: {$options}"}}) {
            anime { id inLibrary } previous { id inLibrary } matched markedDone downloadsDeleted } }""",
    )

    @Test
    fun `migrating an anime carries progress, categories and history, and takes the old one out`() {
        register(oldAnimeSource)
        register(newAnimeSource)
        val watching = AnimeCategories.create("Watching")
        val (old, oldEps) = oldAnime(watching)
        val target = newAnime()

        val result = migrateAnime(old, target).assertNoErrors().dataPath("migrateAnime")
        assertEquals(true, result.path("anime", "inLibrary"))
        assertEquals(false, result.path("previous", "inLibrary"))
        assertEquals(3, result.path("matched"))
        assertEquals(1, result.path("markedDone"))

        val eps = episodesOf(target)
        assertEquals(4, eps.size)
        assertTrue(eps.getValue(1f)[EpisodeTable.watched])
        assertEquals(30_000L, eps.getValue(2f)[EpisodeTable.lastSecondSeen])
        assertFalse(eps.getValue(3f)[EpisodeTable.watched])
        assertFalse(eps.getValue(4f)[EpisodeTable.watched])

        val history = AnimeHistory.all()
        assertEquals(mapOf(eps.getValue(1f)[EpisodeTable.id].value to 100L, eps.getValue(2f)[EpisodeTable.id].value to 200L), history)
        assertTrue(oldEps.none { it in history })

        val categories = AnimeCategories.categoriesOf(listOf(target)).getValue(target).map { it[AnimeCategoryTable.id].value }
        assertEquals(listOf(watching), categories)
        assertEquals(1_000L, dbTransaction { AnimeTable.selectAll().where { AnimeTable.id eq target }.single()[AnimeTable.addedAt] })
        assertFalse(inLibrary(old))
    }

    @Test
    fun `copying an anime keeps the old one, and leaves out what isn't ticked`() {
        register(oldAnimeSource)
        register(newAnimeSource)
        val watching = AnimeCategories.create("Watching")
        val (old, oldEps) = oldAnime(watching)
        val target = newAnime()

        // as the app sends it: the options as a variable of type MigrateEntryOptionsInput
        graphql(
            """mutation(${'$'}fromId: Int!, ${'$'}toId: Int!, ${'$'}options: MigrateEntryOptionsInput!) {
                migrateAnime(input: {fromId: ${'$'}fromId, toId: ${'$'}toId, options: ${'$'}options}) { matched } }""",
            mapOf(
                "fromId" to old,
                "toId" to target,
                "options" to
                    mapOf(
                        "progress" to true,
                        "categories" to false,
                        "history" to false,
                        "deleteDownloads" to false,
                        "keepOld" to true,
                    ),
            ),
        ).assertNoErrors()

        assertTrue(inLibrary(old))
        assertTrue(inLibrary(target))
        assertTrue(episodesOf(target).getValue(1f)[EpisodeTable.watched])
        assertEquals(setOf(oldEps[0], oldEps[1]), AnimeHistory.all().keys)
        assertEquals(emptyList(), AnimeCategories.categoriesOf(listOf(target)).getValue(target))
    }

    @Test
    fun `a failing target source changes nothing, and an entry can't be migrated to itself`() {
        register(oldAnimeSource)
        register(newAnimeSource)
        val (old, _) = oldAnime(null)
        val target = newAnime()
        newAnimeSource.details = { error("source down") }

        val response = migrateAnime(old, target)
        assertFalse(response.errors.isNullOrEmpty())
        assertTrue(inLibrary(old))
        assertFalse(inLibrary(target))
        assertEquals(0, episodesOf(target).size)

        assertEquals("BAD_REQUEST", migrateAnime(old, old).errorCode)
    }

    // manga: upstream's per-user tables

    private fun mangaRow(
        sourceId: Long,
        url: String,
    ): Int =
        dbTransaction {
            MangaTable
                .insertAndGetId {
                    it[MangaTable.url] = url
                    it[title] = "Title $url"
                    it[initialized] = true
                    it[sourceReference] = sourceId
                    it[memo] = JsonObject(emptyMap())
                }.value
        }

    private fun chapterRow(
        mangaId: Int,
        number: Int,
    ): Int =
        dbTransaction {
            ChapterTable
                .insertAndGetId {
                    it[url] = "/manga/$mangaId/ch/$number"
                    it[name] = "Chapter $number"
                    it[chapter_number] = number.toFloat()
                    it[sourceOrder] = number
                    it[manga] = mangaId
                    it[memo] = JsonObject(emptyMap())
                }.value
        }

    private fun createCategory(name: String): Int =
        graphql("""mutation { createCategory(input: {name: "$name"}) { category { id } } }""")
            .assertNoErrors()
            .dataPath("createCategory", "category", "id") as Int

    private fun mangaInLibrary(mangaId: Int) =
        dbTransaction {
            MangaUserTable
                .selectAll()
                .where { (MangaUserTable.manga eq mangaId) and (MangaUserTable.user eq USER_ID) }
                .singleOrNull()
                ?.get(MangaUserTable.inLibrary) ?: false
        }

    private fun chapterUser(mangaId: Int) =
        dbTransaction {
            (ChapterTable innerJoin ChapterUserTable)
                .selectAll()
                .where { (ChapterTable.manga eq mangaId) and (ChapterUserTable.user eq USER_ID) }
                .associateBy { it[ChapterTable.chapter_number] }
        }

    @Test
    fun `migrating a manga carries read marks, pages, categories and history`() {
        GetSource.registerSource(oldMangaSource.id to oldMangaSource)
        GetSource.registerSource(newMangaSource.id to newMangaSource)
        val reading = createCategory("Reading")
        val old = mangaRow(oldMangaSource.id, "/old")
        val chapters = (1..3).map { chapterRow(old, it) }
        dbTransaction {
            MangaUserTable.insert {
                it[manga] = old
                it[user] = USER_ID
                it[inLibrary] = true
                it[inLibraryAt] = 1_000
            }
            ChapterUserTable.insert {
                it[chapter] = chapters[0]
                it[user] = USER_ID
                it[isRead] = true
                it[lastReadAt] = 100
            }
            ChapterUserTable.insert {
                it[chapter] = chapters[1]
                it[user] = USER_ID
                it[lastPageRead] = 5
                it[lastReadAt] = 200
            }
            CategoryMangaTable.insert {
                it[category] = reading
                it[manga] = old
                it[user] = USER_ID
            }
        }
        newMangaSource.chapters =
            (3 downTo 1).map { n ->
                SChapter.create().apply {
                    url = "/new/ch/$n"
                    name = "Chapter $n"
                    chapter_number = n.toFloat()
                }
            }
        val target = mangaRow(newMangaSource.id, "/new")

        val result =
            graphql(
                """mutation { migrateManga(input: {fromId: $old, toId: $target}) {
                    manga { id inLibrary } previous { inLibrary } matched markedDone } }""",
            ).assertNoErrors().dataPath("migrateManga")
        assertEquals(true, result.path("manga", "inLibrary"))
        assertEquals(false, result.path("previous", "inLibrary"))
        assertEquals(3, result.path("matched"))

        val rows = chapterUser(target)
        assertTrue(rows.getValue(1f)[ChapterUserTable.isRead])
        assertEquals(100L, rows.getValue(1f)[ChapterUserTable.lastReadAt])
        assertEquals(5, rows.getValue(2f)[ChapterUserTable.lastPageRead])
        assertEquals(200L, rows.getValue(2f)[ChapterUserTable.lastReadAt])
        assertTrue(chapterUser(old).values.all { it[ChapterUserTable.lastReadAt] == 0L })

        val categories =
            dbTransaction {
                CategoryMangaTable
                    .select(CategoryMangaTable.category)
                    .where { CategoryMangaTable.manga eq target }
                    .map { it[CategoryMangaTable.category].value }
            }
        assertEquals(listOf(reading), categories)
        assertTrue(mangaInLibrary(target))
        assertFalse(mangaInLibrary(old))
    }

    @Test
    fun `a failing manga source changes nothing`() {
        GetSource.registerSource(oldMangaSource.id to oldMangaSource)
        GetSource.registerSource(newMangaSource.id to newMangaSource)
        val old = mangaRow(oldMangaSource.id, "/old")
        dbTransaction {
            MangaUserTable.insert {
                it[manga] = old
                it[user] = USER_ID
                it[inLibrary] = true
            }
        }
        val target = mangaRow(newMangaSource.id, "/new")
        newMangaSource.fail = true

        val response = graphql("""mutation { migrateManga(input: {fromId: $old, toId: $target}) { matched } }""")
        assertFalse(response.errors.isNullOrEmpty())
        assertTrue(mangaInLibrary(old))
        assertFalse(mangaInLibrary(target))
    }
}
