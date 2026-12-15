@file:Suppress("ktlint:standard:property-naming")

package eu.kanade.tachiyomi.source.model

import kotlinx.serialization.json.JsonObject
import java.io.Serializable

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

    // Madoyomi: tachiyomix 1.7's thumbnail, scanlators and hasMusic (Mihon's source-api), which extensions rebuilt
    // against it read and write. Madoyomi shows no chapter thumbnail and plays no music. The defaults keep an
    // extension's own SChapter class (built against 1.6) working; SChapterImpl stores them.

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

    /**
     * Madoyomi: tachiyomix 1.7's chapter thumbnail. [aspectRatio] is width divided by height.
     *
     * @since tachiyomix 1.7
     */
    class Thumbnail(
        val url: String,
        val aspectRatio: Double = 1.0,
    )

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
