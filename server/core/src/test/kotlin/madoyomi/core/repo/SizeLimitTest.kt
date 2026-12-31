package madoyomi.core.repo

/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import java.io.InputStream
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith
import kotlin.test.assertTrue

class SizeLimitTest {
    @Test
    fun `a stream up to the limit is read whole, and a larger one is refused without reading on`() {
        assertEquals(10, ByteArray(10).inputStream().readAtMost(10).size)
        assertEquals(3, ByteArray(3).inputStream().readAtMost(10).size)

        var served = 0L
        val endless =
            object : InputStream() {
                override fun read(): Int = 0.also { served++ }

                override fun read(
                    b: ByteArray,
                    off: Int,
                    len: Int,
                ): Int = len.also { served += len }
            }
        val e = assertFailsWith<TooLargeException> { endless.readAtMost(2 * 1024 * 1024) }
        assertEquals("it is larger than 2 MB, the most Madoyomi accepts", e.message)
        assertTrue(served <= 2 * 1024 * 1024 + 1)
    }

    @Test
    fun `a zipped index that is too large unzipped is refused`() {
        val zipped = RepoFixtures.gzip(ByteArray(MAX_INDEX_BYTES + 1))
        assertTrue(zipped.size < 1024 * 1024)
        assertFailsWith<TooLargeException> { decompressIfGzipped(zipped) }
    }
}
