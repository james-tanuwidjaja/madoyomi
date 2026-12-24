package madoyomi.core.webview

/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import eu.kanade.tachiyomi.network.NetworkHelper
import madoyomi.core.error.ErrorCode
import madoyomi.core.error.MadoyomiException
import madoyomi.exthost.SiteClearances
import okhttp3.Cookie
import okhttp3.HttpUrl.Companion.toHttpUrlOrNull
import uy.kohesive.injekt.injectLazy

/**
 * "Open the site": the app shows the site in a window, the user passes its Cloudflare check there, and the check's cookie
 * comes here with the window's user agent. The extensions' requests to that site then use both ([SiteClearances]).
 */
object SiteCheck {
    private val network: NetworkHelper by injectLazy()

    /** [expiresAt] in epoch seconds, null for a session cookie. Returns the domain the cookie is for. */
    fun passed(
        url: String,
        value: String,
        domain: String,
        path: String,
        expiresAt: Double?,
        userAgent: String,
    ): String {
        val site = url.toHttpUrlOrNull() ?: throw refused("Not a web address")
        if (userAgent.isBlank() || userAgent.any { it !in ' '..'~' }) throw refused("Not a browser's user agent")
        val cookie =
            try {
                Cookie
                    .Builder()
                    .name(SiteClearances.COOKIE_NAME)
                    .value(value)
                    .domain(domain.removePrefix("."))
                    .path(path)
                    .secure()
                    .httpOnly()
                    .apply { expiresAt?.let { expiresAt((it * 1000).toLong()) } }
                    .build()
            } catch (e: IllegalArgumentException) {
                throw refused("Not a cookie: ${e.message}")
            }
        if (value.isEmpty() || value.any { it !in '!'..'~' || it == ';' || it == ',' }) throw refused("Not a cookie value")
        if (site.host != cookie.domain && !site.host.endsWith(".${cookie.domain}")) throw refused("The cookie isn't the site's")
        network.siteClearances.save(site, cookie, userAgent)
        return cookie.domain
    }

    private fun refused(message: String) = MadoyomiException(ErrorCode.BAD_REQUEST, message)
}
