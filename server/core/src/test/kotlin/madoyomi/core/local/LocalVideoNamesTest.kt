package madoyomi.core.local

/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertTrue

class LocalVideoNamesTest {
    @Test
    fun `videos are known by their extension, in any case`() {
        listOf("A.mkv", "A.MP4", "A.b.avi", "A.webm", "A.mov", "A.m4v", "A.ts").forEach { assertTrue(LocalVideoNames.isVideo(it), it) }
        listOf("desktop.ini", "Thumbs.db", "A.zip", "A.srt", "A", ".mkv", "mkv", "A.mkv.part").forEach {
            assertFalse(LocalVideoNames.isVideo(it), it)
        }
    }

    @Test
    fun `numbers in names count as numbers, and the case doesn't matter`() {
        val sorted = listOf("10. Tenth", "2 Second", "a", "B", "02. Also second", "1408", "Film 9", "film 10")
        assertEquals(
            listOf("2 Second", "02. Also second", "10. Tenth", "1408", "a", "B", "Film 9", "film 10"),
            sorted.shuffled().sortedWith(LocalVideoNames.NATURAL),
        )
        val paths = listOf(listOf("A", "10"), listOf("A", "9", "z"), listOf("A"), listOf("A 2"))
        assertEquals(
            listOf(listOf("A"), listOf("A", "9", "z"), listOf("A", "10"), listOf("A 2")),
            paths.sortedWith(LocalVideoNames.NATURAL_PATH),
            "folder by folder",
        )
        // past what a number type holds
        assertTrue(LocalVideoNames.NATURAL.compare("99999999999999999999998", "99999999999999999999999") < 0)
    }

    @Test
    fun `episode numbers are read from the names, all of them or none`() {
        fun numbers(vararg names: String) = LocalVideoNames.episodeNumbers(names.toList())
        assertEquals(listOf(1f, 2f), numbers("Some Show S01E01 - Pilot", "Some Show S01E02 - Two 1080p"))
        assertEquals(listOf(1f, 12f), numbers("Some Show 1x01", "Some Show 1x12 [1920x1080]"))
        assertEquals(listOf(3f, 3.5f), numbers("Episode 3", "ep.3.5"))
        assertEquals(listOf(7f, 8f), numbers("[Group] Some Show - 07 [720p]", "[Group] Some Show - 08v2 (1080p)"))
        assertEquals(listOf(1f, 2f), numbers("01", "02 The Second"))
        assertEquals(listOf(-1f, -1f), numbers("Some Show S01E01", "Some Show S02E01"), "two seasons: 1 isn't one episode")
        assertEquals(listOf(-1f, -1f), numbers("Some Show S01E01", "Making of"), "one without a number")
    }

    @Test
    fun `subtitles belong to the video they are named like, with their language`() {
        fun of(
            video: String,
            vararg files: String,
        ) = LocalVideoNames.subtitlesOf(video, files.filter(LocalVideoNames::isVideo), files.toList())
        assertEquals(
            listOf(
                "Some Film.ass" to "",
                "Some Film.en.srt" to "English",
                "Some Film.eng.forced.srt" to "English (forced)",
                "Some Film.pt-BR.srt" to "Portuguese (BR)",
                "Some Film.srt" to "",
                "Some Film.Translated.srt" to "Translated",
            ).sortedWith(compareBy(LocalVideoNames.NATURAL) { it.first }),
            of(
                "Some Film.mkv",
                "Some Film.mkv",
                "Some Film.srt",
                "Some Film.en.srt",
                "Some Film.eng.forced.srt",
                "Some Film.pt-BR.srt",
                "Some Film.ass",
                "Some Film.Translated.srt",
                "Another Film.srt",
                "Some Filmography.srt",
                "Some Film.txt",
            ),
        )
        assertEquals(listOf("SOME film.SRT" to ""), of("Some Film.mkv", "Some Film.mkv", "SOME film.SRT"))
        // the longest video name wins
        val two = arrayOf("Film.mkv", "Film 2.mkv", "Film 2.srt", "Film.srt", "Film 2.en.srt")
        assertEquals(listOf("Film.srt"), of("Film.mkv", *two).map { it.first })
        assertEquals(setOf("Film 2.srt", "Film 2.en.srt"), of("Film 2.mkv", *two).map { it.first }.toSet())
        assertEquals(listOf("A.idx"), of("A.mkv", "A.mkv", "A.idx", "A.sub").map { it.first }, "a pair counts once")
        assertEquals(listOf("A.sub"), of("A.mkv", "A.mkv", "A.sub").map { it.first })
    }

    @Test
    fun `searching ignores case and accents`() {
        assertEquals("amelie", LocalVideoNames.searchable("Am\u00e9lie"))
        assertEquals("\u6620\u753b", LocalVideoNames.searchable("\u6620\u753b"))
    }
}
