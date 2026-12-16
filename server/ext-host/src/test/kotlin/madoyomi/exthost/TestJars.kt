package madoyomi.exthost

/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import java.nio.file.Files
import java.nio.file.Path
import java.util.jar.JarFile
import java.util.jar.JarOutputStream
import java.util.zip.ZipEntry
import kotlin.io.path.Path
import kotlin.io.path.outputStream

/** Small jars for the class loader tests, and a look into the JDK's cache of jar files behind `jar:` URLs. */
internal object TestJars {
    /** Writes a jar at [jar] holding [entries] (name to text), deflated. */
    fun write(
        jar: Path,
        entries: Map<String, String>,
    ): Path {
        JarOutputStream(jar.outputStream()).use { out ->
            entries.forEach { (name, text) ->
                out.putNextEntry(ZipEntry(name))
                out.write(text.toByteArray())
                out.closeEntry()
            }
        }
        return jar
    }

    /**
     * Whether the JDK's jar cache (`sun.net.www.protocol.jar.JarFileFactory`, needs
     * `--add-opens java.base/sun.net.www.protocol.jar`) holds an open jar file for [jar]: the handle that kept
     * extension jars locked on Windows. Portable, unlike a delete.
     */
    fun isCached(jar: Path): Boolean {
        val factory = Class.forName("sun.net.www.protocol.jar.JarFileFactory")
        val cache = factory.getDeclaredField("fileCache").apply { isAccessible = true }.get(null) as Map<*, *>
        val lock = factory.getDeclaredField("instance").apply { isAccessible = true }.get(null)
        val names = synchronized(lock) { cache.values.map { (it as JarFile).name } }
        return names.any { name -> runCatching { Files.isSameFile(Path(name), jar) }.getOrDefault(false) }
    }
}
