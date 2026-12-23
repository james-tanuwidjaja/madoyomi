package madoyomi.core.local

/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import madoyomi.core.player.PlayerLanguages
import java.text.Normalizer

/** What the names of the user's files say: which are videos, pictures and subtitles, their order, their numbers. */
object LocalVideoNames {
    /** The files listed as videos, in any case. mpv decides what really plays. */
    val VIDEO_EXTENSIONS = setOf("mkv", "mp4", "avi", "webm", "mov", "m4v", "ts", "m2ts", "mpg", "mpeg", "wmv", "flv")

    val PICTURE_EXTENSIONS = listOf("jpg", "jpeg", "png", "webp")

    /** Pictures that are a folder's cover, the first one first. */
    val COVER_NAMES = listOf("poster", "cover")

    val SUBTITLE_EXTENSIONS = setOf("srt", "ass", "ssa", "vtt", "sup", "idx", "sub")

    fun extensionOf(name: String): String = name.substringAfterLast('.', "").lowercase()

    fun baseOf(name: String): String = name.substringBeforeLast('.', name)

    fun isVideo(name: String): Boolean = baseOf(name).isNotEmpty() && extensionOf(name) in VIDEO_EXTENSIONS

    fun isPicture(name: String): Boolean = extensionOf(name) in PICTURE_EXTENSIONS

    /** "2" before "10", whatever the case: digits are compared as numbers, the rest letter by letter. */
    val NATURAL: Comparator<String> = Comparator { a, b -> compareNatural(a, b) }

    /** [NATURAL] folder by folder. */
    val NATURAL_PATH: Comparator<List<String>> =
        Comparator { a, b ->
            for (i in 0 until minOf(a.size, b.size)) {
                val c = compareNatural(a[i], b[i])
                if (c != 0) return@Comparator c
            }
            a.size - b.size
        }

    private fun compareNatural(
        a: String,
        b: String,
    ): Int {
        var i = 0
        var j = 0
        while (i < a.length && j < b.length) {
            if (a[i] in '0'..'9' && b[j] in '0'..'9') {
                val x = a.drop(i).takeWhile { it in '0'..'9' }
                val y = b.drop(j).takeWhile { it in '0'..'9' }
                val nx = x.trimStart('0')
                val ny = y.trimStart('0')
                val c = if (nx.length != ny.length) nx.length - ny.length else nx.compareTo(ny)
                if (c != 0) return c
                i += x.length
                j += y.length
            } else {
                val c = a[i].lowercaseChar().compareTo(b[j].lowercaseChar())
                if (c != 0) return c
                i++
                j++
            }
        }
        val rest = (a.length - i) - (b.length - j)
        return if (rest != 0) rest else a.compareTo(b)
    }

    // what a series' file names number their episodes with, the clearest first
    private const val NUMBER = """(\d{1,4}(?:\.\d)?)"""
    private val EPISODE_PATTERNS =
        listOf(
            Regex("""(?<![a-z0-9])s\d{1,3}[ ._-]*e$NUMBER(?!\d)""", RegexOption.IGNORE_CASE),
            Regex("""(?<!\d)\d{1,2}x(\d{1,3})(?!\d)""", RegexOption.IGNORE_CASE),
            Regex("""(?<![a-z])(?:episode|ep|e)[ ._-]*$NUMBER(?!\d)""", RegexOption.IGNORE_CASE),
            Regex(""" - $NUMBER(?=v\d|[ \[(]|$)""", RegexOption.IGNORE_CASE),
            Regex("""^$NUMBER(?=[ ._-]|$)"""),
        )

    /**
     * The episode numbers of a series' [names] (without extensions), in their order. Only when every name has one and no
     * two are the same; otherwise (two seasons in one folder both have an episode 1) all are -1, "unknown".
     */
    fun episodeNumbers(names: List<String>): List<Float> {
        val numbers =
            names.map { name ->
                EPISODE_PATTERNS.firstNotNullOfOrNull { pattern ->
                    pattern
                        .find(name)
                        ?.groupValues
                        ?.get(1)
                        ?.toFloatOrNull()
                }
            }
        return if (null in numbers || numbers.toSet().size < numbers.size) names.map { -1f } else numbers.map { it!! }
    }

    /**
     * The subtitle files among [files] that belong to [video] (a file name), with a label for each: its language when
     * the name has one after the video's (`Some Film.en.srt`), else blank. With several videos in a folder, a file
     * belongs to the longest video name it starts with. Of a VobSub pair only the `.idx` counts.
     */
    fun subtitlesOf(
        video: String,
        videos: List<String>,
        files: List<String>,
    ): List<Pair<String, String>> {
        val own = baseOf(video)
        val bases = videos.map(::baseOf)
        val subtitles = files.filter { extensionOf(it) in SUBTITLE_EXTENSIONS }
        val indexes = subtitles.filter { extensionOf(it) == "idx" }.map { baseOf(it).lowercase() }.toSet()
        return subtitles
            .filterNot { extensionOf(it) == "sub" && baseOf(it).lowercase() in indexes }
            .filter { file ->
                val name = baseOf(file)
                bases.filter { belongs(name, it) }.maxByOrNull { it.length }.equals(own, ignoreCase = true)
            }.sortedWith(compareBy(NATURAL) { it })
            .map { it to subtitleLabel(baseOf(it).drop(own.length)) }
    }

    private fun belongs(
        name: String,
        base: String,
    ): Boolean = name.startsWith(base, ignoreCase = true) && (name.length == base.length || name[base.length] in " ._-[(")

    /** `.en.forced` is "English (forced)"; a word that is no language stays as it is. */
    private fun subtitleLabel(rest: String): String {
        val words = rest.split(Regex("""[\s._\[\]()]+""")).map { it.trim('-') }.filter { it.isNotEmpty() }
        if (words.isEmpty()) return ""
        val at = words.indexOfFirst { word -> PlayerLanguages.ALL.any { PlayerLanguages.matches(word, it) } }
        if (at < 0) return words.joinToString(" ")
        val language = PlayerLanguages.ALL.first { PlayerLanguages.matches(words[at], it) }.name
        // the region of a code stays ("pt-BR")
        val region = words[at].substringAfter('-', "").uppercase()
        val others = listOf(region).filter { it.isNotEmpty() } + words.filterIndexed { i, _ -> i != at }
        return if (others.isEmpty()) language else "$language (${others.joinToString(" ")})"
    }

    private val MARKS = Regex("""\p{M}+""")

    /** [text] for searching: no case, no accents. */
    fun searchable(text: String): String = MARKS.replace(Normalizer.normalize(text, Normalizer.Form.NFKD), "").lowercase()
}
