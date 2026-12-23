@file:Suppress("ktlint:standard:property-naming")

package eu.kanade.tachiyomi.source.model

import kotlinx.serialization.json.JsonObject
import java.io.Serializable
import java.math.RoundingMode
import kotlin.time.Instant

interface SChapter : Serializable {
    var url: String

    var name: String

    var chapter_number: Float

    var scanlator: String?

    var date_upload: Long

    /**
     * Extra metadata associated with the chapter.
     *
     * The JSON object is not visible to users and intended for internal or source-specific
     * purposes. Apps may define their own namespaced keys (e.g., `"mihon.*"`) for sources to populate.
     *
     * This allows apps to attach and ask for custom information without affecting the visible
     * chapter data.
     *
     * @since tachiyomix 1.6
     */
    var memo: JsonObject

    // Madoyomi: tachiyomix 1.7's members (Mihon's source-api), which extensions rebuilt against it read and write:
    // they copy every one of them, so one that is missing breaks the whole chapter list. number and scanlators are kept
    // in chapter_number and scanlator; Madoyomi doesn't show or use the others yet. The defaults keep an extension's
    // own SChapter class (built against 1.6) working; SChapterImpl stores them.

    /** Thumbnail image of the chapter, `null` if the source has none. @since tachiyomix 1.7 */
    var thumbnail: Thumbnail?
        get() = null
        set(value) {}

    /** The chapter's scanlators; kept in [scanlator], joined with ", ". @since tachiyomix 1.7 */
    var scanlators: List<String>
        get() =
            scanlator
                ?.split(", ")
                ?.map { it.trim() }
                ?.filterNot { it.isBlank() }
                .orEmpty()
        set(value) {
            scanlator =
                value
                    .map { it.trim() }
                    .filterNot { it.isBlank() }
                    .joinToString()
                    .ifEmpty { null }
        }

    /** Whether the chapter has background music (see Page.musicKey). @since tachiyomix 1.7 */
    var hasMusic: Boolean
        get() = false
        set(value) {}

    /** Volume number as text, `null` for none, `"nan"` if unknown. @since tachiyomix 1.7 */
    var volume: String?
        get() = "nan"
        set(value) {}

    /**
     * Chapter number as text (`"12"`, `"1.5"`, `"1a"`), `null` for none, `"nan"` if unknown; kept in [chapter_number],
     * where a letter counts as tenths (`"1a"` is 1.1) and an unknown or missing number is -1, as in Mihon.
     *
     * @since tachiyomix 1.7
     */
    var number: String?
        get() {
            val known = chapter_number.isFinite() && (chapter_number > -1f || chapter_number == -2f)
            if (!known) return "nan"
            return chapter_number
                .toBigDecimal()
                .setScale(3, RoundingMode.HALF_EVEN)
                .stripTrailingZeros()
                .toPlainString()
        }
        set(value) {
            chapter_number = parseNumber(value)
        }

    /** Language of the chapter (a BCP 47 tag), `null` for the manga's. @since tachiyomix 1.7 */
    var language: String?
        get() = null
        set(value) {}

    /** Whether the chapter can be read, or is locked on the source. @since tachiyomix 1.7 */
    var contentAccess: ContentAccess
        get() = ContentAccess.Open
        set(value) {}

    /** A note the source shows beside the chapter. @since tachiyomix 1.7 */
    var note: String?
        get() = null
        set(value) {}

    /** The chapter's counts on the source. @since tachiyomix 1.7 */
    var stats: Stats
        get() = Stats()
        set(value) {}

    /**
     * Madoyomi: tachiyomix 1.7's chapter thumbnail. [aspectRatio] is width divided by height.
     *
     * @since tachiyomix 1.7
     */
    class Thumbnail(
        val url: String,
        val aspectRatio: Double = 1.0,
    )

    /** Madoyomi: tachiyomix 1.7's counts, `null` where the source has none. @since tachiyomix 1.7 */
    data class Stats(
        val views: Long? = null,
        val likes: Long? = null,
    )

    /** Madoyomi: tachiyomix 1.7's access state of a chapter. @since tachiyomix 1.7 */
    sealed interface ContentAccess {
        data object Open : ContentAccess

        data object Unlocked : ContentAccess

        data object Locked : ContentAccess

        /** Locked, and unlocks on its own at [unlockAt]. */
        data class Scheduled(
            val unlockAt: Instant,
        ) : ContentAccess
    }

    fun copyFrom(other: SChapter) {
        name = other.name
        url = other.url
        date_upload = other.date_upload
        chapter_number = other.chapter_number
        scanlator = other.scanlator
    }

    companion object {
        fun create(): SChapter = SChapterImpl()
    }
}

// Madoyomi: SChapter.number to chapter_number, as Mihon's SChapterImpl reads it.
private fun parseNumber(number: String?): Float {
    val text = number?.ifEmpty { null } ?: return -1f
    val letter = text.last().takeIf { it.isLetter() }
    val value = text.removeSuffix(letter?.toString().orEmpty()).toFloatOrNull() ?: return -1f
    val tenths = letter?.let { it - 'a' + 1 }
    return if (tenths != null && tenths in 1..9 && '.' !in text) value + tenths / 10f else value
}
