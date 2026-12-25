package madoyomi.core.local

/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import eu.kanade.tachiyomi.animesource.model.SAnime
import io.github.oshai.kotlinlogging.KotlinLogging
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import madoyomi.core.anime.AnimeCategories
import madoyomi.core.anime.AnimeDetails
import madoyomi.core.anime.AnimeEntries
import madoyomi.core.anime.AnimeThumbnails
import madoyomi.core.anime.model.table.AnimeCategoryTable
import madoyomi.core.anime.model.table.AnimeTable
import madoyomi.core.anime.model.table.EpisodeTable
import madoyomi.core.backup.MadoyomiBackupRestore
import madoyomi.core.backup.RestoreState
import madoyomi.core.library.LibraryUpdateMarks
import madoyomi.core.library.LibraryUpdater
import org.jetbrains.exposed.v1.core.ResultRow
import org.jetbrains.exposed.v1.core.and
import org.jetbrains.exposed.v1.core.eq
import org.jetbrains.exposed.v1.core.inList
import org.jetbrains.exposed.v1.core.innerJoin
import org.jetbrains.exposed.v1.jdbc.select
import org.jetbrains.exposed.v1.jdbc.update
import suwayomi.tachidesk.server.database.dbTransaction

/**
 * Keeps the anime library in step with the chosen folders ([LocalVideoFolders]), so nobody has to add local videos one by
 * one:
 * - a title in a folder that shows in the library ([LocalVideoFolder.showInLibrary]) is added, unless the user took it
 *   out ([LocalVideoSettings.removed]);
 * - a title whose files are gone leaves, whether the folder shows in the library or not. What is stored of it stays, so
 *   it is back with its progress when the files are. A folder that isn't there (an unplugged drive), or a part of it
 *   that can't be read, says nothing about its titles: they stay;
 * - the library's local titles get their new episodes, marked as new as by a library update.
 *
 * Titles are added to a category of their own, "Local videos", made for them and known by [TAB_KEY] in its meta, so the
 * user can rename it. A title in another category stays there. When the user deletes the category it isn't made again
 * ([LocalVideoSettings.tab]) until a folder is added or shown again.
 */
object LocalVideoShelf {
    private val logger = KotlinLogging.logger {}

    /** The meta key of the local videos' category. */
    const val TAB_KEY = "madoyomi.localVideos"

    const val TAB_NAME = LocalVideoSource.NAME

    private const val CHUNK = 200

    data class Changes(
        val added: Int = 0,
        val removed: Int = 0,
        /** Titles that stayed, with new episodes, another name or another cover. */
        val updated: Int = 0,
    )

    private class Stored(
        row: ResultRow,
    ) {
        val id = row[AnimeTable.id].value
        val inLibrary = row[AnimeTable.inLibrary]
        val title = row[AnimeTable.title]
        val description = row[AnimeTable.description]
        val cover = row[AnimeTable.thumbnailUrl]

        fun differs(now: SAnime) = title != now.title || description != now.description || cover != now.thumbnail_url
    }

    /** One sync at a time. */
    private val syncing = Mutex()

    /** Held while the library changes, but not while the folders are read. */
    private val changing = Mutex()

    /**
     * Reads the folders (or takes a scan at most [maxAgeMs] old) and brings the library in step with them. Without
     * [newEpisodes] the titles that stay are left to the library update, which finds their episodes itself.
     */
    suspend fun sync(
        maxAgeMs: Long = 0,
        newEpisodes: Boolean = true,
    ): Changes {
        if (LocalVideoFolders.list().isEmpty()) return Changes()
        return syncing.withLock {
            val scan = LocalVideoLibrary.scan(maxAgeMs)
            changing.withLock { withContext(Dispatchers.IO) { apply(scan, newEpisodes) } }
        }
    }

    private suspend fun apply(
        scan: LocalVideoLibrary.Snapshot,
        newEpisodes: Boolean,
    ): Changes {
        // a restore writes the same rows
        if (MadoyomiBackupRestore.status.value.state == RestoreState.RUNNING) return Changes()
        val startedAt = System.nanoTime()
        // the folders may have changed while they were read
        val chosen = LocalVideoFolders.list()
        val read =
            scan.folders
                .filter { it !in scan.unreachable && chosen.any { now -> now.key == it.key && now.path == it.path } }
                .map { it.key }
                .toSet()
        val shown = chosen.filter { it.showInLibrary }.map { it.key }.toSet()
        val onDisk = scan.titles.filter { keyOf(it.url) in read }
        val urls = onDisk.map { it.url }.toSet()

        val stored = stored()
        // after the library: a title is taken out by the user here first
        val removed = LocalVideoFolders.settings().removed.toSet()

        val gone =
            stored
                .filter { (url, row) -> row.inLibrary && keyOf(url) in read && url !in urls && !scan.isUnread(url) }
                .map { it.value.id }
        takeOut(gone)

        val (staying, others) = onDisk.partition { stored[it.url]?.inLibrary == true }
        val adding = others.filter { keyOf(it.url) in shown && it.url !in removed }
        val episodes = episodes()
        val added = adding.chunked(CHUNK).flatMap { add(it, stored, episodes) }
        val inShown = staying.filter { keyOf(it.url) in shown }.map { stored.getValue(it.url).id }
        if (added.isNotEmpty() || inShown.isNotEmpty()) categorize(added, inShown)
        val updated = if (newEpisodes) staying.count { update(it, stored.getValue(it.url), episodes) } else 0

        val changes = Changes(added.size, gone.size, updated)
        if (changes != Changes()) {
            logger.info {
                "local videos in the library: ${changes.added} added, ${changes.removed} gone, ${changes.updated} updated, " +
                    "${(System.nanoTime() - startedAt) / 1_000_000} ms"
            }
        }
        return changes
    }

    private fun keyOf(url: String) = url.substringBefore('/')

    private fun stored(): Map<String, Stored> =
        dbTransaction {
            AnimeTable
                .select(
                    AnimeTable.id,
                    AnimeTable.url,
                    AnimeTable.inLibrary,
                    AnimeTable.title,
                    AnimeTable.description,
                    AnimeTable.thumbnailUrl,
                ).where { AnimeTable.sourceReference eq LocalVideoSource.ID }
                .associate { it[AnimeTable.url] to Stored(it) }
        }

    /** The stored episodes of each local title: url to id. */
    private fun episodes(): Map<Int, Map<String, Int>> =
        dbTransaction {
            EpisodeTable
                .innerJoin(AnimeTable, { EpisodeTable.anime }, { AnimeTable.id })
                .select(EpisodeTable.id, EpisodeTable.anime, EpisodeTable.url)
                .where { AnimeTable.sourceReference eq LocalVideoSource.ID }
                .groupBy({ it[EpisodeTable.anime].value }, { it[EpisodeTable.url] to it[EpisodeTable.id].value })
                .mapValues { it.value.toMap() }
        }

    private fun takeOut(animeIds: List<Int>) {
        if (animeIds.isEmpty()) return
        dbTransaction { AnimeTable.update({ AnimeTable.id inList animeIds }) { it[inLibrary] = false } }
    }

    /** Adds [titles] with their episodes, so they need no fetch when they are opened. */
    private suspend fun add(
        titles: List<LocalVideoLibrary.LocalTitle>,
        stored: Map<String, Stored>,
        episodes: Map<Int, Map<String, Int>>,
    ): List<Int> {
        val ids = AnimeEntries.upsert(LocalVideoSource.ID, titles.map(LocalVideoSource::toSAnime))
        titles.zip(ids).forEach { (title, id) ->
            if (title.episodeUrls() != episodes[id]?.keys) AnimeDetails.storeEpisodes(id, LocalVideoSource.episodesOf(title))
            val before = stored[title.url]
            if (before != null && before.cover != title.cover.marker) AnimeThumbnails.clear(id)
        }
        val now = System.currentTimeMillis() / 1000
        dbTransaction {
            titles.zip(ids).forEach { (title, id) ->
                AnimeTable.update({ AnimeTable.id eq id }) {
                    it[inLibrary] = true
                    it[initialized] = true
                    it[lastFetchedAt] = now
                    // when its files were put there: the library's "Date added" would be the same for a whole folder
                    it[addedAt] = title.added / 1000
                }
            }
        }
        return ids
    }

    /** Stores what changed of a [title] in the library; whether anything did. */
    private suspend fun update(
        title: LocalVideoLibrary.LocalTitle,
        stored: Stored,
        episodes: Map<Int, Map<String, Int>>,
    ): Boolean {
        val now = LocalVideoSource.toSAnime(title)
        val differs = stored.differs(now)
        if (differs) AnimeEntries.writeDetails(stored.id, now)
        val before = episodes[stored.id].orEmpty()
        if (title.episodeUrls() == before.keys) return differs
        val since = System.currentTimeMillis() / 1000
        AnimeDetails.storeEpisodes(stored.id, LocalVideoSource.episodesOf(title))
        val after =
            dbTransaction {
                EpisodeTable
                    .select(EpisodeTable.id, EpisodeTable.fetchedAt)
                    .where { EpisodeTable.anime eq stored.id }
                    .associate { it[EpisodeTable.id].value to it[EpisodeTable.fetchedAt] }
            }
        LibraryUpdateMarks.addAnime(stored.id, LibraryUpdater.newItems(before.values.toSet(), since, after), since)
        return true
    }

    private fun LocalVideoLibrary.LocalTitle.episodeUrls(): Set<String> = videos.map(::urlOf).toSet()

    // --- the category ---

    private fun tabOf(rows: List<ResultRow>): Int? =
        rows.firstOrNull { TAB_KEY in AnimeCategories.metaOf(it) }?.get(AnimeCategoryTable.id)?.value

    /** Whether [category] is the one of the local videos. */
    fun isTab(category: ResultRow): Boolean = TAB_KEY in AnimeCategories.metaOf(category)

    /**
     * Puts the [added] titles that are in no category into the local videos' one. When that is made just now, the titles
     * that were [there] already go into it too.
     */
    private fun categorize(
        added: List<Int>,
        there: List<Int>,
    ) = dbTransaction {
        val rows = AnimeCategories.list()
        val existing = tabOf(rows)
        if (existing == null && !LocalVideoFolders.settings().tab) {
            AnimeCategories.addedToLibrary(added)
            return@dbTransaction
        }
        val tab =
            existing ?: run {
                val named = rows.firstOrNull { it[AnimeCategoryTable.name].equals(TAB_NAME, ignoreCase = true) }
                val id = named?.get(AnimeCategoryTable.id)?.value ?: AnimeCategories.create(TAB_NAME)
                AnimeCategories.setMeta(id, TAB_KEY, "true")
                id
            }
        val ids = if (existing == null) added + there else added
        AnimeCategories.assign(
            AnimeCategories
                .categoriesOf(ids)
                .filterValues { it.isEmpty() }
                .keys
                .toList(),
            add = listOf(tab),
        )
    }

    // --- what the user does ---

    /**
     * The user adds the entries [animeIds] to the library or takes them out, called before it is stored: a local title
     * taken out stays out until the user adds it again.
     */
    fun changedByUser(
        animeIds: List<Int>,
        inLibrary: Boolean,
    ) {
        if (animeIds.isEmpty()) return
        val urls =
            dbTransaction {
                AnimeTable
                    .select(AnimeTable.url)
                    .where {
                        (AnimeTable.id inList animeIds) and
                            (AnimeTable.sourceReference eq LocalVideoSource.ID) and
                            (AnimeTable.inLibrary eq !inLibrary)
                    }.map { it[AnimeTable.url] }
            }
        if (urls.isNotEmpty()) LocalVideoFolders.setRemoved(urls, removed = !inLibrary)
    }

    /**
     * The folder [key] was taken off the list or doesn't show in the library any more: its titles leave. The category
     * goes with the last of them.
     */
    suspend fun folderHidden(key: String) =
        changing.withLock {
            withContext(Dispatchers.IO) {
                val library = stored().filterValues { it.inLibrary }
                val leaving = library.filterKeys { keyOf(it) == key }
                takeOut(leaving.values.map { it.id })
                if (LocalVideoFolders.list().any { it.showInLibrary }) return@withContext
                val tab = tabOf(AnimeCategories.list()) ?: return@withContext
                if (AnimeCategories.libraryAnimeIn(tab).isEmpty()) {
                    AnimeCategories.delete(tab)
                    LocalVideoFolders.setTab(true)
                }
            }
        }
}
