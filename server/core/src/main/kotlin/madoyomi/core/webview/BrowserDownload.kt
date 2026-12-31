package madoyomi.core.webview

/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import suwayomi.tachidesk.server.util.ARCH
import suwayomi.tachidesk.server.util.OS
import suwayomi.tachidesk.server.util.Platform
import java.io.IOException
import java.nio.file.Path
import java.security.MessageDigest
import kotlin.io.path.fileSize
import kotlin.io.path.inputStream

/**
 * The file the hidden browser is unpacked from: a JetBrains Runtime with JCEF, of one release, with its size and
 * SHA-256 (checked against JetBrains' own `.checksum` file when it was added). Only the exact file is used.
 *
 * A new `webviewJbrRelease` (server/buildSrc/src/main/kotlin/Constants.kt) needs its file here: `BrowserDownloadTest` fails until it has one.
 */
class BrowserDownload(
    val release: String,
    val url: String,
    val size: Long,
    val sha256: String,
) {
    /** Throws unless [file] is exactly the expected one. */
    fun check(file: Path) {
        if (file.fileSize() != size || sha256(file) != sha256) {
            throw IOException("The downloaded browser isn't the file Madoyomi expects, so it wasn't used. Try again later")
        }
    }

    companion object {
        private val windowsX64 =
            BrowserDownload(
                release = "jbr-release-25.0.4b508.27",
                url = "https://cache-redirector.jetbrains.com/intellij-jbr/jbr_jcef-25.0.4-windows-x64-b508.27.tar.gz",
                size = 281_225_768,
                sha256 = "6df29fd7fdd385c25195f4ba1ff138513c3fa0912ddd496ed9e0e5e80b875782",
            )

        /** The file of [release] for this PC, or null: Madoyomi is for Windows x64, so only that one is known. */
        fun of(
            release: String,
            os: OS = Platform.current.os,
            arch: ARCH = Platform.current.arch,
        ): BrowserDownload? = windowsX64.takeIf { it.release == release && os.isWindows && arch is ARCH.AMD64 }

        private fun sha256(file: Path): String {
            val digest = MessageDigest.getInstance("SHA-256")
            file.inputStream().use { input ->
                val buffer = ByteArray(1 shl 16)
                while (true) {
                    val n = input.read(buffer)
                    if (n < 0) break
                    digest.update(buffer, 0, n)
                }
            }
            return digest.digest().joinToString("") { "%02x".format(it) }
        }
    }
}
