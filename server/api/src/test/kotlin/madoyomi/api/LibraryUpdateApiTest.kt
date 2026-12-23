package madoyomi.api

/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import eu.kanade.tachiyomi.animesource.model.FetchType
import eu.kanade.tachiyomi.animesource.model.SAnime
import eu.kanade.tachiyomi.source.Source
import eu.kanade.tachiyomi.source.model.FilterList
import eu.kanade.tachiyomi.source.model.MangasPage
import eu.kanade.tachiyomi.source.model.Page
import eu.kanade.tachiyomi.source.model.SChapter
import eu.kanade.tachiyomi.source.model.SManga
import eu.kanade.tachiyomi.source.model.SMangaUpdate
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.withTimeout
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import madoyomi.core.anime.FakeAnimeSource
import madoyomi.core.anime.FakeAnimeSource.Companion.episode
import madoyomi.core.anime.model.table.AnimeTable
import madoyomi.core.anime.model.table.EpisodeTable
import madoyomi.core.library.LibraryUpdateScheduler
import madoyomi.core.library.LibraryUpdateSettings
import madoyomi.core.library.LibraryUpdateSettingsStore
import madoyomi.core.library.LibraryUpdater
import madoyomi.exthost.ExtensionKind
import org.jetbrains.exposed.v1.core.eq
import org.jetbrains.exposed.v1.core.inList
import org.jetbrains.exposed.v1.jdbc.insert
import org.jetbrains.exposed.v1.jdbc.insertAndGetId
import org.jetbrains.exposed.v1.jdbc.selectAll
import org.jetbrains.exposed.v1.jdbc.update
import org.junit.jupiter.api.AfterEach
import org.junit.jupiter.api.BeforeEach
import org.junit.jupiter.api.Test
import suwayomi.tachidesk.manga.impl.util.source.GetSource
import suwayomi.tachidesk.manga.model.table.ChapterTable
import suwayomi.tachidesk.manga.model.table.MangaTable
import suwayomi.tachidesk.manga.model.table.MangaUserTable
import suwayomi.tachidesk.server.database.dbTransaction
import java.time.Instant
import java.time.LocalDate
import java.time.LocalDateTime
import java.time.ZoneId
import java.util.Collections
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.atomic.AtomicInteger
import kotlin.test.assertEquals
import kotlin.test.assertTrue

/** A scripted manga source: [chapters] is what the source lists, newest first. */
private class FakeMangaSource(
    override val id: Long,
) : Source {
    override val name = "Fake manga $id"
    override val lang = "en"
    override val supportsLatest = false

    @Volatile
    var chapters: List<SChapter> = emptyList()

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
    ) = SMangaUpdate(manga, if (fetchChapters) this.chapters else chapters)

    override suspend fun getPageList(chapter: SChapter) = emptyList<Page>()

    companion object {
        fun chapter(
            url: String,
            number: Float,
        ): SChapter =
            SChapter.create().apply {
                this.url = url
                name = "Chapter $number"
                chapter_number = number
            }
    }
}

/**
 * The library update check: the update diff of both kinds with the new items counted, marked and
 * listed in the Updates feed (an entry's first fetch left out, a re-listed item not new), the category and settings
 * filters, one entry at a time per source with the stagger and the parallel-source limit, stop, the subscription, the
 * settings and the schedule.
 */
class LibraryUpdateApiTest : AnimeApiTest() {
    private val now get() = Instant.now().epochSecond

    @BeforeEach
    fun freshUpdater() {
        LibraryUpdateSettingsStore.fileOverride =
            kotlin.io.path
                .createTempFile("library-update", ".json")
                .toFile()
                .also { it.delete() }
        LibraryUpdateSettingsStore.reload()
        LibraryUpdater.reset()
        LibraryUpdater.staggerMs = 0
        LibraryUpdater.parallelSourcesOverride = null
        LibraryUpdater.checkOverride = null
    }

    @AfterEach
    fun resetUpdater() {
        LibraryUpdateScheduler.stop()
        LibraryUpdateScheduler.intervalOverrideMs = null
        LibraryUpdateScheduler.startupDelayMs = 60_000
        LibraryUpdater.reset()
        LibraryUpdater.staggerMs = 1_000
        LibraryUpdater.parallelSourcesOverride = null
        LibraryUpdater.checkOverride = null
        LibraryUpdateSettingsStore.fileOverride?.delete()
        LibraryUpdateSettingsStore.fileOverride = null
        LibraryUpdateSettingsStore.reload()
        GetSource.unregisterAllSources()
    }

    private fun libraryAnime(
        sourceId: Long,
        url: String,
        status: Int = SAnime.ONGOING,
    ): Int {
        val id = animeRow(sourceId, url, initialized = true)
        dbTransaction {
            AnimeTable.update({ AnimeTable.id eq id }) {
                it[inLibrary] = true
                it[addedAt] = now - 3_600
                it[AnimeTable.status] = status
            }
        }
        return id
    }

    private fun oldEpisode(
        animeId: Int,
        url: String,
        order: Int,
    ): Int {
        val id = episodeRow(animeId, url, order)
        dbTransaction { EpisodeTable.update({ EpisodeTable.id eq id }) { it[fetchedAt] = now - 7_200 } }
        return id
    }

    private fun libraryManga(
        sourceId: Long,
        title: String,
        status: Int = 1,
    ): Int =
        dbTransaction {
            val id =
                MangaTable
                    .insertAndGetId {
                        it[url] = "/manga/$title"
                        it[this.title] = title
                        it[initialized] = true
                        it[sourceReference] = sourceId
                        it[memo] = JsonObject(emptyMap())
                        it[MangaTable.status] = status
                    }.value
            MangaUserTable.insert {
                it[manga] = id
                it[user] = 1
                it[inLibrary] = true
                it[inLibraryAt] = now - 3_600
            }
            id
        }

    private fun oldChapter(
        mangaId: Int,
        url: String,
        number: Int,
    ) = dbTransaction {
        ChapterTable.insert {
            it[ChapterTable.url] = url
            it[name] = "Chapter $number"
            it[chapter_number] = number.toFloat()
            it[sourceOrder] = number
            it[manga] = mangaId
            it[fetchedAt] = now - 7_200
            it[memo] = JsonObject(emptyMap())
        }
    }

    private fun start(input: String = ""): Map<*, *> =
        graphql(
            """mutation { startLibraryUpdate(input: {$input}) { libraryCheck { running total done skipped } } }""",
        ).assertNoErrors().dataPath("startLibraryUpdate", "libraryCheck") as Map<*, *>

    private fun finished(): Map<*, *> {
        runBlocking { LibraryUpdater.awaitIdle() }
        return graphql(
            "{ libraryCheck { running trigger total done skipped newEpisodes newChapters cancelled " +
                "found { entry { kind id title } newCount } failures { entry { id } error } } }",
        ).assertNoErrors().dataPath("libraryCheck") as Map<*, *>
    }

    private fun marks(kind: String): Map<Any?, Any?> =
        (graphql("{ updateMarks(kind: $kind) { entryId newCount markedAt } }").assertNoErrors().dataPath("updateMarks") as List<*>)
            .associate { it.path("entryId") to it.path("newCount") }

    // the ids an update checks, through checkOverride (no source calls)
    private fun checkedIds(input: String = "kind: ANIME"): Set<Int> {
        val seen = Collections.synchronizedSet(HashSet<Int>())
        LibraryUpdater.checkOverride = { entry ->
            seen.add(entry.id)
            0
        }
        start(input)
        finished()
        return seen.toSet()
    }

    @Test
    fun `an anime check inserts the new episodes, counts and marks them, and the feed lists them`() {
        val source = FakeAnimeSource(7_301L).also(::register)
        val watching = libraryAnime(source.id, "/watching")
        oldEpisode(watching, "/w/1", 1)
        val fresh = libraryAnime(source.id, "/fresh") // nothing stored: its first fetch isn't news
        source.episodes = { anime ->
            if (anime.url == "/watching") listOf(episode("/w/2", 2f), episode("/w/1", 1f)) else listOf(episode("/f/1", 1f))
        }

        assertEquals(2, start("kind: ANIME").path("total"))
        val check = finished()
        assertEquals(false, check.path("running"))
        assertEquals("MANUAL", check.path("trigger"))
        assertEquals(2, check.path("done"))
        assertEquals(1, check.path("newEpisodes"))
        assertEquals(0, check.path("newChapters"))
        assertEquals(
            listOf(mapOf("entry" to mapOf("kind" to "ANIME", "id" to watching, "title" to "Title /watching"), "newCount" to 1)),
            check.path("found"),
        )
        assertEquals(mapOf<Any?, Any?>(watching to 1), marks("ANIME"))

        val feed =
            graphql("{ animeUpdates { hasMore items { anime { id } episode { url } fetchedAt } } }")
                .assertNoErrors()
                .dataPath("animeUpdates", "items") as List<*>
        assertEquals(listOf("/w/2"), feed.map { it.path("episode", "url") }, "the fresh entry's first fetch is left out")
        assertEquals(watching, feed.single().path("anime", "id"))
        dbTransaction { assertEquals(1L, EpisodeTable.selectAll().where { EpisodeTable.anime eq fresh }.count()) }

        // a second check finding nothing adds nothing (even in the same second); the mark stays until the entry is opened
        start("kind: ANIME")
        assertEquals(0, finished().path("newEpisodes"))
        assertEquals(mapOf<Any?, Any?>(watching to 1), marks("ANIME"))

        // a re-listed episode (a new url, the same number) keeps its fetch date: not new
        dbTransaction { EpisodeTable.update({ EpisodeTable.anime eq watching }) { it[fetchedAt] = now - 7_200 } }
        source.episodes = { anime ->
            if (anime.url == "/watching") listOf(episode("/w/2b", 2f), episode("/w/1", 1f)) else listOf(episode("/f/1", 1f))
        }
        start("kind: ANIME")
        assertEquals(0, finished().path("newEpisodes"))
        dbTransaction {
            val relisted = EpisodeTable.selectAll().where { EpisodeTable.url eq "/w/2b" }.single()
            assertTrue(relisted[EpisodeTable.fetchedAt] < now - 3_600, "the re-listed episode kept the old fetch date")
        }

        assertEquals(
            1,
            graphql("""mutation { clearUpdateMarks(input: {kind: ANIME, entryIds: [$watching]}) { cleared } }""")
                .assertNoErrors()
                .dataPath("clearUpdateMarks", "cleared"),
        )
        assertEquals(emptyMap(), marks("ANIME"))
    }

    @Test
    fun `a Seasons entry checks its season list and the seasons fetched before, and is marked itself`() {
        val source = FakeAnimeSource(7_305L).also(::register)
        val parent = libraryAnime(source.id, "/series")
        dbTransaction { AnimeTable.update({ AnimeTable.id eq parent }) { it[fetchType] = FetchType.Seasons } }
        val opened = animeRow(source.id, "/s1", initialized = true)
        val never = animeRow(source.id, "/s2", initialized = true)
        dbTransaction {
            AnimeTable.update({ AnimeTable.id inList listOf(opened, never) }) { it[parentId] = parent }
        }
        oldEpisode(opened, "/s1/1", 1)
        val fetched = Collections.synchronizedList(mutableListOf<String>())
        source.seasons = { listOf(FakeAnimeSource.anime("/s1"), FakeAnimeSource.anime("/s2")) }
        source.episodes = { anime ->
            fetched.add(anime.url)
            listOf(episode("${anime.url}/2", 2f), episode("${anime.url}/1", 1f))
        }

        start("kind: ANIME")
        assertEquals(1, finished().path("newEpisodes"))
        assertEquals(listOf("/s1"), fetched.toList(), "a season never opened is left for its first visit")
        assertEquals(mapOf<Any?, Any?>(parent to 1), marks("ANIME"), "the library entry is marked, not the season")
        val feed =
            graphql(
                "{ animeUpdates { items { anime { id } episode { url } } } }",
            ).assertNoErrors().dataPath("animeUpdates", "items") as List<*>
        assertEquals(listOf(opened to "/s1/2"), feed.map { it.path("anime", "id") to it.path("episode", "url") })
    }

    @Test
    fun `a manga check inserts the new chapters through upstream's diff, counts, marks and lists them`() {
        val source = FakeMangaSource(7_302L)
        GetSource.registerSource(source.id to source)
        val reading = libraryManga(source.id, "Reading")
        oldChapter(reading, "/r/1", 1)
        source.chapters = listOf(FakeMangaSource.chapter("/r/2", 2f), FakeMangaSource.chapter("/r/1", 1f))

        start("kind: MANGA")
        val check = finished()
        assertEquals(1, check.path("newChapters"))
        assertEquals(emptyList<Any>(), check.path("failures"))
        assertEquals(mapOf<Any?, Any?>(reading to 1), marks("MANGA"))
        val feed =
            graphql("{ mangaUpdates { hasMore items { manga { id } chapter { url isRead } fetchedAt } } }")
                .assertNoErrors()
                .dataPath("mangaUpdates", "items") as List<*>
        assertEquals(listOf("/r/2"), feed.map { it.path("chapter", "url") })
        assertEquals(false, feed.single().path("chapter", "isRead"))

        // a source that fails is reported per entry and the check goes on
        source.chapters = emptyList()
        start("kind: MANGA")
        val failed = finished()
        assertEquals(1, (failed.path("failures") as List<*>).size)
        assertTrue((failed.path("failures", "0", "error") as String).contains("No chapters found"))

        assertEquals(
            1,
            graphql("""mutation { clearUpdateMarks(input: {kind: MANGA}) { cleared } }""")
                .assertNoErrors()
                .dataPath("clearUpdateMarks", "cleared"),
        )
    }

    @Test
    fun `categories decide what is checked, as upstream's rule, and a category check ignores the flags`() {
        val source = 7_303L
        val a = libraryAnime(source, "/a")
        val b = libraryAnime(source, "/b")
        val c = libraryAnime(source, "/c")
        val d = libraryAnime(source, "/d") // in no category: Default

        fun category(name: String): Int =
            graphql("""mutation { createAnimeCategory(input: {name: "$name"}) { category { id } } }""")
                .assertNoErrors()
                .dataPath("createAnimeCategory", "category", "id") as Int
        val watching = category("Watching")
        val dropped = category("Dropped")
        graphql("""mutation { updateAnimesCategories(input: {ids: [$a, $b], patch: {addToCategories: [$watching]}}) { animes { id } } }""")
            .assertNoErrors()
        graphql("""mutation { updateAnimesCategories(input: {ids: [$b, $c], patch: {addToCategories: [$dropped]}}) { animes { id } } }""")
            .assertNoErrors()

        assertEquals(setOf(a, b, c, d), checkedIds(), "every category UNSET: the whole library")

        graphql("""mutation { updateAnimeCategory(input: {id: $dropped, patch: {includeInUpdate: EXCLUDE}}) { category { id } } }""")
            .assertNoErrors()
        assertEquals(setOf(a, d), checkedIds(), "an entry in an excluded category is left out, even if in another")

        graphql("""mutation { updateAnimeCategory(input: {id: $watching, patch: {includeInUpdate: INCLUDE}}) { category { id } } }""")
            .assertNoErrors()
        assertEquals(setOf(a), checkedIds(), "with an INCLUDE category, only the included ones")

        assertEquals(setOf(b, c), checkedIds("kind: ANIME, categoryId: $dropped"), "one category whatever its flag")
        assertEquals(
            "BAD_REQUEST",
            graphql("""mutation { startLibraryUpdate(input: {categoryId: $dropped}) { libraryCheck { running } } }""").errorCode,
        )
        assertEquals(
            "NOT_FOUND",
            graphql("""mutation { startLibraryUpdate(input: {kind: ANIME, categoryId: 99999}) { libraryCheck { running } } }""").errorCode,
        )

        // manga: upstream's categories, the same rule
        val m1 = libraryManga(source, "M1")
        val m2 = libraryManga(source, "M2")
        val later =
            graphql("""mutation { createCategory(input: {name: "Later", includeInUpdate: EXCLUDE}) { category { id } } }""")
                .assertNoErrors()
                .dataPath("createCategory", "category", "id") as Int
        graphql("""mutation { updateMangaCategories(input: {id: $m2, patch: {addToCategories: [$later]}}) { manga { id } } }""")
            .assertNoErrors()
        assertEquals(setOf(m1), checkedIds("kind: MANGA"))
    }

    @Test
    fun `completed, unseen and not started entries are skipped as the settings say`() {
        val source = 7_304L
        val ongoing = libraryAnime(source, "/ongoing")
        oldEpisode(ongoing, "/o/1", 1)
        val done = libraryAnime(source, "/done", SAnime.COMPLETED)
        val mangaDone = libraryManga(source, "Done", status = 2)
        val mangaOngoing = libraryManga(source, "Ongoing")

        assertEquals(setOf(ongoing), checkedIds(), "completed is skipped by default")
        assertEquals(1, finished().path("skipped"))
        assertEquals(setOf(mangaOngoing), checkedIds("kind: MANGA"))

        graphql("mutation { setLibraryUpdateSettings(input: {skipCompleted: false}) { settings { skipCompleted } } }").assertNoErrors()
        assertEquals(setOf(ongoing, done), checkedIds())
        assertEquals(setOf(mangaOngoing, mangaDone), checkedIds("kind: MANGA"))

        graphql("mutation { setLibraryUpdateSettings(input: {skipUnseen: true}) { settings { skipUnseen } } }").assertNoErrors()
        assertEquals(setOf(done), checkedIds(), "the ongoing one has an unwatched episode")

        graphql("mutation { setLibraryUpdateSettings(input: {skipUnseen: false, skipNotStarted: true}) { settings { skipNotStarted } } }")
            .assertNoErrors()
        assertEquals(emptySet(), checkedIds(), "nothing watched in either")
        dbTransaction { EpisodeTable.update({ EpisodeTable.anime eq ongoing }) { it[watched] = true } }
        assertEquals(setOf(ongoing), checkedIds())
    }

    @Test
    fun `one entry at a time per source, staggered, and at most the parallel-source limit at once`() {
        val sources = listOf(7_310L, 7_311L, 7_312L)
        val ids = sources.flatMap { s -> (1..3).map { libraryAnime(s, "/$s/$it") } }
        val sourceOf = dbTransaction { AnimeTable.selectAll().associate { it[AnimeTable.id].value to it[AnimeTable.sourceReference] } }
        val inFlight = ConcurrentHashMap<Long, AtomicInteger>()
        val overall = AtomicInteger()
        val maxPerSource = AtomicInteger()
        val maxOverall = AtomicInteger()
        val spans = Collections.synchronizedList(mutableListOf<Triple<Long, Long, Long>>())
        LibraryUpdater.staggerMs = 120
        LibraryUpdater.parallelSourcesOverride = 2
        LibraryUpdater.checkOverride = { entry ->
            val source = sourceOf.getValue(entry.id)
            val started = System.currentTimeMillis()
            maxPerSource.accumulateAndGet(inFlight.getOrPut(source) { AtomicInteger() }.incrementAndGet(), ::maxOf)
            maxOverall.accumulateAndGet(overall.incrementAndGet(), ::maxOf)
            delay(60)
            inFlight.getValue(source).decrementAndGet()
            overall.decrementAndGet()
            spans.add(Triple(source, started, System.currentTimeMillis()))
            0
        }

        assertEquals(ids.size, start("kind: ANIME").path("total"))
        assertEquals(ids.size, finished().path("done"))
        assertEquals(1, maxPerSource.get(), "one entry of a source at a time")
        assertTrue(maxOverall.get() <= 2, "at most 2 sources at once, was ${maxOverall.get()}")
        assertEquals(2, maxOverall.get(), "two sources do run at once")
        spans.groupBy { it.first }.values.forEach { list ->
            list.sortedBy { it.second }.zipWithNext().forEach { (a, b) ->
                assertTrue(b.second - a.third >= 100, "the next entry of a source waits for the stagger: ${b.second - a.third} ms")
            }
        }
    }

    @Test
    fun `stop ends a check, a check started while one runs adds to it, and the subscription follows it`() {
        val source = 7_320L
        val a = libraryAnime(source, "/a")
        val b = libraryAnime(7_321L, "/b")
        val m = libraryManga(7_322L, "M")
        LibraryUpdater.parallelSourcesOverride = 3
        LibraryUpdater.checkOverride = { entry ->
            // anime and manga ids are separate sequences: a manga can have a's id
            if (entry.kind == ExtensionKind.ANIME && entry.id == a) delay(30_000) else delay(200)
            0
        }

        val seen = Collections.synchronizedList(mutableListOf<Any?>())
        runBlocking {
            withTimeout(20_000) {
                val collector =
                    launch(Dispatchers.Default) {
                        subscribe("subscription { libraryUpdates { running total done cancelled } }").collect {
                            seen.add(it.data.path("libraryUpdates"))
                        }
                    }
                while (seen.isEmpty()) delay(10)
                assertEquals(false, seen.first().path("running"), "the status at once on subscribing")
                start("kind: ANIME")
                assertEquals(3, start("kind: MANGA").path("total"), "added to the running check")
                while (LibraryUpdater.status.value.done < 2) delay(20)
                graphql("mutation { stopLibraryUpdate(input: {}) { libraryCheck { running cancelled } } }").assertNoErrors()
                // a synchronized list is iterated under its lock: the collector adds to it meanwhile
                while (synchronized(seen) { seen.none { it.path("cancelled") == true } }) delay(20)
                collector.cancel()
            }
        }
        assertTrue(seen.any { it.path("running") == true && it.path("total") == 3 }, "followed the running check: $seen")
        val check = finished()
        assertEquals(false, check.path("running"))
        assertEquals(true, check.path("cancelled"))
        assertEquals(2, check.path("done"), "$a was stopped; $b and $m were checked")
    }

    @Test
    fun `the settings are kept in the data dir, checked, and a schedule runs the check`() {
        val defaults =
            graphql("{ libraryUpdateSettings { intervalHours checkOnOpen skipCompleted skipUnseen skipNotStarted notify } }")
                .assertNoErrors()
                .dataPath("libraryUpdateSettings")
        assertEquals(
            mapOf(
                "intervalHours" to 0,
                "checkOnOpen" to false,
                "skipCompleted" to true,
                "skipUnseen" to false,
                "skipNotStarted" to false,
                "notify" to false,
            ),
            defaults,
            "the schedule, the check when the app opens and the toast are off by default (the user's decisions)",
        )
        assertEquals(
            "BAD_REQUEST",
            graphql("mutation { setLibraryUpdateSettings(input: {intervalHours: 5}) { settings { intervalHours } } }").errorCode,
        )
        assertEquals(null, graphql("{ libraryCheck { nextScheduledAt } }").assertNoErrors().dataPath("libraryCheck", "nextScheduledAt"))

        val a = libraryAnime(7_330L, "/scheduled")
        val checked = AtomicInteger()
        LibraryUpdater.checkOverride = { entry ->
            if (entry.id == a) checked.incrementAndGet()
            0
        }
        LibraryUpdateScheduler.intervalOverrideMs = 400
        LibraryUpdateScheduler.startupDelayMs = 0
        LibraryUpdateScheduler.start()
        val before = System.currentTimeMillis()
        val set =
            graphql("mutation { setLibraryUpdateSettings(input: {intervalHours: 6, notify: true}) { settings { intervalHours notify } } }")
                .assertNoErrors()
                .dataPath("setLibraryUpdateSettings", "settings")
        assertEquals(mapOf("intervalHours" to 6, "notify" to true), set)
        val next = graphql("{ libraryCheck { nextScheduledAt } }").assertNoErrors().dataPath("libraryCheck", "nextScheduledAt")
        assertTrue((next as String).toLong() in before..before + 2_000, "the first check at the next time after turning it on")
        assertTrue(LibraryUpdateSettingsStore.current().scheduleAnchorAt >= before)

        runBlocking { withTimeout(10_000) { while (checked.get() < 2) delay(20) } }
        assertEquals("SCHEDULED", finished().path("trigger"))
        val file = LibraryUpdateSettingsStore.file().readText()
        assertTrue(file.contains("\"intervalHours\": 6") && file.contains("\"notify\": true"), file)

        graphql("mutation { setLibraryUpdateSettings(input: {intervalHours: 0}) { settings { intervalHours } } }").assertNoErrors()
        assertEquals(null, LibraryUpdateScheduler.nextAt)
        LibraryUpdateSettingsStore.reload()
        assertEquals(0, LibraryUpdateSettingsStore.current().intervalHours)
        assertTrue(LibraryUpdateSettingsStore.current().notify)
    }

    // --- the check when the app opens ---

    /** Opens the app at [at] and says which check is due once its first minute is over, and that none is before. */
    private fun dueAfterOpening(
        at: Long,
        appOpened: Boolean = true,
    ): LibraryUpdater.Trigger? {
        LibraryUpdateScheduler.begin(appOpened, at)
        assertEquals(null, LibraryUpdateScheduler.due(at + 59_000), "nothing in the first minute")
        val due = LibraryUpdateScheduler.due(at + 60_000)
        assertEquals(null, LibraryUpdateScheduler.due(at + 61_000), "never two checks for one start")
        return due
    }

    private fun saved(settings: LibraryUpdateSettings) {
        LibraryUpdateSettingsStore.file().writeText(Json.encodeToString(LibraryUpdateSettings.serializer(), settings))
        LibraryUpdateSettingsStore.reload()
    }

    // noon on a day without a clock change, so no scheduled time is near
    private val noon =
        LocalDate
            .of(2026, 1, 15)
            .atTime(12, 0)
            .atZone(ZoneId.systemDefault())
            .toInstant()
            .toEpochMilli()
    private val minute = 60_000L
    private val hour = 60 * minute

    @Test
    fun `opening the app checks once when the setting is on, with the schedule off or on`() {
        val at = noon + hour
        assertEquals(null, dueAfterOpening(at), "off by default")

        for (interval in listOf(0, 6)) {
            saved(LibraryUpdateSettings(intervalHours = interval, checkOnOpen = true, scheduleAnchorAt = noon))
            assertEquals(LibraryUpdater.Trigger.APP_OPENED, dueAfterOpening(at), "every $interval h")
            assertEquals(null, dueAfterOpening(at, appOpened = false), "the shell restarted a crashed backend")
            assertEquals(noon, LibraryUpdateSettingsStore.current().scheduleAnchorAt, "the schedule keeps its times")
            assertEquals(if (interval == 0) null else noon + 6 * hour, LibraryUpdateScheduler.nextAt)
        }
    }

    @Test
    fun `a scheduled time that passed while the app was closed is the check for that start too`() {
        for (onOpen in listOf(true, false)) {
            saved(LibraryUpdateSettings(intervalHours = 6, checkOnOpen = onOpen, scheduleAnchorAt = noon - 24 * hour))
            assertEquals(LibraryUpdater.Trigger.SCHEDULED, dueAfterOpening(noon + hour), "once for the four times missed")
            assertEquals(noon + 6 * hour, LibraryUpdateScheduler.nextAt)
        }
        // also after a crash
        saved(LibraryUpdateSettings(intervalHours = 6, scheduleAnchorAt = noon - hour))
        assertEquals(LibraryUpdater.Trigger.SCHEDULED, dueAfterOpening(noon + hour, appOpened = false))

        // opened just before a scheduled time: that check waits for the first minute, and is the only one
        saved(LibraryUpdateSettings(intervalHours = 6, checkOnOpen = true, scheduleAnchorAt = noon - hour))
        LibraryUpdateScheduler.begin(true, noon - 30_000)
        assertEquals(noon + 30_000, LibraryUpdateScheduler.nextAt)
        assertEquals(null, LibraryUpdateScheduler.due(noon))
        assertEquals(LibraryUpdater.Trigger.SCHEDULED, LibraryUpdateScheduler.due(noon + 30_000))
        assertEquals(null, LibraryUpdateScheduler.due(noon + 31_000))
    }

    @Test
    fun `opening the app within an hour of the last finished check doesn't check again`() {
        val a = libraryAnime(7_331L, "/recent")
        LibraryUpdater.checkOverride = { 0 }
        LibraryUpdateSettingsStore.update(LibraryUpdateSettings.Patch(checkOnOpen = true))
        assertEquals(setOf(a), checkedIds(), "a manual check of one kind counts too")
        val last = LibraryUpdateSettingsStore.current().lastCheckAt
        assertTrue(System.currentTimeMillis() - last in 0..60_000)
        LibraryUpdateSettingsStore.reload()

        assertEquals(null, dueAfterOpening(last + 58 * minute))
        assertEquals(LibraryUpdater.Trigger.APP_OPENED, dueAfterOpening(last + 59 * minute), "an hour when it would run")
        assertEquals(LibraryUpdater.Trigger.APP_OPENED, dueAfterOpening(last - 24 * hour), "the clock was ahead then")

        // a stopped check didn't finish
        LibraryUpdater.checkOverride = { _ -> 0.also { delay(30_000) } }
        start("kind: ANIME")
        LibraryUpdater.stop()
        assertEquals(last, LibraryUpdateSettingsStore.current().lastCheckAt)
    }

    @Test
    fun `turning the check on starts nothing, turning it off before its minute is over stops it`() {
        LibraryUpdateScheduler.begin(true, noon)
        LibraryUpdateSettingsStore.update(LibraryUpdateSettings.Patch(checkOnOpen = true))
        assertEquals(null, LibraryUpdateScheduler.due(noon + minute))
        assertEquals(null, LibraryUpdateScheduler.due(noon + 5 * hour))

        LibraryUpdateScheduler.begin(true, noon)
        LibraryUpdateSettingsStore.update(LibraryUpdateSettings.Patch(checkOnOpen = false))
        assertEquals(null, LibraryUpdateScheduler.due(noon + minute))
    }

    @Test
    fun `the check at opening runs as any other, and is skipped while one runs`() {
        val a = libraryAnime(7_332L, "/opened")
        val checked = Collections.synchronizedList(mutableListOf<Int>())
        LibraryUpdater.checkOverride = { entry -> 0.also { checked += entry.id } }
        LibraryUpdateSettingsStore.update(LibraryUpdateSettings.Patch(checkOnOpen = true))
        LibraryUpdateScheduler.startupDelayMs = 50
        LibraryUpdateScheduler.start(appOpened = true)
        runBlocking { withTimeout(10_000) { while (LibraryUpdateSettingsStore.current().lastCheckAt == 0L) delay(20) } }
        assertEquals("APP_OPENED", finished().path("trigger"))
        assertTrue(a in checked)

        LibraryUpdateScheduler.stop()
        saved(LibraryUpdateSettings(checkOnOpen = true))
        LibraryUpdater.checkOverride = { _ -> 0.also { delay(1_000) } }
        start("kind: ANIME")
        LibraryUpdateScheduler.start(appOpened = true)
        assertEquals("MANUAL", finished().path("trigger"))
        runBlocking { delay(300) }
        assertEquals(
            "MANUAL",
            LibraryUpdater.status.value.trigger
                ?.name,
            "skipped, not put off",
        )
    }

    // --- the schedule's clock times ---

    @Test
    fun `the schedule runs at fixed clock times from midnight, whatever other checks ran`() {
        val zone = ZoneId.of("Europe/Berlin")

        fun at(text: String) =
            LocalDateTime
                .parse(text)
                .atZone(zone)
                .toInstant()
                .toEpochMilli()
        val now = at("2026-01-15T13:20")
        val expected = mapOf(6 to ("12:00" to "15T18:00"), 12 to ("12:00" to "16T00:00"), 24 to ("00:00" to "16T00:00"))
        for ((hours, times) in expected) {
            val clock = LibraryUpdateScheduler.ClockTimes(hours, zone)
            assertEquals(at("2026-01-15T${times.first}"), clock.last(now), "every $hours h")
            assertEquals(at("2026-01-${times.second}"), clock.next(now), "every $hours h")
        }
        val clock = LibraryUpdateScheduler.ClockTimes(6, zone)
        val noonThere = at("2026-01-15T12:00")
        assertEquals(noonThere, clock.last(noonThere), "the time itself is due")
        assertEquals(at("2026-01-15T18:00"), clock.next(noonThere))

        // daylight saving time: 5 hours from midnight to 6:00 on Mar 29, 7 on Oct 25
        for ((day, gap) in listOf("2026-03-29" to 5, "2026-10-25" to 7)) {
            val midnight = at("${day}T00:00")
            assertEquals(at("${day}T06:00"), clock.next(midnight))
            assertEquals(gap * hour, clock.next(midnight) - midnight)
            assertEquals(midnight, clock.last(at("${day}T05:59")))
        }
        // where the clock change skips midnight, that day's first time is 1:00
        val cairo = ZoneId.of("Africa/Cairo")
        val first = LocalDateTime.parse("2026-04-24T01:00").atZone(cairo).toInstant()
        assertEquals(first.toEpochMilli(), LibraryUpdateScheduler.ClockTimes(24, cairo).next(first.toEpochMilli() - minute))
    }

    @Test
    fun `a time that passes while the PC sleeps is caught up once, a minute after it wakes`() {
        saved(LibraryUpdateSettings(intervalHours = 6, scheduleAnchorAt = noon))
        LibraryUpdateScheduler.begin(true, noon + hour)
        assertEquals(null, LibraryUpdateScheduler.due(noon + hour + minute))
        val awake = noon + 13 * hour
        assertEquals(null, LibraryUpdateScheduler.due(awake), "the network needs a moment")
        assertEquals(awake + minute, LibraryUpdateScheduler.nextAt)
        assertEquals(null, LibraryUpdateScheduler.due(awake + 30_000))
        assertEquals(LibraryUpdater.Trigger.SCHEDULED, LibraryUpdateScheduler.due(awake + minute))
        assertEquals(null, LibraryUpdateScheduler.due(awake + 2 * minute))
        assertEquals(noon + 18 * hour, LibraryUpdateScheduler.nextAt)
    }

    @Test
    fun `a new interval, a restored file and a clock set back don't start a check or stop the schedule`() {
        // midnight dealt with; noon isn't a time of every 24 hours, but is one of every 6
        saved(LibraryUpdateSettings(intervalHours = 24, scheduleAnchorAt = noon - 12 * hour))
        LibraryUpdateScheduler.begin(true, noon + hour)
        LibraryUpdateSettingsStore.update(LibraryUpdateSettings.Patch(intervalHours = 6))
        LibraryUpdateScheduler.reschedule(noon + 2 * hour)
        assertEquals(null, LibraryUpdateScheduler.due(noon + 2 * hour + 30_000))
        assertEquals(noon + 6 * hour, LibraryUpdateScheduler.nextAt)

        saved(LibraryUpdateSettings(intervalHours = 6, scheduleAnchorAt = noon + 1_000 * hour))
        LibraryUpdateScheduler.begin(false, noon + hour)
        assertEquals(null, LibraryUpdateScheduler.due(noon + hour + minute))
        assertEquals(noon + 6 * hour, LibraryUpdateScheduler.nextAt)
        assertTrue(LibraryUpdateSettingsStore.current().scheduleAnchorAt <= noon + hour + minute, "not held until the old date")
    }

    @Test
    fun `a settings file from before the check at opening reads with it off`() {
        LibraryUpdateSettingsStore.file().writeText("{\"intervalHours\": 12, \"notify\": true, \"scheduleAnchorAt\": 5}")
        LibraryUpdateSettingsStore.reload()
        assertEquals(LibraryUpdateSettings(intervalHours = 12, notify = true, scheduleAnchorAt = 5), LibraryUpdateSettingsStore.current())
        assertEquals(false, LibraryUpdateSettingsStore.current().checkOnOpen)
        assertEquals(
            mapOf("checkOnOpen" to true, "intervalHours" to 12),
            graphql("mutation { setLibraryUpdateSettings(input: {checkOnOpen: true}) { settings { checkOnOpen intervalHours } } }")
                .assertNoErrors()
                .dataPath("setLibraryUpdateSettings", "settings"),
        )
        LibraryUpdateSettingsStore.reload()
        assertEquals(true, LibraryUpdateSettingsStore.current().checkOnOpen)
    }
}
