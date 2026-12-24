package madoyomi.api.graphql

/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import com.expediagroup.graphql.generator.annotations.GraphQLDescription
import madoyomi.core.webview.SiteCheck
import suwayomi.tachidesk.graphql.directives.RequireAuth

/** A site's Cloudflare check, passed by the user in a window of the app (madoyomi.core.webview.SiteCheck). */
class SiteCheckMutation {
    data class PassSiteCheckInput(
        val clientMutationId: String? = null,
        @GraphQLDescription("The URL of the error (details.url)")
        val url: String,
        @GraphQLDescription("The value of the cf_clearance cookie the check left")
        val value: String,
        val domain: String,
        val path: String,
        @GraphQLDescription("Epoch seconds; null for a session cookie")
        val expiresAt: Double? = null,
        @GraphQLDescription("The window's user agent, which the cookie is tied to")
        val userAgent: String,
    )

    data class PassSiteCheckPayload(
        val clientMutationId: String?,
        @GraphQLDescription("The domain whose requests now carry the cookie")
        val domain: String,
    )

    @RequireAuth
    @GraphQLDescription("Lets the extensions' requests to a site use the Cloudflare check the user passed in a window")
    fun passSiteCheck(input: PassSiteCheckInput): PassSiteCheckPayload =
        PassSiteCheckPayload(
            input.clientMutationId,
            SiteCheck.passed(input.url, input.value, input.domain, input.path, input.expiresAt, input.userAgent),
        )
}
