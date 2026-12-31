package madoyomi.core.webview

/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import org.junit.jupiter.api.io.TempDir
import suwayomi.tachidesk.server.generated.BuildConfig
import suwayomi.tachidesk.server.util.ARCH
import suwayomi.tachidesk.server.util.OS
import java.io.IOException
import java.nio.file.Path
import kotlin.io.path.writeText
import kotlin.test.Test
import kotlin.test.assertFailsWith
import kotlin.test.assertNotNull
import kotlin.test.assertNull

class BrowserDownloadTest {
    @TempDir
    lateinit var tmp: Path

    private val windows = OS.from("Windows 11")
    private val x64 = ARCH.from("amd64")

    @Test
    fun `the release Madoyomi uses has a known file for Windows x64, and nothing else has`() {
        assertNotNull(BrowserDownload.of(BuildConfig.JCEF_JBR_RELEASE, windows, x64))
        assertNull(BrowserDownload.of("another-release", windows, x64))
        assertNull(BrowserDownload.of(BuildConfig.JCEF_JBR_RELEASE, OS.from("Linux"), x64))
        assertNull(BrowserDownload.of(BuildConfig.JCEF_JBR_RELEASE, windows, ARCH.from("aarch64")))
    }

    @Test
    fun `only exactly the expected file passes`() {
        val file = tmp.resolve("a.tar.gz").also { it.writeText("abc") }
        val sha = "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
        BrowserDownload("r", "u", 3, sha).check(file)
        assertFailsWith<IOException> { BrowserDownload("r", "u", 4, sha).check(file) }
        file.writeText("abd")
        assertFailsWith<IOException> { BrowserDownload("r", "u", 3, sha).check(file) }
    }
}
