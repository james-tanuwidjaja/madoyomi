package madoyomi.core.anime

/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import eu.kanade.tachiyomi.animesource.AnimeSource
import io.github.oshai.kotlinlogging.KotlinLogging
import madoyomi.core.error.MadoyomiException
import madoyomi.core.local.LocalVideoSource
import madoyomi.exthost.SourceRegistry
import java.util.concurrent.ConcurrentHashMap
import kotlin.coroutines.cancellation.CancellationException

/**
 * The instantiated anime sources, the anime counterpart of upstream's manga `GetSource` (which is typed to manga
 * `Source` and stays untouched).
 *
 * A source is loaded on first use: [getSource] checks that its extension is installed and trusted
 * ([AnimeSourceAccess]), then instantiates the whole extension behind the trust gate ([AnimeExtensionLoader]) and
 * caches every source it provides. Install and trust load eagerly and [register] what they instantiated.
 *
 * The one source without an extension is Madoyomi's own [LocalVideoSource]. It is answered here by its id, ahead of the
 * cache, so nothing an extension registers can take its place and dropping all sources doesn't lose it. Every other id
 * goes through the trust gate.
 */
object AnimeGetSource {
    private val logger = KotlinLogging.logger {}

    private val sourceCache = ConcurrentHashMap<Long, AnimeSource>()

    /** The source ids each extension (`EXTENSION.id`) registered, so an unload drops all of them. */
    private val byExtension = ConcurrentHashMap<Int, Set<Long>>()

    // a User-Agent change (NetworkHelper, in ext-host) drops every source so it rebuilds its headers, as for manga
    init {
        SourceRegistry.onUnregisterAll(::unregisterAllSources)
    }

    /** The cached source [sourceId], without loading anything. */
    fun cached(sourceId: Long): AnimeSource? = builtIn(sourceId) ?: sourceCache[sourceId]

    private fun builtIn(sourceId: Long): AnimeSource? = if (sourceId == LocalVideoSource.ID) LocalVideoSource else null

    /**
     * The source [sourceId], loading its extension if needed. Throws a [MadoyomiException]: `NOT_FOUND` (no such
     * source, not installed, or the extension no longer provides it), `UNTRUSTED` or `LOAD_FAILED`.
     */
    suspend fun getSource(sourceId: Long): AnimeSource {
        cached(sourceId)?.let { return it }
        val extension = AnimeSourceAccess.loadableExtension(sourceId)
        AnimeExtensionLoader.loadInstalled(extension)
        return sourceCache[sourceId] ?: throw AnimeSourceAccess.notProvided(sourceId, extension)
    }

    /** [getSource], or null (with the reason in the log). */
    suspend fun getSourceOrNull(sourceId: Long): AnimeSource? =
        try {
            getSource(sourceId)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            logger.warn { "Anime source $sourceId is not available: ${e.message}" }
            null
        }

    /** How often each extension was unloaded ([unregisterExtension]), for a load that must not outlive an unload. */
    private val unloads = ConcurrentHashMap<Int, Long>()

    /** The number of times the extension [extensionId] was unloaded so far (see [register]). */
    fun unloadCount(extensionId: Int): Long = unloads[extensionId] ?: 0

    /**
     * Caches [sources], all from the extension [extensionId], replacing what that extension had registered. With
     * [ifUnloadCount] (a lazy load: [unloadCount] before it started), nothing is cached and false is returned when the
     * extension was unloaded in the meantime (an uninstall or update while the load ran), so the unloaded code doesn't
     * come back.
     */
    @Synchronized
    fun register(
        extensionId: Int,
        sources: List<AnimeSource>,
        ifUnloadCount: Long? = null,
    ): Boolean {
        if (ifUnloadCount != null && unloadCount(extensionId) != ifUnloadCount) return false
        byExtension.remove(extensionId)?.forEach(sourceCache::remove)
        sources.forEach { sourceCache[it.id] = it }
        byExtension[extensionId] = sources.map { it.id }.toSet()
        AnimeVideos.dropStale()
        return true
    }

    /** For tests: caches a single [source] that belongs to no extension. */
    fun registerSource(source: AnimeSource) {
        sourceCache[source.id] = source
    }

    // every drop also forgets what other caches keep of the dropped instances (AnimeVideos' last fetches), so an
    // unloaded extension's class loader can be collected

    fun unregisterSource(sourceId: Long) {
        sourceCache.remove(sourceId)
        AnimeVideos.dropStale()
    }

    /** Drops every source the extension [extensionId] registered. */
    @Synchronized
    fun unregisterExtension(extensionId: Int) {
        unloads.merge(extensionId, 1L, Long::plus)
        byExtension.remove(extensionId)?.forEach(sourceCache::remove)
        AnimeVideos.dropStale()
    }

    fun unregisterAllSources() {
        sourceCache.clear()
        byExtension.clear()
        AnimeVideos.dropStale()
    }
}
