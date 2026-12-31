package madoyomi.core.repo

/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import java.net.URI

/**
 * A repo over plain http: whoever is on the way (a Wi-Fi network, a provider) can change what it sends. The user is told
 * and decides; https repos and ones on this PC (localhost) need no question.
 */
object PlainHttp {
    fun isPlain(url: String?): Boolean {
        val uri = url?.let { runCatching { URI(it.trim()) }.getOrNull() } ?: return false
        return uri.scheme.equals("http", ignoreCase = true) && !isThisPc(uri.host)
    }

    /** The same address over https, without http's default port. */
    fun toHttps(url: String): String {
        val rest = url.trim().substring("http".length)
        val authority = rest.removePrefix("://").substringBefore('/')
        return "https://" + authority.removeSuffix(":80") + rest.removePrefix("://").substring(authority.length)
    }

    fun isThisPc(host: String?): Boolean =
        host != null && (host.equals("localhost", ignoreCase = true) || LOOPBACK.matches(host) || host == "[::1]" || host == "::1")

    private val LOOPBACK = Regex("^127\\.\\d{1,3}\\.\\d{1,3}\\.\\d{1,3}$")
}
