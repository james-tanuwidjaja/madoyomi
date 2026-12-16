@file:Suppress("ktlint:standard:property-naming")

package eu.kanade.tachiyomi.source.model

import kotlinx.serialization.json.JsonObject
import java.io.Serializable

interface SManga : Serializable {
    var url: String

    var title: String

    var thumbnail_url: String?

    var artist: String?

    var author: String?

    var status: Int

    var description: String?

    var genre: String?

    var update_strategy: UpdateStrategy

    var initialized: Boolean

    /**
     * Extra metadata associated with the manga.
     *
     * The JSON object is not visible to users and intended for internal or source-specific
     * purposes. Apps may define their own namespaced keys (e.g., `"mihon.*"`) for sources to populate.
     *
     * This allows apps to attach and ask for custom information without affecting the visible
     * manga data.
     *
     * @since tachiyomix 1.6
     */
    var memo: JsonObject

    // Madoyomi: tachiyomix 1.7's settable genres (Mihon's source-api), kept in genre. Was
    // `fun getGenres(): List<String>?`, null when genre is blank; the JVM getter keeps its name and type.
    var genres: List<String>
        get() =
            genre
                ?.split(", ")
                ?.map { it.trim() }
                ?.filterNot { it.isBlank() }
                ?.distinct()
                .orEmpty()
        set(value) {
            genre =
                value
                    .map { it.trim() }
                    .filterNot { it.isBlank() }
                    .distinct()
                    .joinToString()
                    .ifEmpty { null }
        }

    // Madoyomi: tachiyomix 1.7's banner, contentRating, trackers and readingMode (Mihon's source-api), which
    // extensions rebuilt against it read and write. Madoyomi doesn't show or use them yet. The defaults keep an
    // extension's own SManga class (built against 1.6) working; SMangaImpl stores them.

    /** URL of the manga's banner image, `null` if the source has none. @since tachiyomix 1.7 */
    var banner: String?
        get() = null
        set(value) {}

    /** Age-based content rating, `null` if unknown. @since tachiyomix 1.7 */
    var contentRating: ContentRating?
        get() = null
        set(value) {}

    /** Ids of the manga on trackers, keyed by tracker. @since tachiyomix 1.7 */
    var trackers: Map<Tracker, String>
        get() = emptyMap()
        set(value) {}

    /** The source's preferred reading mode, `null` if it varies. @since tachiyomix 1.7 */
    var readingMode: ReadingMode?
        get() = null
        set(value) {}

    fun copy() =
        create().also {
            it.url = url
            it.title = title
            it.artist = artist
            it.author = author
            it.description = description
            it.genre = genre
            it.status = status
            it.thumbnail_url = thumbnail_url
            it.update_strategy = update_strategy
            it.initialized = initialized
            // Madoyomi: tachiyomix 1.7's members.
            it.banner = banner
            it.contentRating = contentRating
            it.trackers = trackers
            it.readingMode = readingMode
        }

    /** Madoyomi: tachiyomix 1.7's trackers a source can give an id for. @since tachiyomix 1.7 */
    enum class Tracker {
        AniList,
        Bangumi,
        Comick,
        Hikka,
        Kitsu,
        MangaBaka,
        MangaUpdates,
        MyAnimeList,
        Shikimori,
        AnimePlanet,
        NovelUpdates,
    }

    /** Madoyomi: tachiyomix 1.7's age-based content rating. @since tachiyomix 1.7 */
    enum class ContentRating {
        Everyone,
        Teen,
        Mature,
        Adults,
    }

    /** Madoyomi: tachiyomix 1.7's reading mode. @since tachiyomix 1.7 */
    enum class ReadingMode {
        RightToLeft,
        LeftToRight,
        LongStrip,
    }

    companion object {
        const val UNKNOWN = 0
        const val ONGOING = 1
        const val COMPLETED = 2
        const val LICENSED = 3
        const val PUBLISHING_FINISHED = 4
        const val CANCELLED = 5
        const val ON_HIATUS = 6

        fun create(): SManga = SMangaImpl()
    }
}
