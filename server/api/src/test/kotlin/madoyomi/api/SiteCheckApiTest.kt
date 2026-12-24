package madoyomi.api

/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import com.sun.net.httpserver.HttpServer
import eu.kanade.tachiyomi.network.NetworkHelper
import madoyomi.core.error.ErrorClassifier
import madoyomi.core.error.ErrorCode
import madoyomi.exthost.SiteClearances
import okhttp3.Request
import org.junit.jupiter.api.AfterEach
import org.junit.jupiter.api.BeforeEach
import uy.kohesive.injekt.Injekt
import uy.kohesive.injekt.api.get
import xyz.nulldev.androidcompat.androidimpl.CustomContext
import java.io.IOException
import java.net.InetAddress
import java.net.InetSocketAddress
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith
import kotlin.test.assertNull

/**
 * `passSiteCheck` against a loopback site that answers as Cloudflare does: a check for everyone, except for a request
 * with the cookie of a passed one and the user agent it was passed with.
 */
class SiteCheckApiTest : ApiGraphQLTest() {
    private val network: NetworkHelper get() = Injekt.get()
    private val window = "Mozilla/5.0 (Windows NT 10.0) Test/1.0"
    private val extension = "Extension/2.0"

    private lateinit var site: HttpServer
    private val url get() = "http://127.0.0.1:${site.address.port}/list?page=1"

    /** The cookie value the site lets in, the one it renews it with, and whether it blocks instead of checking. */
    private var letsIn = "first"
    private var renews: String? = null
    private var blocks = false
    private var seenUserAgent: String? = null

    @BeforeEach
    fun start() {
        site = HttpServer.create(InetSocketAddress(InetAddress.getLoopbackAddress(), 0), 0)
        site.createContext("/") { exchange ->
            val cookies =
                exchange.requestHeaders
                    .getFirst("Cookie")
                    .orEmpty()
                    .split("; ")
            seenUserAgent = exchange.requestHeaders.getFirst("User-Agent")
            val passed = "cf_clearance=$letsIn" in cookies && seenUserAgent == window
            exchange.responseHeaders.add("Server", "cloudflare")
            if (passed) renews?.let { exchange.responseHeaders.add("Set-Cookie", "cf_clearance=$it; Path=/; Max-Age=1000") }
            if (!passed && !blocks) exchange.responseHeaders.add("cf-mitigated", "challenge")
            exchange.sendResponseHeaders(if (passed) 200 else 403, -1)
            exchange.close()
        }
        site.start()
    }

    @AfterEach
    fun stop() {
        site.stop(0)
        network.cookieStore.removeAll()
    }

    private fun fetch(): Int =
        network.client
            .newCall(
                Request
                    .Builder()
                    .url(url)
                    .header("User-Agent", extension)
                    .build(),
            ).execute()
            .use { it.code }

    private fun pass(
        value: String = letsIn,
        domain: String = "127.0.0.1",
        userAgent: String = window,
        url: String = this.url,
    ) = graphql(
        """mutation(${'$'}input: PassSiteCheckInput!) { passSiteCheck(input: ${'$'}input) { domain } }""",
        mapOf(
            "input" to
                mapOf(
                    "url" to url,
                    "value" to value,
                    "domain" to domain,
                    "path" to "/",
                    "expiresAt" to System.currentTimeMillis() / 1000.0 + 3600,
                    "userAgent" to userAgent,
                ),
        ),
    )

    @Test
    fun `a check says which URL to open, and once passed the requests go through, after a restart too`() {
        val error = ErrorClassifier.classify(assertFailsWith<IOException> { fetch() })
        assertEquals(ErrorCode.SOURCE_FAILED, error.code)
        assertEquals(mapOf<String, Any?>("reason" to "CLOUDFLARE", "url" to url), error.details)
        assertEquals(extension, seenUserAgent, "an extension's own user agent, as long as no check was passed")

        assertEquals("127.0.0.1", pass().assertNoErrors().dataPath("passSiteCheck", "domain"))
        assertEquals(200, fetch())
        assertEquals(window, seenUserAgent)

        // what a new start reads
        val restarted = NetworkHelper(Injekt.get<CustomContext>())
        assertEquals(
            200,
            restarted.client
                .newCall(Request.Builder().url(url).build())
                .execute()
                .use { it.code },
        )
    }

    @Test
    fun `a renewed cookie keeps the window's user agent, and a check passed again replaces the old one`() {
        pass().assertNoErrors()
        renews = "second"
        assertEquals(200, fetch())
        letsIn = "second"
        renews = null
        assertEquals(200, fetch())

        letsIn = "third"
        assertFailsWith<IOException> { fetch() }
        pass().assertNoErrors()
        assertEquals(200, fetch())
        val kept = network.cookieStore.getStoredCookies().filter { it.name == SiteClearances.COOKIE_NAME }
        assertEquals(listOf("third"), kept.map { it.value })
    }

    @Test
    fun `a block, which nobody can pass, has no URL to open`() {
        blocks = true
        val error = ErrorClassifier.classify(assertFailsWith<IOException> { fetch() })
        assertEquals("CLOUDFLARE", error.details["reason"])
        assertNull(error.details["url"])
    }

    @Test
    fun `only the site's own cookie and a real user agent are taken`() {
        assertEquals("BAD_REQUEST", pass(url = "file:///C:/x").errorCode)
        assertEquals("BAD_REQUEST", pass(domain = "example.com").errorCode)
        assertEquals("BAD_REQUEST", pass(domain = "example.com", url = "https://notexample.com/").errorCode)
        assertEquals("BAD_REQUEST", pass(value = "a; other=b").errorCode)
        assertEquals("BAD_REQUEST", pass(value = "").errorCode)
        assertEquals("BAD_REQUEST", pass(userAgent = "a\r\nX: y").errorCode)
        assertEquals("BAD_REQUEST", pass(userAgent = " ").errorCode)
        assertFailsWith<IOException> { fetch() }
        val parent = pass(domain = ".example.com", url = "https://api.example.com/x").assertNoErrors()
        assertEquals("example.com", parent.dataPath("passSiteCheck", "domain"))
    }
}
