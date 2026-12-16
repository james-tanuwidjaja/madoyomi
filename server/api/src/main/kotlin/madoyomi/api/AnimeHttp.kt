package madoyomi.api

/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import io.javalin.config.JavalinConfig
import madoyomi.core.anime.AnimeThumbnails
import madoyomi.core.anime.EpisodePreviews
import madoyomi.core.error.ErrorCode
import madoyomi.core.error.MadoyomiException
import suwayomi.tachidesk.server.JavalinSetup.Attribute
import suwayomi.tachidesk.server.JavalinSetup.future
import suwayomi.tachidesk.server.JavalinSetup.getAttribute
import suwayomi.tachidesk.server.user.requireUser
import kotlin.time.Duration.Companion.days

/**
 * Anime binaries over REST (everything else is GraphQL): `GET /api/v1/anime/{animeId}/thumbnail`, the counterpart of
 * upstream's manga thumbnail route, and `GET /api/v1/episode/{episodeId}/preview`, an episode's preview image (since
 * 0.4.0). Errors are the `{code, message, details}` body of upstream's exception handlers (404 `NOT_FOUND` for an
 * unknown anime or episode, or one without an image).
 */
object AnimeHttp {
    const val THUMBNAIL_PATH = "/api/v1/anime/{animeId}/thumbnail"

    const val PREVIEW_PATH = "/api/v1/episode/{episodeId}/preview"

    fun install(config: JavalinConfig) {
        image(config, THUMBNAIL_PATH, "animeId") { AnimeThumbnails.get(it) }
        image(config, PREVIEW_PATH, "episodeId") { EpisodePreviews.get(it) }
    }

    private fun image(
        config: JavalinConfig,
        path: String,
        param: String,
        load: suspend (Int) -> Pair<java.io.InputStream, String>,
    ) {
        config.routes.get(path) { ctx ->
            ctx.getAttribute(Attribute.TachideskUser).requireUser()
            val id =
                ctx.pathParam(param).toIntOrNull()
                    ?: throw MadoyomiException(
                        ErrorCode.BAD_REQUEST,
                        "$param must be a number",
                        mapOf(param to ctx.pathParam(param)),
                    )
            ctx.future {
                future { load(id) }
                    .thenApply { (stream, contentType) ->
                        ctx.header("content-type", contentType)
                        // upstream's: a day
                        ctx.header("cache-control", "max-age=${1.days.inWholeSeconds}")
                        ctx.result(stream)
                    }
            }
        }
    }
}
