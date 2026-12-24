package madoyomi.core.anime

/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import eu.kanade.tachiyomi.animesource.AnimeSource
import eu.kanade.tachiyomi.animesource.online.AnimeHttpSource
import eu.kanade.tachiyomi.network.GET
import eu.kanade.tachiyomi.network.NetworkHelper
import eu.kanade.tachiyomi.network.awaitSuccess
import madoyomi.core.anime.model.table.AnimeTable
import madoyomi.core.anime.model.table.EpisodeTable
import madoyomi.core.error.ErrorCode
import madoyomi.core.error.MadoyomiException
import madoyomi.core.local.LocalVideoImages
import madoyomi.core.local.LocalVideoSource
import okhttp3.CacheControl
import okhttp3.Response
import suwayomi.tachidesk.manga.impl.util.storage.ImageResponse
import suwayomi.tachidesk.server.ApplicationDirs
import uy.kohesive.injekt.injectLazy
import java.io.InputStream
import kotlin.coroutines.cancellation.CancellationException

/**
 * An episode's preview image (the thumbnail a source gives an episode, `SEpisode.preview_url`) for
 * `GET /api/v1/episode/{id}/preview`, as [AnimeThumbnails] serves an entry's: fetched with the source's own client and
 * headers (the plain client when the source can't be used, so no extension code runs then), and kept in upstream's
 * thumbnail cache as `episode-<id>-<hash of the URL>`, so a new URL from the source is fetched again and "Clear
 * cached images" clears them too. Since 0.4.0. An episode of the user's own videos has its picture from the disk
 * ([LocalVideoImages]).
 */
object EpisodePreviews {
    private val applicationDirs: ApplicationDirs by injectLazy()
    private val network: NetworkHelper by injectLazy()

    /** The image and its MIME type; `NOT_FOUND` for an unknown episode or one without a preview. */
    suspend fun get(episodeId: Int): Pair<InputStream, String> {
        val episode = AnimeEntries.episodeRow(episodeId)
        val url =
            episode[EpisodeTable.previewUrl]?.takeIf { it.isNotBlank() }
                ?: throw MadoyomiException(ErrorCode.NOT_FOUND, "Episode $episodeId has no preview", mapOf("episodeId" to episodeId))
        val anime = AnimeEntries.animeRow(episode[EpisodeTable.anime].value)
        if (anime[AnimeTable.sourceReference] == LocalVideoSource.ID) {
            return LocalVideoImages.preview(episodeId, episode[EpisodeTable.url], anime[AnimeTable.url], url)
        }
        val source = usableSource(anime[AnimeTable.sourceReference])
        val name = "episode-$episodeId-${Integer.toHexString(url.hashCode())}"
        return ImageResponse.getImageResponse(applicationDirs.tempThumbnailCacheRoot, name) {
            if (source is AnimeHttpSource) fromSource(source, url) else plain(url)
        }
    }

    private suspend fun usableSource(sourceId: Long): AnimeSource? =
        try {
            AnimeSourceAccess.require(sourceId)
        } catch (e: CancellationException) {
            throw e
        } catch (_: MadoyomiException) {
            null
        }

    private suspend fun fromSource(
        source: AnimeHttpSource,
        url: String,
    ): Response {
        val (client, headers) = AnimeSourceCalls.callBlocking(source, "preview") { source.client to source.headers }
        return AnimeSourceCalls.call(source, "preview") {
            client.newCall(GET(url, headers, cache = CacheControl.FORCE_NETWORK)).awaitSuccess()
        }
    }

    private suspend fun plain(url: String): Response = network.client.newCall(GET(url, cache = CacheControl.FORCE_NETWORK)).awaitSuccess()
}
