package madoyomi.exthost

/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import org.junit.jupiter.api.io.TempDir
import suwayomi.tachidesk.manga.impl.util.ChildFirstURLClassLoader
import java.io.IOException
import java.nio.file.Path
import kotlin.io.path.deleteIfExists
import kotlin.io.path.exists
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith
import kotlin.test.assertFalse
import kotlin.test.assertNotNull
import kotlin.test.assertNull
import kotlin.test.assertTrue

/**
 * The extension class loader's resources: reading one of the jar's own must not leave the jar open once the loader is
 * closed. It did through the JDK's jar cache, and on Windows the uninstall then couldn't delete the jar.
 */
class ChildFirstURLClassLoaderTest {
    @TempDir
    lateinit var tmp: Path

    private fun jar() =
        TestJars.write(
            tmp.resolve("extension.jar"),
            mapOf(
                "assets/hello.txt" to "hello",
                "madoyomi/exthost/child-first-order.txt" to "jar",
            ),
        )

    private fun loader(jar: Path) = ChildFirstURLClassLoader(arrayOf(jar.toUri().toURL()))

    @Test
    fun `a resource read from the jar isn't left in the jar cache, and the jar deletes after close`() {
        val jar = jar()
        val loader = loader(jar)

        val text = assertNotNull(loader.getResourceAsStream("assets/hello.txt")).use { it.readBytes().decodeToString() }

        assertEquals("hello", text)
        assertFalse(TestJars.isCached(jar), "the jar cache holds no jar file for the extension's jar")
        loader.close()
        assertTrue(jar.deleteIfExists(), "the jar can be deleted")
        assertFalse(jar.exists())
    }

    @Test
    fun `closing the loader closes a stream of the jar the extension left open`() {
        val jar = jar()
        val loader = loader(jar)
        val stream = assertNotNull(loader.getResourceAsStream("assets/hello.txt"))

        loader.close()

        assertFailsWith<IOException>("the stream was closed with the loader") { stream.read() }
        assertFalse(TestJars.isCached(jar))
        assertTrue(jar.deleteIfExists(), "the jar can be deleted")
    }

    @Test
    fun `the host's resources still come before the jar's, and a missing one is null`() {
        val jar = jar()
        loader(jar).use { loader ->
            val text =
                assertNotNull(loader.getResourceAsStream("madoyomi/exthost/child-first-order.txt"))
                    .use { it.readBytes().decodeToString().trim() }

            assertEquals("host", text)
            assertNull(loader.getResourceAsStream("assets/missing.txt"))
        }
        assertFalse(TestJars.isCached(jar))
        assertTrue(jar.deleteIfExists(), "the jar can be deleted")
    }
}
