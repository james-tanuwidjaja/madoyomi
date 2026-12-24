package madoyomi.api

/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import madoyomi.core.error.ErrorCode
import madoyomi.core.webview.SourceBrowser
import org.junit.jupiter.api.AfterEach
import org.junit.jupiter.api.BeforeEach
import suwayomi.tachidesk.server.serverConfig
import java.io.IOException
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertTrue

/**
 * `sourceBrowser` and `setSourceBrowser`: the setting and the states. Nothing is downloaded: the tests don't start
 * `CEFManager`, which follows the setting in the app, and report its steps themselves.
 */
class SourceBrowserApiTest : ApiGraphQLTest() {
    private fun browser() = graphql("{ sourceBrowser { state percent error } }").assertNoErrors().dataPath("sourceBrowser")

    private fun set(enabled: Boolean) =
        graphql("mutation { setSourceBrowser(input: {enabled: $enabled}) { browser { state percent error } } }")
            .assertNoErrors()
            .dataPath("setSourceBrowser", "browser")

    private fun status(
        state: String,
        percent: Int? = null,
        error: String? = null,
    ) = mapOf("state" to state, "percent" to percent, "error" to error)

    @BeforeEach
    @AfterEach
    fun off() {
        SourceBrowser.setEnabled(false)
    }

    @Test
    fun `it is off until it is asked for, then says how far the download is`() {
        assertEquals(status("OFF"), browser())
        assertFalse(serverConfig.kcefEnabled.value)

        assertEquals(status("DOWNLOADING"), set(true))
        assertTrue(serverConfig.kcefEnabled.value)
        assertTrue(SourceBrowser.downloading(40))
        assertEquals(status("DOWNLOADING", percent = 40), browser())
        SourceBrowser.ready()
        assertEquals(status("READY"), browser())
        assertEquals(status("READY"), set(true), "already there")
    }

    @Test
    fun `turned off during the download, it stops and stays off`() {
        set(true)
        assertEquals(status("OFF"), set(false))
        assertFalse(serverConfig.kcefEnabled.value)

        assertFalse(SourceBrowser.downloading(41), "the download stops")
        assertEquals(ErrorCode.BROWSER_NEEDED, SourceBrowser.failed(IOException("The browser was turned off")).code)
        assertEquals(status("OFF"), browser())
    }

    @Test
    fun `a failed download says why`() {
        set(true)
        val error = SourceBrowser.failed(IOException("no route to host"))
        assertEquals(ErrorCode.BROWSER_NEEDED, error.code)
        assertEquals("The hidden browser couldn't be set up: no route to host", error.message)
        assertEquals(status("FAILED", error = "no route to host"), browser())
    }
}
