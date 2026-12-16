package madoyomi.core.downloads

/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import io.github.oshai.kotlinlogging.KotlinLogging
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch
import madoyomi.core.anime.model.table.AnimeTable
import madoyomi.core.anime.model.table.EpisodeTable
import madoyomi.core.player.PlaybackSessions
import madoyomi.exthost.ExtensionKind
import org.jetbrains.exposed.v1.core.SortOrder
import org.jetbrains.exposed.v1.core.and
import org.jetbrains.exposed.v1.core.eq
import org.jetbrains.exposed.v1.core.greater
import org.jetbrains.exposed.v1.core.inList
import org.jetbrains.exposed.v1.jdbc.selectAll
import suwayomi.tachidesk.manga.model.table.ChapterTable
import suwayomi.tachidesk.manga.model.table.ChapterUserTable
import suwayomi.tachidesk.manga.model.table.MangaUserTable
import suwayomi.tachidesk.server.database.dbTransaction

/**
 * What the download settings do while reading and watching (since 0.4.0):
 * - [ahead] (Download ahead): opening a chapter or playing an episode of a library title queues the next
 *   `downloadAhead` unread chapters or unwatched episodes after it, in the source's order. Those already downloaded or
 *   in the queue (paused and failed ones too: they stay as they are) count but aren't queued again.
 * - [finished] (Delete after reading / watching): a chapter read or an episode watched, not bookmarked, has its
 *   download deleted once it is left (the reader moved on or closed; playback ended). Marking it by hand in a list
 *   doesn't call this.
 *
 * Episodes come from the player's sessions ([start] follows [PlaybackSessions.events]: STARTED, then a CLOSED that
 * doesn't play on elsewhere); chapters from the reader, through the GraphQL API.
 */
object ReadingDownloads {
    private val logger = KotlinLogging.logger {}
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)

    @Volatile
    private var job: Job? = null

    /** The user anime downloads are queued for (anime have no users of their own; as the API's default). */
    private const val ANIME_USER = 1

    /** Follows the player's sessions. Called once at startup. */
    @Synchronized
    fun start() {
        if (job?.isActive == true) return
        job =
            scope.launch {
                PlaybackSessions.events.collect { event ->
                    runCatching { onPlayback(event) }
                        .onFailure { logger.warn(it) { "after playback of episode ${event.session.episodeId}: ${it.message}" } }
                }
            }
    }

    /** Tests: stops following the sessions. */
    @Synchronized
    fun stop() {
        job?.cancel()
        job = null
    }

    /** What one of the player's events means for the download settings ([start] calls it for each). */
    suspend fun onPlayback(event: PlaybackSessions.Event) {
        val episodeId = event.session.episodeId
        when (event.type) {
            PlaybackSessions.EventType.STARTED -> {
                ahead(ExtensionKind.ANIME, ANIME_USER, episodeId)
            }

            PlaybackSessions.EventType.CLOSED -> {
                if (event.reason == PlaybackSessions.MOVED) return
                // a failed session whose video plays again in a new one: that one's CLOSED decides
                val now = PlaybackSessions.current()
                if (now != null && now.state == PlaybackSessions.State.RUNNING && now.episodeId == episodeId) return
                finished(ExtensionKind.ANIME, ANIME_USER, episodeId)
            }

            else -> {
                Unit
            }
        }
    }

    /** Download ahead from [itemId]; returns how many were queued (0 when it is off or the title isn't in the library). */
    fun ahead(
        kind: ExtensionKind,
        userId: Int,
        itemId: Int,
    ): Int {
        val count = DownloadSettingsStore.current().downloadAhead
        if (count <= 0) return 0
        val next =
            when (kind) {
                ExtensionKind.MANGA -> nextChapters(userId, itemId, count)
                ExtensionKind.ANIME -> nextEpisodes(itemId, count)
            }
        if (next.isEmpty()) return 0
        val queued = DownloadQueue.items(kind).map { it.itemId }.toSet()
        val fresh = next.filterNot(queued::contains)
        val added =
            when (kind) {
                ExtensionKind.MANGA -> MangaDownloads.enqueue(userId, fresh)
                ExtensionKind.ANIME -> AnimeDownloads.enqueue(ANIME_USER, fresh)
            }
        if (added > 0) logger.info { "download ahead: $added ${kind.name.lowercase()} items after $itemId queued" }
        return added
    }

    /** Delete after reading or watching for [itemId]; returns whether its download was deleted. */
    suspend fun finished(
        kind: ExtensionKind,
        userId: Int,
        itemId: Int,
    ): Boolean {
        val settings = DownloadSettingsStore.current()
        val deleted =
            when (kind) {
                ExtensionKind.MANGA -> {
                    settings.deleteAfterReading && chapterDone(userId, itemId) && MangaDownloads.delete(userId, listOf(itemId)) > 0
                }

                ExtensionKind.ANIME -> {
                    settings.deleteAfterWatching && episodeDone(itemId) && AnimeDownloads.delete(listOf(itemId)) > 0
                }
            }
        if (deleted) logger.info { "deleted the download of finished ${kind.name.lowercase()} item $itemId" }
        return deleted
    }

    // --- manga ---

    private fun nextChapters(
        userId: Int,
        chapterId: Int,
        count: Int,
    ): List<Int> =
        dbTransaction {
            val chapter = ChapterTable.selectAll().where { ChapterTable.id eq chapterId }.singleOrNull() ?: return@dbTransaction emptyList()
            val mangaId = chapter[ChapterTable.manga].value
            val inLibrary =
                MangaUserTable
                    .selectAll()
                    .where { (MangaUserTable.manga eq mangaId) and (MangaUserTable.user eq userId) }
                    .singleOrNull()
                    ?.get(MangaUserTable.inLibrary) == true
            if (!inLibrary) return@dbTransaction emptyList()
            val after =
                ChapterTable
                    .selectAll()
                    .where { (ChapterTable.manga eq mangaId) and (ChapterTable.sourceOrder greater chapter[ChapterTable.sourceOrder]) }
                    .orderBy(ChapterTable.sourceOrder to SortOrder.ASC)
                    .toList()
            val read =
                ChapterUserTable
                    .selectAll()
                    .where {
                        (ChapterUserTable.user eq userId) and (ChapterUserTable.chapter inList after.map { it[ChapterTable.id].value })
                    }.filter { it[ChapterUserTable.isRead] }
                    .map { it[ChapterUserTable.chapter].value }
                    .toSet()
            after
                .map { it[ChapterTable.id].value }
                .filterNot(read::contains)
                .take(count)
                .let { ids -> ids.filterNot { id -> after.first { it[ChapterTable.id].value == id }[ChapterTable.isDownloaded] } }
        }

    private fun chapterDone(
        userId: Int,
        chapterId: Int,
    ): Boolean =
        dbTransaction {
            val downloaded =
                ChapterTable
                    .selectAll()
                    .where { ChapterTable.id eq chapterId }
                    .singleOrNull()
                    ?.get(ChapterTable.isDownloaded) == true
            val user =
                ChapterUserTable
                    .selectAll()
                    .where { (ChapterUserTable.chapter eq chapterId) and (ChapterUserTable.user eq userId) }
                    .singleOrNull()
            downloaded && user != null && user[ChapterUserTable.isRead] && !user[ChapterUserTable.isBookmarked]
        }

    // --- anime ---

    private fun nextEpisodes(
        episodeId: Int,
        count: Int,
    ): List<Int> {
        val ids =
            dbTransaction {
                val episode =
                    EpisodeTable.selectAll().where { EpisodeTable.id eq episodeId }.singleOrNull() ?: return@dbTransaction emptyList()
                val animeId = episode[EpisodeTable.anime].value
                val anime = AnimeTable.selectAll().where { AnimeTable.id eq animeId }.singleOrNull() ?: return@dbTransaction emptyList()
                // a season counts as in the library when its series is
                val parent =
                    anime[AnimeTable.parentId]?.value?.let { id -> AnimeTable.selectAll().where { AnimeTable.id eq id }.singleOrNull() }
                if (!anime[AnimeTable.inLibrary] && parent?.get(AnimeTable.inLibrary) != true) return@dbTransaction emptyList()
                EpisodeTable
                    .selectAll()
                    .where {
                        (EpisodeTable.anime eq animeId) and (EpisodeTable.sourceOrder greater episode[EpisodeTable.sourceOrder]) and
                            (EpisodeTable.watched eq false)
                    }.orderBy(EpisodeTable.sourceOrder to SortOrder.ASC)
                    .limit(count)
                    .map { it[EpisodeTable.id].value }
            }
        val downloaded = AnimeDownloads.downloadedIds(ids)
        return ids.filterNot(downloaded::contains)
    }

    private fun episodeDone(episodeId: Int): Boolean {
        val episode =
            dbTransaction { EpisodeTable.selectAll().where { EpisodeTable.id eq episodeId }.singleOrNull() } ?: return false
        return episode[EpisodeTable.watched] && !episode[EpisodeTable.bookmark] && AnimeDownloads.local(episodeId) != null
    }
}
