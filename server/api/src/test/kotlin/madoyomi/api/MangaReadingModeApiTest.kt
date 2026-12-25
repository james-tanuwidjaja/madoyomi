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
import madoyomi.core.reader.MangaReadingModeTable
import org.jetbrains.exposed.v1.core.eq
import org.jetbrains.exposed.v1.jdbc.deleteWhere
import org.jetbrains.exposed.v1.jdbc.insertAndGetId
import org.jetbrains.exposed.v1.jdbc.selectAll
import suwayomi.tachidesk.manga.impl.util.source.GetSource
import suwayomi.tachidesk.manga.model.table.MangaTable
import suwayomi.tachidesk.server.database.dbTransaction
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull

/** The reading mode a manga's source states: kept with each fetch of its details, and given by `mangaReadingMode`. */
class MangaReadingModeApiTest : ApiGraphQLTest() {
    private companion object {
        const val SOURCE_ID = 7_501L
    }

    private class StatingSource : Source {
        override val id = SOURCE_ID
        override val name = "Stating manga"
        override val lang = "en"
        override val supportsLatest = false

        @Volatile
        var states: SManga.ReadingMode? = null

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
            return SMangaUpdate(manga.copy().apply { readingMode = states }, chapters)
        }

        override suspend fun getPageList(chapter: SChapter) = emptyList<Page>()
    }

    private val source = StatingSource()

    private fun mangaRow(): Int =
        dbTransaction {
            MangaTable
                .insertAndGetId {
                    it[url] = "/stated"
                    it[title] = "Stated"
                    it[sourceReference] = SOURCE_ID
                    it[memo] = JsonObject(emptyMap())
                }.value
        }

    private fun refresh(id: Int) = graphql("""mutation { fetchManga(input: {id: $id}) { manga { id } } }""")

    private fun stated(id: Int) = graphql("""{ mangaReadingMode(mangaId: $id) }""").assertNoErrors().dataPath("mangaReadingMode")

    @Test
    fun `the mode the source states follows each fetch of the details`() {
        GetSource.registerSource(source.id to source)
        val id = mangaRow()
        assertNull(stated(id), "never fetched")

        mapOf(
            SManga.ReadingMode.LongStrip to "LONG_STRIP",
            SManga.ReadingMode.RightToLeft to "RIGHT_TO_LEFT",
            SManga.ReadingMode.LeftToRight to "LEFT_TO_RIGHT",
        ).forEach { (mode, name) ->
            source.states = mode
            refresh(id).assertNoErrors()
            assertEquals(name, stated(id).toString())
        }

        // a failed fetch keeps it
        source.fail = true
        refresh(id)
        assertEquals("LEFT_TO_RIGHT", stated(id).toString())

        source.fail = false
        source.states = null
        refresh(id).assertNoErrors()
        assertNull(stated(id), "the source states none any more")
    }

    @Test
    fun `it goes with its manga, and an unknown manga has none`() {
        source.states = SManga.ReadingMode.LongStrip
        GetSource.registerSource(source.id to source)
        val id = mangaRow()
        refresh(id).assertNoErrors()
        dbTransaction { MangaTable.deleteWhere { MangaTable.id eq id } }
        assertEquals(0L, dbTransaction { MangaReadingModeTable.selectAll().count() })
        assertNull(stated(id))
    }
}
