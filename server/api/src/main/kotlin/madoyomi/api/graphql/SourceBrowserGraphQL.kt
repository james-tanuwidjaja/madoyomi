package madoyomi.api.graphql

/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import com.expediagroup.graphql.generator.annotations.GraphQLDescription
import madoyomi.core.webview.SourceBrowser
import madoyomi.core.webview.SourceBrowserStatus
import suwayomi.tachidesk.graphql.directives.RequireAuth

/** The hidden browser some sources need (madoyomi.core.webview.SourceBrowser). */
class SourceBrowserQuery {
    @RequireAuth
    @GraphQLDescription("Whether the hidden browser some sources need is there, or how far its download is")
    fun sourceBrowser(): SourceBrowserStatus = SourceBrowser.status.value
}

class SourceBrowserMutation {
    data class SetSourceBrowserInput(
        val clientMutationId: String? = null,
        @GraphQLDescription("true downloads it when it isn't there (again after a failure); false turns it off and frees its disk space")
        val enabled: Boolean,
    )

    data class SetSourceBrowserPayload(
        val clientMutationId: String?,
        val browser: SourceBrowserStatus,
    )

    @RequireAuth
    @GraphQLDescription("Turns the hidden browser on or off and answers at once; sourceBrowser says how the download goes")
    fun setSourceBrowser(input: SetSourceBrowserInput): SetSourceBrowserPayload =
        SetSourceBrowserPayload(input.clientMutationId, SourceBrowser.setEnabled(input.enabled))
}
