package madoyomi.api

/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import eu.kanade.tachiyomi.animesource.model.AnimesPage
import madoyomi.core.anime.FakeAnimeSource
import madoyomi.core.anime.FakeAnimeSource.Companion.anime
import madoyomi.core.anime.model.table.AnimeTable
import madoyomi.core.anime.model.table.EpisodeTable
import org.jetbrains.exposed.v1.core.eq
import org.jetbrains.exposed.v1.jdbc.update
import suwayomi.tachidesk.server.database.dbTransaction
import java.time.Instant
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertTrue

/**
 * `updateAnime` and `updateAnimes`: the library flag, in upstream's `updateManga` shape; and the library's
 * `latestUploadAt`/`latestFetchedAt` (the "Date fetched" sort).
 */
class AnimeLibraryApiTest : AnimeApiTest() {
    private val source = FakeAnimeSource(id = 6_161L)

    private fun update(
        id: Int,
        inLibrary: Boolean,
    ) = graphql(
        """mutation { updateAnime(input: {id: $id, patch: {inLibrary: $inLibrary}}) {
            anime { id inLibrary inLibraryAt } } }""",
    )

    private fun library(): List<Any?> =
        graphql("""{ animes(condition: {inLibrary: true}, order: [{by: TITLE}]) { totalCount nodes { id title } } }""")
            .assertNoErrors()
            .dataPath("animes", "nodes")
            .asList
            .map { it.path("id") }

    private fun inLibraryAt(response: Any?) = (response.path("anime", "inLibraryAt") as String).toLong()

    @Test
    fun `adding sets inLibrary and inLibraryAt, and the library lists the entry`() {
        register(source)
        val id = animeRow(source.id, "/show")
        val other = animeRow(source.id, "/other")
        assertTrue(library().isEmpty())

        val before = Instant.now().epochSecond
        val payload = update(id, true).assertNoErrors().dataPath("updateAnime")
        assertEquals(id, payload.path("anime", "id"))
        assertEquals(true, payload.path("anime", "inLibrary"))
        val addedAt = inLibraryAt(payload)
        assertTrue(addedAt in before..Instant.now().epochSecond, "inLibraryAt $addedAt is not now")

        assertEquals(listOf(id), library())
        val stored = graphql("{ anime(id: $other) { inLibrary inLibraryAt } }").assertNoErrors().dataPath("anime")
        assertEquals(false, stored.path("inLibrary"))
    }

    @Test
    fun `removing clears inLibrary and keeps inLibraryAt, as upstream does`() {
        register(source)
        val id = animeRow(source.id, "/show")
        val addedAt = inLibraryAt(update(id, true).assertNoErrors().dataPath("updateAnime"))

        val removed = update(id, false).assertNoErrors().dataPath("updateAnime")
        assertEquals(false, removed.path("anime", "inLibrary"))
        assertEquals(addedAt, inLibraryAt(removed))
        assertTrue(library().isEmpty())
    }

    @Test
    fun `updateAnimes changes every id and returns them in the given order`() {
        register(source)
        val a = animeRow(source.id, "/a", title = "A")
        val b = animeRow(source.id, "/b", title = "B")
        val c = animeRow(source.id, "/c", title = "C")

        val payload =
            graphql(
                """mutation { updateAnimes(input: {ids: [$c, $a], patch: {inLibrary: true}}) { animes { id inLibrary } } }""",
            ).assertNoErrors().dataPath("updateAnimes", "animes").asList
        assertEquals(listOf(c, a), payload.map { it.path("id") })
        assertTrue(payload.all { it.path("inLibrary") == true })
        assertEquals(listOf(a, c), library())

        graphql("""mutation { updateAnimes(input: {ids: [$a, $b], patch: {inLibrary: false}}) { animes { id } } }""")
            .assertNoErrors()
        assertEquals(listOf(c), library())
    }

    @Test
    fun `an unknown id is NOT_FOUND and changes nothing`() {
        register(source)
        val id = animeRow(source.id, "/show")

        assertEquals("NOT_FOUND", update(id + 1000, true).errorCode)
        val batch =
            graphql("""mutation { updateAnimes(input: {ids: [$id, ${id + 1000}], patch: {inLibrary: true}}) { animes { id } } }""")
        assertEquals("NOT_FOUND", batch.errorCode)
        assertTrue(library().isEmpty())
    }

    @Test
    fun `a browse keeps an entry in the library as it is`() {
        register(source)
        source.popular = { AnimesPage(listOf(anime("/show") { title = "Browse title" }), false) }
        val browse =
            """mutation { fetchSourceAnime(input: {source: "${source.id}", type: POPULAR, page: 1}) {
                animes { id title inLibrary } } }"""
        val id = graphql(browse).assertNoErrors().dataPath("fetchSourceAnime", "animes", "0", "id") as Int
        update(id, true).assertNoErrors()

        source.popular = { AnimesPage(listOf(anime("/show") { title = "Renamed by the site" }), false) }
        val again = graphql(browse).assertNoErrors().dataPath("fetchSourceAnime", "animes", "0")
        assertEquals(id, again.path("id"))
        assertEquals(true, again.path("inLibrary"))
        assertEquals("Browse title", again.path("title"))
    }

    private fun dated(
        animeId: Int,
        url: String,
        order: Int,
        uploadMs: Long,
        fetchedS: Long,
    ): Int {
        val id = episodeRow(animeId, url, order)
        dbTransaction {
            EpisodeTable.update({ EpisodeTable.id eq id }) {
                it[dateUpload] = uploadMs
                it[fetchedAt] = fetchedS
            }
        }
        return id
    }

    @Test
    fun `latestUploadAt and latestFetchedAt are the newest episode's, a Seasons entry's from its seasons`() {
        register(source)
        // dates the source gave: the newest one wins, whatever the episode order
        val datedId = animeRow(source.id, "/dated")
        dated(datedId, "/dated/1", 1, uploadMs = 1_765_324_800_000, fetchedS = 1_765_400_000)
        dated(datedId, "/dated/2", 2, uploadMs = 1_765_670_400_000, fetchedS = 1_765_300_000)
        dated(datedId, "/dated/3", 3, uploadMs = 0, fetchedS = 1_765_200_000)
        // no date from the source: only when they were fetched
        val undated = animeRow(source.id, "/undated")
        dated(undated, "/undated/1", 1, uploadMs = 0, fetchedS = 1_765_000_000)
        dated(undated, "/undated/2", 2, uploadMs = 0, fetchedS = 1_765_100_000)
        // never opened: no episodes
        val empty = animeRow(source.id, "/empty")
        // a Seasons entry: its own row has no episodes, its seasons do
        val parent = animeRow(source.id, "/series")
        val s1 = animeRow(source.id, "/series/s1")
        val s2 = animeRow(source.id, "/series/s2")
        dbTransaction {
            listOf(s1, s2).forEach { s -> AnimeTable.update({ AnimeTable.id eq s }) { it[parentId] = parent } }
        }
        dated(s1, "/series/s1/1", 1, uploadMs = 1_700_000_000_000, fetchedS = 1_765_500_000)
        dated(s2, "/series/s2/1", 1, uploadMs = 1_765_756_800_000, fetchedS = 1_765_450_000)

        val rows =
            graphql("{ animes(condition: {}) { nodes { id latestUploadAt latestFetchedAt } } }")
                .assertNoErrors()
                .dataPath("animes", "nodes")
                .asList
                .associate { it.path("id") to (it.path("latestUploadAt").toString() to it.path("latestFetchedAt").toString()) }
        assertEquals("1765670400000" to "1765400000", rows[datedId])
        assertEquals("0" to "1765100000", rows[undated])
        assertEquals("0" to "0", rows[empty])
        assertEquals("1765756800000" to "1765500000", rows[parent])
        assertEquals("1700000000000" to "1765500000", rows[s1])
    }
}
