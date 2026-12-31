package madoyomi.core.repo

/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertTrue

class PlainHttpTest {
    @Test
    fun `http is plain, unless it is on this PC`() {
        for (url in listOf(
            "http://example.com/index.min.json",
            " HTTP://example.com/a",
            "http://192.168.1.5/a",
            "http://localhost.example.com/a",
        )) {
            assertTrue(PlainHttp.isPlain(url), url)
        }
        for (url in listOf("https://example.com/a", "http://localhost:8080/a", "http://127.0.0.1:1/a", "http://[::1]/a", "", "x", null)) {
            assertFalse(PlainHttp.isPlain(url), "$url")
        }
    }

    @Test
    fun `the https address is the same one without http's port`() {
        assertEquals("https://example.com/a?b=http://c", PlainHttp.toHttps("http://example.com/a?b=http://c"))
        assertEquals("https://example.com/a", PlainHttp.toHttps("http://example.com:80/a"))
        assertEquals("https://example.com:8080/a", PlainHttp.toHttps("HTTP://example.com:8080/a"))
    }
}
