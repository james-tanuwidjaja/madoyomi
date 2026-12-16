package madoyomi.core.backup

/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import eu.kanade.tachiyomi.animesource.model.AnimeUpdateStrategy
import eu.kanade.tachiyomi.animesource.model.FetchType
import kotlinx.serialization.ExperimentalSerializationApi
import kotlinx.serialization.Serializable
import kotlinx.serialization.protobuf.ProtoNumber
import suwayomi.tachidesk.manga.impl.backup.proto.models.BackupSource

/*
 * The anime part of an Aniyomi `.tachibk`, as Aniyomi writes it (`eu.kanade.tachiyomi.data.backup.models` in
 * aniyomiorg/aniyomi): only the fields Madoyomi restores, with Aniyomi's field numbers. Its enums (the update strategy,
 * the fetch type) are read as their ordinals, which is how kotlinx's protobuf writes them. Since 0.4.0.
 */

@OptIn(ExperimentalSerializationApi::class)
@Serializable
class AniyomiAnime(
    @ProtoNumber(1) val source: Long = 0,
    @ProtoNumber(2) val url: String = "",
    @ProtoNumber(3) val title: String = "",
    @ProtoNumber(4) val artist: String? = null,
    @ProtoNumber(5) val author: String? = null,
    @ProtoNumber(6) val description: String? = null,
    @ProtoNumber(7) val genre: List<String> = emptyList(),
    @ProtoNumber(8) val status: Int = 0,
    @ProtoNumber(9) val thumbnailUrl: String? = null,
    /** Epoch milliseconds. */
    @ProtoNumber(13) val dateAdded: Long = 0,
    @ProtoNumber(16) val episodes: List<AniyomiEpisode> = emptyList(),
    /** The `order` of each category it is in (Aniyomi's way of naming them in a backup). */
    @ProtoNumber(17) val categories: List<Long> = emptyList(),
    @ProtoNumber(100) val favorite: Boolean = true,
    @ProtoNumber(104) val history: List<AniyomiAnimeHistory> = emptyList(),
    /** `AnimeUpdateStrategy`'s ordinal. */
    @ProtoNumber(105) val updateStrategy: Int = 0,
    /** The extension's `memo`: JSON as UTF-8 bytes. */
    @ProtoNumber(112) val memo: ByteArray = ByteArray(0),
    @ProtoNumber(500) val backgroundUrl: String? = null,
    /** For a season: the [id] of its parent entry in the same backup. */
    @ProtoNumber(502) val parentId: Long? = null,
    @ProtoNumber(503) val id: Long? = null,
    @ProtoNumber(505) val seasonNumber: Double = -1.0,
    @ProtoNumber(506) val seasonSourceOrder: Long = 0,
    /** `FetchType`'s ordinal: 0 Seasons, 1 Episodes. */
    @ProtoNumber(507) val fetchType: Int = 1,
)

@OptIn(ExperimentalSerializationApi::class)
@Serializable
class AniyomiEpisode(
    @ProtoNumber(1) val url: String = "",
    @ProtoNumber(2) val name: String = "",
    @ProtoNumber(3) val scanlator: String? = null,
    @ProtoNumber(4) val seen: Boolean = false,
    @ProtoNumber(5) val bookmark: Boolean = false,
    /** Milliseconds, as Madoyomi's. */
    @ProtoNumber(6) val lastSecondSeen: Long = 0,
    /** Epoch milliseconds. */
    @ProtoNumber(7) val dateFetch: Long = 0,
    /** Epoch milliseconds. */
    @ProtoNumber(8) val dateUpload: Long = 0,
    @ProtoNumber(9) val episodeNumber: Float = 0f,
    @ProtoNumber(10) val sourceOrder: Long = 0,
    @ProtoNumber(13) val memo: ByteArray = ByteArray(0),
    /** Milliseconds. */
    @ProtoNumber(16) val totalSeconds: Long = 0,
    @ProtoNumber(501) val fillermark: Boolean = false,
    @ProtoNumber(502) val summary: String? = null,
    @ProtoNumber(503) val previewUrl: String? = null,
)

@OptIn(ExperimentalSerializationApi::class)
@Serializable
data class AniyomiAnimeHistory(
    /** The episode's URL. */
    @ProtoNumber(1) val url: String = "",
    /** Epoch milliseconds. */
    @ProtoNumber(2) val lastRead: Long = 0,
)

@OptIn(ExperimentalSerializationApi::class)
@Serializable
data class AniyomiCategory(
    @ProtoNumber(1) val name: String = "",
    @ProtoNumber(2) val order: Long = 0,
)

@OptIn(ExperimentalSerializationApi::class)
@Serializable
data class AniyomiAnimeSource(
    @ProtoNumber(1) val name: String = "",
    @ProtoNumber(2) val sourceId: Long = 0,
)

/** Turns an Aniyomi backup's anime part into Madoyomi's own ([AnimeBackup] and friends), so one restore handles both. */
object AniyomiBackupConverter {
    fun animeSources(sources: List<AniyomiAnimeSource>): List<BackupSource> = sources.map { BackupSource(it.name, it.sourceId) }

    /** The categories, in Aniyomi's order; Madoyomi's Default isn't in an Aniyomi backup. */
    fun categories(categories: List<AniyomiCategory>): List<AnimeCategoryBackup> =
        categories
            .filter { it.name.isNotBlank() }
            .sortedBy { it.order }
            .mapIndexed { index, c -> AnimeCategoryBackup(name = c.name.trim(), order = index + 1) }

    fun anime(
        entries: List<AniyomiAnime>,
        categories: List<AniyomiCategory>,
    ): List<AnimeBackup> {
        val categoryByOrder = categories.associate { it.order to it.name.trim() }
        val urlById = entries.mapNotNull { e -> e.id?.let { it to (e.source to e.url) } }.toMap()
        return entries.filter { it.url.isNotEmpty() }.map { e ->
            val seenAt = e.history.associate { it.url to it.lastRead }
            val parent = e.parentId?.let(urlById::get)?.takeIf { it.first == e.source && it.second != e.url }
            AnimeBackup(
                source = e.source,
                url = e.url,
                title = e.title,
                artist = e.artist,
                author = e.author,
                description = e.description,
                genre = e.genre.joinToString(", ").ifEmpty { null },
                status = e.status,
                thumbnailUrl = e.thumbnailUrl,
                backgroundUrl = e.backgroundUrl,
                inLibrary = e.favorite,
                addedAt = e.dateAdded / 1000,
                initialized = e.description != null,
                updateStrategy = AnimeUpdateStrategy.entries.getOrElse(e.updateStrategy) { AnimeUpdateStrategy.ALWAYS_UPDATE }.name,
                fetchType = FetchType.entries.getOrElse(e.fetchType) { FetchType.Episodes }.name,
                seasonNumber = e.seasonNumber,
                memo = memoText(e.memo),
                parentUrl = parent?.second,
                seasonSourceOrder = e.seasonSourceOrder.toInt(),
                episodes =
                    e.episodes.filter { it.url.isNotEmpty() }.map { ep ->
                        EpisodeBackup(
                            url = ep.url,
                            name = ep.name,
                            episodeNumber = ep.episodeNumber,
                            dateUpload = ep.dateUpload,
                            scanlator = ep.scanlator,
                            watched = ep.seen,
                            bookmark = ep.bookmark,
                            lastSecondSeen = ep.lastSecondSeen,
                            totalSeconds = ep.totalSeconds,
                            sourceOrder = ep.sourceOrder.toInt(),
                            fetchedAt = ep.dateFetch / 1000,
                            fillermark = ep.fillermark,
                            summary = ep.summary,
                            previewUrl = ep.previewUrl,
                            memo = memoText(ep.memo),
                            lastSeen = (seenAt[ep.url] ?: 0L) / 1000,
                        )
                    },
                categories = categoryNames(e.categories, categoryByOrder),
            )
        }
    }

    private fun categoryNames(
        orders: List<Long>,
        byOrder: Map<Long, String>,
    ): List<String> = orders.mapNotNull(byOrder::get).filter { it.isNotEmpty() }.distinct()

    private fun memoText(bytes: ByteArray): String = bytes.decodeToString().trim().ifEmpty { "{}" }
}
