package madoyomi.exthost

/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import io.github.oshai.kotlinlogging.KotlinLogging
import java.net.JarURLConnection
import java.net.URI
import java.nio.file.Path
import kotlin.io.path.isRegularFile

/**
 * The JDK's cache of open jar files behind `jar:` URLs (`JarURLConnection` with caches on, which
 * `getResource(name).openStream()` uses). A jar file in it stays open until the process exits, even after the class
 * loader that found the resource is closed, and on Windows an open jar can't be deleted.
 *
 * `ChildFirstURLClassLoader` reads its own jar's resources without the cache; this is the safety net for the reads that
 * bypass it (extension or library code that opens a `jar:` URL of the extension's jar itself).
 */
object JarFileCache {
    private val logger = KotlinLogging.logger {}

    /**
     * Closes and drops the cached jar file for [jar], if there is one, so the jar can be deleted. Call it once nothing
     * uses the jar any more (its class loader is closed): a stream still reading it through the cache fails after this.
     */
    fun evict(jar: Path) {
        if (!jar.isRegularFile()) return
        try {
            // with caches on this returns the cached jar file (or opens and caches one); closing a cached jar file
            // removes it from the cache
            val connection = URI("jar:${jar.toUri()}!/").toURL().openConnection() as JarURLConnection
            connection.useCaches = true
            connection.jarFile.close()
        } catch (e: Exception) {
            logger.debug(e) { "Could not evict $jar from the jar cache" }
        }
    }
}
