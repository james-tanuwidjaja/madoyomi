package madoyomi.core.library

/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import io.github.oshai.kotlinlogging.KotlinLogging
import madoyomi.core.anime.AnimeCategories
import madoyomi.core.anime.AnimeDetails
import madoyomi.core.anime.AnimeEntries
import madoyomi.core.anime.model.table.AnimeCategoryAnimeTable
import madoyomi.core.anime.model.table.AnimeHistoryTable
import madoyomi.core.anime.model.table.AnimeTable
import madoyomi.core.anime.model.table.EpisodeTable
import madoyomi.core.downloads.AnimeDownloads
import madoyomi.core.downloads.MangaDownloads
import madoyomi.core.error.ErrorCode
import madoyomi.core.error.MadoyomiException
import madoyomi.core.local.LocalVideoShelf
import org.jetbrains.exposed.v1.core.and
import org.jetbrains.exposed.v1.core.eq
import org.jetbrains.exposed.v1.core.leftJoin
import org.jetbrains.exposed.v1.jdbc.batchInsert
import org.jetbrains.exposed.v1.jdbc.select
import org.jetbrains.exposed.v1.jdbc.selectAll
import org.jetbrains.exposed.v1.jdbc.update
import org.jetbrains.exposed.v1.jdbc.upsert
import suwayomi.tachidesk.manga.impl.Library
import suwayomi.tachidesk.manga.impl.Manga
import suwayomi.tachidesk.manga.model.table.CategoryMangaTable
import suwayomi.tachidesk.manga.model.table.CategoryTable
import suwayomi.tachidesk.manga.model.table.ChapterTable
import suwayomi.tachidesk.manga.model.table.ChapterUserTable
import suwayomi.tachidesk.manga.model.table.MangaTable
import suwayomi.tachidesk.manga.model.table.MangaUserTable
import suwayomi.tachidesk.manga.model.table.getWithUserData
import suwayomi.tachidesk.server.database.dbTransaction
import java.time.Instant

/**
 * Migrating a library entry to another source, as Mihon's and Aniyomi's "Migrate": the new entry (the target) is
 * refreshed from its source, then gets what the user picked of the old one:
 * - [Options.progress]: read or watched marks, bookmarks and positions, matched by chapter or episode number
 *   ([plan]);
 * - [Options.categories]: the old entry's categories, added to the target's;
 * - [Options.history]: when the matched chapters were last read or the episodes last played.
 *
 * The target always ends up in the library. Migrate ([Options.keepOld] false) takes the old entry out of the library,
 * gives the target its "added" date and, with [Options.history], moves the history (the old entry's is deleted, so
 * History doesn't show both); Copy keeps the old entry as it is. [Options.deleteDownloads] deletes the old entry's
 * downloads afterwards. Nothing is ever taken away from the target: a read mark, a bookmark, a further position or a
 * later history date it has stays.
 *
 * The refresh comes first and a source failure stops the migration before anything is written. The rest is one
 * transaction. An anime split into seasons keeps its progress in its seasons, which are entries of their own: its
 * library state and categories carry over, and each season can be migrated by itself.
 */
object EntryMigration {
    private val logger = KotlinLogging.logger {}

    data class Options(
        val progress: Boolean = true,
        val categories: Boolean = true,
        val history: Boolean = true,
        val deleteDownloads: Boolean = false,
        val keepOld: Boolean = false,
    )

    data class Result(
        val targetId: Int,
        /** Chapters or episodes of the target that had one with the same number in the old entry. */
        val matched: Int,
        /** Chapters or episodes of the target newly marked read or watched. */
        val markedDone: Int,
        /** Downloads of the old entry deleted (or cancelled in the queue). */
        val downloadsDeleted: Int,
    )

    /** A chapter or episode as [plan] sees it; [number] below 0 is "no number" (the source gave none). */
    data class Item(
        val id: Int,
        val number: Double,
        val done: Boolean = false,
        val bookmark: Boolean = false,
        /** The page (manga) or the position in milliseconds (anime). */
        val position: Long = 0,
        /** Epoch seconds when it was last read or played; 0 for never. */
        val lastAt: Long = 0,
    )

    /** What to write to one target item; only the items that change are listed. */
    data class Change(
        val id: Int,
        val done: Boolean,
        val bookmark: Boolean,
        val position: Long,
        val lastAt: Long,
        val matched: Boolean,
    )

    data class Plan(
        val changes: List<Change>,
        val matched: Int,
        val markedDone: Int,
    )

    /**
     * Matches [old] to [target] by number, Mihon's rule: a target item with the same number as an old one gets its
     * read or watched mark, its bookmark and (while neither is finished) a further position; every numbered target
     * item at or below the highest finished old number is marked finished too. With [history], a matched item gets
     * the old one's later "last read" time. Items without a number are left as they are. When several old items share
     * a number (scanlators), the most advanced one counts.
     */
    fun plan(
        old: List<Item>,
        target: List<Item>,
        progress: Boolean,
        history: Boolean,
    ): Plan {
        if (!progress && !history) return Plan(emptyList(), 0, 0)
        val byNumber =
            old
                .filter { it.number >= 0 }
                .groupBy { it.number }
                .mapValues { (_, items) ->
                    items.maxWith(compareBy<Item>({ it.done }, { it.position }, { it.lastAt }, { it.bookmark }))
                }
        val highestDone = old.filter { it.done && it.number >= 0 }.maxOfOrNull { it.number }
        var matched = 0
        var markedDone = 0
        val changes =
            target.filter { it.number >= 0 }.mapNotNull { item ->
                val match = byNumber[item.number]
                if (match != null) matched++
                var done = item.done
                var bookmark = item.bookmark
                var position = item.position
                var lastAt = item.lastAt
                if (progress) {
                    if (match?.done == true || (highestDone != null && item.number <= highestDone)) done = true
                    if (match?.bookmark == true) bookmark = true
                    if (match != null && !match.done && !done && match.position > position) position = match.position
                }
                if (history && match != null && match.lastAt > lastAt) lastAt = match.lastAt
                if (done && !item.done) markedDone++
                val changed = done != item.done || bookmark != item.bookmark || position != item.position || lastAt != item.lastAt
                if (changed) Change(item.id, done, bookmark, position, lastAt, match != null) else null
            }
        return Plan(changes, matched, markedDone)
    }

    // manga: upstream's tables, per user

    /** Tests: refreshes the target manga from its source (upstream's `fetchManga` + `fetchChapters`). */
    @Volatile
    var refreshManga: suspend (Int) -> Unit = { Manga.updateMangaAndChapters(it, updateManga = true, updateChapters = true) }

    /** Tests: refreshes the target anime from its source. */
    @Volatile
    var refreshAnime: suspend (Int) -> Unit = { AnimeDetails.fetch(it) }

    private fun checkPair(
        fromId: Int,
        toId: Int,
    ) {
        if (fromId == toId) throw MadoyomiException(ErrorCode.BAD_REQUEST, "An entry can't be migrated to itself", mapOf("id" to fromId))
    }

    private fun mangaRow(mangaId: Int) =
        dbTransaction { MangaTable.selectAll().where { MangaTable.id eq mangaId }.singleOrNull() }
            ?: throw MadoyomiException(ErrorCode.NOT_FOUND, "No manga with id $mangaId", mapOf("mangaId" to mangaId))

    private fun mangaItems(
        userId: Int,
        mangaId: Int,
    ): List<Item> =
        ChapterTable
            .getWithUserData(userId)
            .selectAll()
            .where { ChapterTable.manga eq mangaId }
            .map {
                Item(
                    id = it[ChapterTable.id].value,
                    number = it[ChapterTable.chapter_number].toDouble(),
                    done = it.getOrNull(ChapterUserTable.isRead) ?: false,
                    bookmark = it.getOrNull(ChapterUserTable.isBookmarked) ?: false,
                    position = (it.getOrNull(ChapterUserTable.lastPageRead) ?: 0).toLong(),
                    lastAt = it.getOrNull(ChapterUserTable.lastReadAt) ?: 0L,
                )
            }

    suspend fun migrateManga(
        userId: Int,
        fromId: Int,
        toId: Int,
        options: Options,
    ): Result {
        checkPair(fromId, toId)
        mangaRow(fromId)
        mangaRow(toId)
        refreshManga(toId)
        val now = Instant.now().epochSecond
        val plan =
            dbTransaction {
                val plan = plan(mangaItems(userId, fromId), mangaItems(userId, toId), options.progress, options.history)
                plan.changes.forEach { change ->
                    ChapterUserTable.upsert(ChapterUserTable.chapter, ChapterUserTable.user) {
                        it[chapter] = change.id
                        it[user] = userId
                        it[isRead] = change.done
                        it[isBookmarked] = change.bookmark
                        it[lastPageRead] = change.position.toInt()
                        it[lastReadAt] = change.lastAt
                    }
                }

                if (options.categories) {
                    val categoriesOf = { mangaId: Int ->
                        CategoryMangaTable
                            .innerJoin(CategoryTable)
                            .select(CategoryMangaTable.category)
                            .where { (CategoryMangaTable.manga eq mangaId) and (CategoryMangaTable.user eq userId) }
                            .map { it[CategoryMangaTable.category].value }
                            .toSet()
                    }
                    val missing = categoriesOf(fromId) - categoriesOf(toId)
                    CategoryMangaTable.batchInsert(missing) { category ->
                        this[CategoryMangaTable.category] = category
                        this[CategoryMangaTable.manga] = toId
                        this[CategoryMangaTable.user] = userId
                    }
                }

                val userRow = { mangaId: Int ->
                    MangaUserTable
                        .selectAll()
                        .where { (MangaUserTable.manga eq mangaId) and (MangaUserTable.user eq userId) }
                        .singleOrNull()
                }
                val oldAddedAt = userRow(fromId)?.get(MangaUserTable.inLibraryAt) ?: 0L
                val added = MangaNewEntryCategories.notInLibrary(userId, listOf(toId))
                if (added.isNotEmpty()) {
                    MangaUserTable.upsert(MangaUserTable.user, MangaUserTable.manga) {
                        it[manga] = toId
                        it[user] = userId
                        it[inLibrary] = true
                        it[inLibraryAt] = if (!options.keepOld && oldAddedAt > 0) oldAddedAt else now
                    }
                    MangaNewEntryCategories.addedToLibrary(userId, added)
                }
                if (!options.keepOld) {
                    MangaUserTable.update({ (MangaUserTable.manga eq fromId) and (MangaUserTable.user eq userId) }) {
                        it[inLibrary] = false
                    }
                    if (options.history) MangaHistory.delete(userId, listOf(fromId))
                }
                plan
            }
        Library.handleMangaThumbnail(toId)
        if (!options.keepOld) Library.handleMangaThumbnail(fromId)

        val deleted =
            if (options.deleteDownloads) {
                val chapterIds =
                    dbTransaction {
                        ChapterTable.select(ChapterTable.id).where { ChapterTable.manga eq fromId }.map { it[ChapterTable.id].value }
                    }
                MangaDownloads.delete(userId, chapterIds)
            } else {
                0
            }
        logger.info { "migrated manga $fromId to $toId (keepOld=${options.keepOld}): ${plan.matched} matched, ${plan.markedDone} read" }
        return Result(toId, plan.matched, plan.markedDone, deleted)
    }

    // anime: Madoyomi's tables

    private fun animeItems(animeId: Int): List<Item> =
        EpisodeTable
            .leftJoin(AnimeHistoryTable, { EpisodeTable.id }, { AnimeHistoryTable.episode })
            .selectAll()
            .where { EpisodeTable.anime eq animeId }
            .map {
                Item(
                    id = it[EpisodeTable.id].value,
                    number = it[EpisodeTable.episodeNumber].toDouble(),
                    done = it[EpisodeTable.watched],
                    bookmark = it[EpisodeTable.bookmark],
                    position = it[EpisodeTable.lastSecondSeen],
                    lastAt = it.getOrNull(AnimeHistoryTable.lastSeen) ?: 0L,
                )
            }

    suspend fun migrateAnime(
        fromId: Int,
        toId: Int,
        options: Options,
    ): Result {
        checkPair(fromId, toId)
        AnimeEntries.animeRow(fromId)
        AnimeEntries.animeRow(toId)
        refreshAnime(toId)
        val now = Instant.now().epochSecond
        val plan =
            dbTransaction {
                val plan = plan(animeItems(fromId), animeItems(toId), options.progress, options.history)
                val totals =
                    EpisodeTable
                        .select(EpisodeTable.id, EpisodeTable.totalSeconds)
                        .where { EpisodeTable.anime eq toId }
                        .associate { it[EpisodeTable.id].value to it[EpisodeTable.totalSeconds] }
                plan.changes.forEach { change ->
                    val total = totals[change.id] ?: 0L
                    EpisodeTable.update({ EpisodeTable.id eq change.id }) {
                        it[watched] = change.done
                        it[bookmark] = change.bookmark
                        it[lastSecondSeen] = if (total > 0) change.position.coerceAtMost(total) else change.position
                    }
                    if (change.lastAt > 0) {
                        AnimeHistoryTable.upsert(AnimeHistoryTable.episode) {
                            it[episode] = change.id
                            it[lastSeen] = change.lastAt
                        }
                    }
                }

                if (options.categories) {
                    val categoriesOf = { animeId: Int ->
                        AnimeCategoryAnimeTable
                            .select(AnimeCategoryAnimeTable.category)
                            .where { AnimeCategoryAnimeTable.anime eq animeId }
                            .map { it[AnimeCategoryAnimeTable.category].value }
                            .toSet()
                    }
                    val missing = categoriesOf(fromId) - categoriesOf(toId)
                    AnimeCategoryAnimeTable.batchInsert(missing) { category ->
                        this[AnimeCategoryAnimeTable.category] = category
                        this[AnimeCategoryAnimeTable.anime] = toId
                    }
                }

                LocalVideoShelf.changedByUser(listOf(toId), inLibrary = true)
                if (!options.keepOld) LocalVideoShelf.changedByUser(listOf(fromId), inLibrary = false)
                val old = AnimeEntries.animeRow(fromId)
                if (!AnimeEntries.animeRow(toId)[AnimeTable.inLibrary]) {
                    val oldAddedAt = old[AnimeTable.addedAt]
                    AnimeTable.update({ AnimeTable.id eq toId }) {
                        it[inLibrary] = true
                        it[addedAt] = if (!options.keepOld && oldAddedAt > 0) oldAddedAt else now
                    }
                    AnimeCategories.addedToLibrary(listOf(toId))
                }
                if (!options.keepOld) {
                    AnimeTable.update({ AnimeTable.id eq fromId }) { it[inLibrary] = false }
                    if (options.history) AnimeHistory.delete(listOf(fromId))
                }
                plan
            }

        val deleted =
            if (options.deleteDownloads) {
                val episodeIds =
                    dbTransaction {
                        EpisodeTable.select(EpisodeTable.id).where { EpisodeTable.anime eq fromId }.map { it[EpisodeTable.id].value }
                    }
                AnimeDownloads.delete(episodeIds)
            } else {
                0
            }
        logger.info { "migrated anime $fromId to $toId (keepOld=${options.keepOld}): ${plan.matched} matched, ${plan.markedDone} watched" }
        return Result(toId, plan.matched, plan.markedDone, deleted)
    }
}
