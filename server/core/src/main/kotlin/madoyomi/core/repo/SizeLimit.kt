package madoyomi.core.repo

/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import java.io.IOException
import java.io.InputStream

/** The largest repo index, as served and unzipped: far above any real one (a few MB). */
const val MAX_INDEX_BYTES = 64 * 1024 * 1024

/** The largest extension APK: far above any real one (up to a few MB). */
const val MAX_APK_BYTES = 128 * 1024 * 1024

/** A download or file over its size limit; the message says so in plain words. */
class TooLargeException(
    maxBytes: Int,
) : IOException("it is larger than ${maxBytes / (1024 * 1024)} MB, the most Madoyomi accepts")

/** Reads the whole stream, or throws [TooLargeException] once it is over [maxBytes]. */
fun InputStream.readAtMost(maxBytes: Int): ByteArray {
    val bytes = readNBytes(maxBytes)
    if (bytes.size == maxBytes && read() != -1) throw TooLargeException(maxBytes)
    return bytes
}
