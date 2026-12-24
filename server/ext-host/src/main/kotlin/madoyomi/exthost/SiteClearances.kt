package madoyomi.exthost

/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import android.content.Context
import eu.kanade.tachiyomi.network.PersistentCookieStore
import okhttp3.Cookie
import okhttp3.HttpUrl
import okhttp3.Interceptor
import okhttp3.Response
import java.io.IOException
import java.net.HttpCookie
import java.net.URI
import java.util.concurrent.ConcurrentHashMap

/** A site answered with a Cloudflare check that a person can pass in a browser window; [url] is what was asked for. */
class CloudflareCheckException(
    val url: String,
) : IOException("The site wants a Cloudflare check passed first")

/**
 * The Cloudflare checks the user passed in a window of the app ("Open the site"). Cloudflare ties the cookie of a passed
 * check to the browser's user agent, so a request that carries one of these cookies goes out with the window's user
 * agent; every other request keeps its own. Both survive a restart.
 */
class SiteClearances(
    context: Context,
    private val cookieStore: PersistentCookieStore,
) : Interceptor {
    private val prefs = context.getSharedPreferences("site_clearances", Context.MODE_PRIVATE)

    /** The cookie's domain to the cookie's value and the user agent it belongs to. */
    private val clearances = ConcurrentHashMap<String, Pair<String, String>>()

    init {
        prefs.all.forEach { (domain, saved) ->
            val (value, userAgent) = (saved as? String)?.split(' ', limit = 2)?.takeIf { it.size == 2 } ?: return@forEach
            clearances[domain] = value to userAgent
        }
    }

    /** Keeps [cookie], the one a passed check left for [url], in place of an older one the site would get too. */
    fun save(
        url: HttpUrl,
        cookie: Cookie,
        userAgent: String,
    ) {
        require(cookie.name == COOKIE_NAME) { "not a clearance cookie: ${cookie.name}" }
        cookieStore.get(url).filter { it.name == COOKIE_NAME }.forEach { old ->
            val same =
                HttpCookie(old.name, old.value).apply {
                    domain = old.domain
                    path = old.path
                }
            cookieStore.remove(URI("https://${old.domain}"), same)
        }
        remember(cookie, userAgent)
        cookieStore.addAll(url, listOf(cookie))
    }

    private fun remember(
        cookie: Cookie,
        userAgent: String,
    ) {
        clearances[cookie.domain] = cookie.value to userAgent
        prefs.edit().putString(cookie.domain, "${cookie.value} $userAgent").apply()
    }

    /** A network interceptor: it sees the cookies OkHttp adds, and comes after the extension's own headers. */
    override fun intercept(chain: Interceptor.Chain): Response {
        val request = chain.request()
        val userAgent = request.header("Cookie")?.let(::userAgentFor) ?: return chain.proceed(request)
        val response = chain.proceed(request.newBuilder().header("User-Agent", userAgent).build())
        // Cloudflare may renew the cookie, for the same user agent
        Cookie.parseAll(request.url, response.headers).filter { it.name == COOKIE_NAME }.forEach { remember(it, userAgent) }
        return response
    }

    private fun userAgentFor(cookies: String): String? {
        if (clearances.isEmpty() || COOKIE_NAME !in cookies) return null
        val sent = cookies.split(';').map { it.trim() }
        return clearances.values.firstOrNull { (value, _) -> "$COOKIE_NAME=$value" in sent }?.second
    }

    companion object {
        const val COOKIE_NAME = "cf_clearance"
    }
}
