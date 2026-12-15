package madoyomi.core.extension

/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import eu.kanade.tachiyomi.source.model.Page
import eu.kanade.tachiyomi.source.model.SChapter
import eu.kanade.tachiyomi.source.model.SManga
import eu.kanade.tachiyomi.source.model.SMangaUpdate
import kotlinx.coroutines.runBlocking
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNull
import kotlin.test.assertSame
import kotlin.test.assertTrue

/**
 * The tachiyomix 1.7 members of the manga source API that extensions rebuilt against it use: what they keep in the
 * 1.6 fields Madoyomi stores, and SMangaUpdate's suspend shape next to its 1.6 one.
 */
class MangaApi17Test {
    @Test
    fun `scanlators are kept in scanlator, both ways`() {
        val chapter = SChapter.create()
        assertEquals(emptyList(), chapter.scanlators)

        chapter.scanlators = listOf("Group A", " ", "Group B ")
        assertEquals("Group A, Group B", chapter.scanlator)
        assertEquals(listOf("Group A", "Group B"), chapter.scanlators)

        chapter.scanlator = "Solo"
        assertEquals(listOf("Solo"), chapter.scanlators)
        chapter.scanlators = emptyList()
        assertNull(chapter.scanlator)
    }

    @Test
    fun `a chapter keeps its thumbnail and music flag, a page its music key`() {
        val chapter = SChapter.create()
        assertNull(chapter.thumbnail)
        assertFalse(chapter.hasMusic)
        chapter.thumbnail = SChapter.Thumbnail("https://example.com/t.jpg", 0.75)
        chapter.hasMusic = true
        assertEquals("https://example.com/t.jpg", chapter.thumbnail?.url)
        assertEquals(0.75, chapter.thumbnail?.aspectRatio)
        assertTrue(chapter.hasMusic)

        val page = Page(0, "https://example.com/p/1")
        assertNull(page.musicKey)
        page.musicKey = "track-1"
        assertEquals("track-1", page.musicKey)
    }

    @Test
    fun `genres are kept in genre, both ways`() {
        val manga = SManga.create()
        assertEquals(emptyList(), manga.genres)

        manga.genres = listOf("Action", "Comedy", "Action", "")
        assertEquals("Action, Comedy", manga.genre)
        manga.genre = "Drama, Romance"
        assertEquals(listOf("Drama", "Romance"), manga.genres)
        manga.genres = emptyList()
        assertNull(manga.genre)
    }

    @Test
    fun `SMangaUpdate gives the manga and chapters of both shapes`() {
        val manga = SManga.create().apply { title = "A" }
        val chapters = listOf(SChapter.create().apply { name = "1" })

        // 1.6: values
        val values = SMangaUpdate(manga, chapters)
        // 1.7: suspend functions
        val lazy = SMangaUpdate({ manga }, { chapters }, null)
        runBlocking {
            assertSame(manga, values.manga())
            assertSame(chapters, values.chapters())
            assertSame(manga, lazy.manga())
            assertSame(chapters, lazy.chapters())
        }
        assertNull(lazy.related)
    }
}
