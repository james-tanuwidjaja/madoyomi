package madoyomi.exthost

/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import org.junit.jupiter.api.io.TempDir
import suwayomi.tachidesk.manga.impl.util.ChildFirstURLClassLoader
import java.nio.file.Path
import kotlin.io.path.deleteIfExists
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNotNull
import kotlin.test.assertTrue

class JarFileCacheTest {
    @TempDir
    lateinit var tmp: Path

    @Test
    fun `a jar read through a cached jar URL is released by evict and can be deleted`() {
        val jar = TestJars.write(tmp.resolve("extension.jar"), mapOf("assets/hello.txt" to "hello"))
        val loader = ChildFirstURLClassLoader(arrayOf(jar.toUri().toURL()))
        // what extension or library code can do itself, bypassing the loader's getResourceAsStream
        val url = assertNotNull(loader.getResource("assets/hello.txt"))
        val text = url.openStream().use { it.readBytes().decodeToString() }
        loader.close()
        assertEquals("hello", text)
        assertTrue(TestJars.isCached(jar), "closing the loader leaves the cached jar file open")

        JarFileCache.evict(jar)

        assertFalse(TestJars.isCached(jar))
        assertTrue(jar.deleteIfExists(), "the jar can be deleted")
    }

    @Test
    fun `evicting a jar that isn't cached, or doesn't exist, leaves nothing cached`() {
        val jar = TestJars.write(tmp.resolve("extension.jar"), mapOf("assets/hello.txt" to "hello"))

        JarFileCache.evict(jar)
        JarFileCache.evict(tmp.resolve("missing.jar"))

        assertFalse(TestJars.isCached(jar))
        assertTrue(jar.deleteIfExists())
    }
}
