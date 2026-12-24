package madoyomi.core.extension

/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import eu.kanade.tachiyomi.source.model.Page
import eu.kanade.tachiyomi.source.model.SChapter
import eu.kanade.tachiyomi.source.model.SManga
import eu.kanade.tachiyomi.source.model.SMangaUpdate
import eu.kanade.tachiyomi.source.model.UpdateStrategy
import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.JsonObject
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNull
import kotlin.test.assertSame
import kotlin.test.assertTrue
import kotlin.time.Instant

/**
 * The tachiyomix 1.7 members of the manga source API that extensions rebuilt against it use: what they keep in the
 * 1.6 fields Madoyomi stores, the members it only holds, and SMangaUpdate's suspend shape next to its 1.6 one.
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
    fun `number is kept in chapter_number, both ways`() {
        val chapter = SChapter.create()
        assertEquals("nan", chapter.number)

        val numbers = mapOf("12" to 12f, "1.5" to 1.5f, "1a" to 1.1f, "10.5b" to 10.5f, "0" to 0f, "-2" to -2f)
        numbers.forEach { (text, value) ->
            chapter.number = text
            assertEquals(value, chapter.chapter_number, text)
        }
        // no number: -1, so it is read from the chapter's name
        listOf(null, "", "nan", "one").forEach { text ->
            chapter.chapter_number = 3f
            chapter.number = text
            assertEquals(-1f, chapter.chapter_number, "$text")
        }

        chapter.chapter_number = 7f
        assertEquals("7", chapter.number)
        chapter.chapter_number = 100.25f
        assertEquals("100.25", chapter.number)
        chapter.chapter_number = Float.NaN
        assertEquals("nan", chapter.number)
    }

    @Test
    fun `a chapter keeps its volume, language, access, note and counts`() {
        val chapter = SChapter.create()
        assertEquals("nan", chapter.volume)
        assertNull(chapter.language)
        assertEquals(SChapter.ContentAccess.Open, chapter.contentAccess)
        assertNull(chapter.note)
        assertEquals(SChapter.Stats(), chapter.stats)

        val unlockAt = Instant.fromEpochSeconds(1_800_000_000)
        chapter.volume = "2"
        chapter.language = "en"
        chapter.contentAccess = SChapter.ContentAccess.Scheduled(unlockAt)
        chapter.note = "Free soon"
        chapter.stats = SChapter.Stats(views = 10, likes = 2)
        assertEquals("2", chapter.volume)
        assertEquals("en", chapter.language)
        assertEquals(SChapter.ContentAccess.Scheduled(unlockAt), chapter.contentAccess)
        assertEquals("Free soon", chapter.note)
        assertEquals(SChapter.Stats(10, 2), chapter.stats)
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
    fun `a manga keeps its banner, content rating, trackers and reading mode, and copy keeps them`() {
        val manga =
            SManga.create().apply {
                url = "/m/1"
                title = "A"
            }
        assertNull(manga.banner)
        assertNull(manga.contentRating)
        assertEquals(emptyMap(), manga.trackers)
        assertNull(manga.readingMode)

        manga.banner = "https://example.com/b.jpg"
        manga.contentRating = SManga.ContentRating.Teen
        manga.trackers = mapOf(SManga.Tracker.AniList to "42")
        manga.readingMode = SManga.ReadingMode.LongStrip

        val copy = manga.copy()
        assertEquals("https://example.com/b.jpg", copy.banner)
        assertEquals(SManga.ContentRating.Teen, copy.contentRating)
        assertEquals(mapOf(SManga.Tracker.AniList to "42"), copy.trackers)
        assertEquals(SManga.ReadingMode.LongStrip, copy.readingMode)
    }

    @Test
    fun `a manga keeps its other titles, languages, rating, links, information and counts, and copy keeps them`() {
        val manga =
            SManga.create().apply {
                url = "/m/3"
                title = "C"
            }
        assertEquals(emptyList(), manga.altTitles)
        assertNull(manga.language)
        assertNull(manga.originalLanguage)
        assertNull(manga.rating)
        assertEquals(emptyList(), manga.externalLinks)
        assertEquals(emptyList(), manga.extraInfo)
        assertEquals(SManga.Stats(), manga.stats)

        manga.altTitles = listOf("C2")
        manga.language = "en"
        manga.originalLanguage = "ja"
        manga.rating = SManga.Rating(87, 120)
        manga.externalLinks = listOf(SManga.ExternalLink("Official site", "https://example.com/c"))
        manga.extraInfo = listOf(SManga.ExtraInfo("Format", "One-shot"))
        manga.stats = SManga.Stats(views = 5, followers = 1)

        val copy = manga.copy()
        assertEquals(listOf("C2"), copy.altTitles)
        assertEquals("en", copy.language)
        assertEquals("ja", copy.originalLanguage)
        assertEquals(87, copy.rating?.score)
        assertEquals(120, copy.rating?.votes)
        assertEquals("https://example.com/c", copy.externalLinks.single().url)
        assertNull(copy.externalLinks.single().language)
        assertEquals("One-shot", copy.extraInfo.single().value)
        assertEquals(SManga.Stats(5, null, 1), copy.stats)
    }

    @Suppress("ktlint:standard:property-naming") // SManga's own snake_case names
    @Test
    fun `an extension's own 1_6 SManga class gets the defaults`() {
        val own =
            object : SManga {
                override var url = "/m/2"
                override var title = "B"
                override var thumbnail_url: String? = null
                override var artist: String? = null
                override var author: String? = null
                override var status = SManga.UNKNOWN
                override var description: String? = null
                override var genre: String? = null
                override var update_strategy = UpdateStrategy.ALWAYS_UPDATE
                override var initialized = false
                override var memo = JsonObject(emptyMap())
            }
        own.banner = "ignored"
        own.contentRating = SManga.ContentRating.Mature
        assertNull(own.banner)
        assertNull(own.contentRating)
        assertEquals(emptyMap(), own.trackers)
        assertNull(own.readingMode)
        own.rating = SManga.Rating(50)
        assertNull(own.rating)
        assertEquals(emptyList(), own.altTitles)
        assertEquals(SManga.Stats(), own.stats)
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
