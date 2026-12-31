package madoyomi.core.backup

/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import madoyomi.core.error.ErrorCode
import madoyomi.core.error.MadoyomiException
import madoyomi.core.repo.RepoFixtures
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith

class BackupFilesTest {
    @Test
    fun `a backup that unzips to more than the limit is refused`() {
        val zipped = RepoFixtures.gzip(ByteArray(3 * 1024 * 1024))
        val e = assertFailsWith<MadoyomiException> { BackupFiles.decode(zipped, maxUnzippedBytes = 2 * 1024 * 1024) }
        assertEquals(ErrorCode.BAD_REQUEST, e.code)
        assertEquals("The backup is too large: unzipped, it is larger than 2 MB, the most Madoyomi accepts", e.message)
    }
}
