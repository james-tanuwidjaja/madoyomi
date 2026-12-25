package madoyomi.core.local

/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import eu.kanade.tachiyomi.animesource.AnimeCatalogueSource
import eu.kanade.tachiyomi.animesource.UnmeteredSource
import eu.kanade.tachiyomi.animesource.model.AnimeFilter
import eu.kanade.tachiyomi.animesource.model.AnimeFilterList
import eu.kanade.tachiyomi.animesource.model.AnimeRelation
import eu.kanade.tachiyomi.animesource.model.AnimesPage
import eu.kanade.tachiyomi.animesource.model.SAnime
import eu.kanade.tachiyomi.animesource.model.SAnimeEpisodeUpdate
import eu.kanade.tachiyomi.animesource.model.SAnimeSeasonUpdate
import eu.kanade.tachiyomi.animesource.model.SEpisode
import eu.kanade.tachiyomi.animesource.model.Video
import kotlinx.coroutines.runBlocking
import rx.Observable

/**
 * "Local videos": the user's own video files as an anime source, built into Madoyomi. It lists what
 * [LocalVideoLibrary] finds in the folders chosen in Settings ([LocalVideoFolders]), and only reads.
 *
 * It belongs to no extension: no `EXTENSION` or `ANIME_SOURCE` row, no signature to trust and nothing to uninstall.
 * `AnimeGetSource` answers with it for [ID] and for nothing else, so every other source still passes the trust check.
 */
object LocalVideoSource : AnimeCatalogueSource, UnmeteredSource {
    /**
     * Its fixed id: titles in the library and in backups refer to it, so it never changes. Not 0, which a repo listing
     * without sources, Aniyomi's local anime and upstream's local manga all use, and no id an extension would compute.
     */
    const val ID = 1883143175514989321L

    const val NAME = "Local videos"

    /** The language of upstream's local manga source, which the app doesn't show as one. */
    const val LANG = "localsourcelang"

    /** In place of an extension's package name. */
    const val PACKAGE = "madoyomi.core.local"

    private const val PAGE_SIZE = 60

    /** A search looks at the last scan while it is this fresh, so typing doesn't read the disk again each time. */
    private const val SEARCH_MAX_AGE_MS = 10_000L

    override val id = ID
    override val name = NAME
    override val lang = LANG
    override val supportsLatest = true

    // --- browsing ---

    override suspend fun getPopularAnime(page: Int): AnimesPage = page(page, maxAge = 0) { it.sortedWith(BY_TITLE) }

    override suspend fun getLatestUpdates(page: Int): AnimesPage = page(page, maxAge = 0) { it.sortedWith(BY_ADDED.reversed()) }

    override suspend fun getSearchAnime(
        page: Int,
        query: String,
        filters: AnimeFilterList,
    ): AnimesPage {
        val words = LocalVideoNames.searchable(query).split(' ').filter { it.isNotBlank() }
        val within = filters.filterIsInstance<FolderFilter>().firstOrNull()?.chosen
        val sort = filters.filterIsInstance<SortFilter>().firstOrNull()?.state
        val order =
            when (sort?.index) {
                SortFilter.TITLE -> BY_TITLE
                SortFilter.ADDED -> BY_ADDED
                else -> BY_FOLDER
            }
        return page(page, maxAge = SEARCH_MAX_AGE_MS) { titles ->
            titles
                .filter { within == null || it.group.take(within.size) == within }
                .filter { title ->
                    val text = LocalVideoNames.searchable("${title.title} ${title.path.joinToString(" ")}")
                    words.all { it in text }
                }.sortedWith(if (sort?.ascending == false) order.reversed() else order)
        }
    }

    /**
     * The first page reads the folders again (after [maxAge]), so opening and refreshing the source shows what is there
     * now; the next pages go on in the same scan.
     */
    private suspend fun page(
        page: Int,
        maxAge: Long,
        select: (List<LocalVideoLibrary.LocalTitle>) -> List<LocalVideoLibrary.LocalTitle>,
    ): AnimesPage {
        val scan = LocalVideoLibrary.scan(if (page <= 1) maxAge else Long.MAX_VALUE)
        if (scan.folders.isNotEmpty() && scan.unreachable.size == scan.folders.size) {
            throw LocalVideoFolders.unreachable(scan.unreachable)
        }
        val titles = select(scan.titles)
        val from = (page - 1) * PAGE_SIZE
        return AnimesPage(titles.drop(from).take(PAGE_SIZE).map(::toSAnime), hasNextPage = titles.size > from + PAGE_SIZE)
    }

    private val BY_TITLE = compareBy<LocalVideoLibrary.LocalTitle, String>(LocalVideoNames.NATURAL) { it.title }.thenBy { it.url }
    private val BY_FOLDER =
        compareBy<LocalVideoLibrary.LocalTitle, List<String>>(LocalVideoNames.NATURAL_PATH) { it.group.take(1) + it.path }
    private val BY_ADDED = compareBy<LocalVideoLibrary.LocalTitle> { it.added }.thenBy(BY_TITLE.reversed()) { it }

    // --- filters ---

    class SortFilter : AnimeFilter.Sort("Sort by", arrayOf("Folder order", "Title", "Date added"), Selection(FOLDER, true)) {
        companion object {
            const val FOLDER = 0
            const val TITLE = 1
            const val ADDED = 2
        }
    }

    /** The folders titles are grouped in, at any depth: [groups] are paths that start with the chosen folder's key. */
    class FolderFilter(
        private val groups: List<List<String>>,
        labels: List<String>,
    ) : AnimeFilter.Select<String>("Folder", (listOf("All folders") + labels).toTypedArray()) {
        /** The folder picked, or null for all. */
        val chosen: List<String>? get() = groups.getOrNull(state - 1)
    }

    /**
     * Sorting, then the folders of the last scan. A changed filter comes back by its position, so the list only
     * changes when the folders on the disk do.
     */
    override fun getFilterList(): AnimeFilterList {
        val scan = runBlocking { LocalVideoLibrary.scan(Long.MAX_VALUE) }
        val severalFolders = scan.folders.size > 1
        val groups =
            scan.titles
                .flatMap { title -> (1..title.group.size).map { title.group.take(it) } }
                .distinct()
                // one chosen folder is "All folders" already
                .filter { severalFolders || it.size > 1 }
                .sortedWith(LocalVideoNames.NATURAL_PATH)
        if (groups.isEmpty()) return AnimeFilterList(SortFilter())
        return AnimeFilterList(
            SortFilter(),
            FolderFilter(groups, groups.map { it.drop(if (severalFolders) 0 else 1).joinToString(" / ") }),
        )
    }

    // --- details and episodes ---

    override suspend fun getAnimeEpisodeUpdate(
        anime: SAnime,
        episodes: List<SEpisode>,
        fetchDetails: Boolean,
        fetchEpisodes: Boolean,
    ): SAnimeEpisodeUpdate {
        val title = LocalVideoLibrary.title(anime.url)
        return SAnimeEpisodeUpdate(
            if (fetchDetails) toSAnime(title) else anime,
            if (fetchEpisodes) episodesOf(title) else episodes,
        )
    }

    /** A folder with subfolders is several titles, not seasons of one. */
    override suspend fun getAnimeSeasonUpdate(
        anime: SAnime,
        seasons: List<SAnime>,
        fetchDetails: Boolean,
        fetchSeasons: Boolean,
    ) = SAnimeSeasonUpdate(if (fetchDetails) toSAnime(LocalVideoLibrary.title(anime.url)) else anime, seasons)

    internal fun toSAnime(title: LocalVideoLibrary.LocalTitle): SAnime =
        SAnime.create().apply {
            url = title.url
            this.title = title.title
            // where it is, with the year and the order number a folder's name may have
            description = (title.group.take(1) + title.path).joinToString(" / ")
            thumbnail_url = title.cover.marker
            status = SAnime.UNKNOWN
        }

    /** The videos as episodes, the newest (the last) first, as sources list them. */
    internal fun episodesOf(title: LocalVideoLibrary.LocalTitle): List<SEpisode> {
        val numbers =
            if (title.isMovie) listOf(1f) else LocalVideoNames.episodeNumbers(title.videos.map { LocalVideoNames.baseOf(it.name) })
        return title.videos
            .mapIndexed { i, video ->
                SEpisode.create().apply {
                    url = title.urlOf(video)
                    name = if (title.isMovie) "Movie" else LocalVideoNames.baseOf(video.name)
                    episode_number = numbers[i]
                    date_upload = video.added
                    preview_url = title.previews.getOrNull(i)?.marker
                }
            }.asReversed()
    }

    // --- playing ---

    @Deprecated("Use the hoster version instead")
    override suspend fun getVideoList(episode: SEpisode): List<Video> = listOf(LocalVideoLibrary.playable(episode.url).toVideo())

    // --- not used: the RxJava versions of the calls above ---

    override suspend fun getRelatedAnimeList(anime: SAnime): List<AnimeRelation> = emptyList()

    @Deprecated("Use the non-RxJava API instead")
    override fun fetchPopularAnime(page: Int): Observable<AnimesPage> = throw UnsupportedOperationException()

    @Deprecated("Use the non-RxJava API instead")
    override fun fetchSearchAnime(
        page: Int,
        query: String,
        filters: AnimeFilterList,
    ): Observable<AnimesPage> = throw UnsupportedOperationException()

    @Deprecated("Use the non-RxJava API instead")
    override fun fetchLatestUpdates(page: Int): Observable<AnimesPage> = throw UnsupportedOperationException()
}
