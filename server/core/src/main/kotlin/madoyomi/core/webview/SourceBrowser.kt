package madoyomi.core.webview

/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import com.expediagroup.graphql.generator.annotations.GraphQLDescription
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import madoyomi.core.error.ErrorCode
import madoyomi.core.error.MadoyomiException
import suwayomi.tachidesk.server.serverConfig
import suwayomi.tachidesk.server.util.CEFManager

enum class SourceBrowserState {
    /** Not wanted: nothing is downloaded, and a source that needs it fails with `BROWSER_NEEDED`. */
    OFF,

    /** Being downloaded and unpacked. */
    DOWNLOADING,

    /** On the disk; it starts when a source first needs it. */
    READY,

    /** The download or the start failed ([SourceBrowserStatus.error]). */
    FAILED,
}

@GraphQLDescription("The hidden browser (Chromium) some sources load their pages with")
data class SourceBrowserStatus(
    val state: SourceBrowserState,
    @GraphQLDescription("How much is downloaded, 0 to 100; null when not downloading, or not known yet")
    val percent: Int? = null,
    @GraphQLDescription("Why it failed, when it did")
    val error: String? = null,
)

/**
 * The hidden browser behind Android's `WebView` (upstream's KCEF, [CEFManager]): some extensions run a site's scripts
 * in it. It is a large download, so it is off until the user asks for it, on the error of a source that needs it or in
 * Settings. The choice is upstream's `server.kcefEnabled` setting; [CEFManager] does the work and reports it here.
 */
object SourceBrowser {
    private val current = MutableStateFlow(SourceBrowserStatus(SourceBrowserState.OFF))

    val status: StateFlow<SourceBrowserStatus> = current.asStateFlow()

    private val wanted get() = serverConfig.kcefEnabled.value

    /** Turns the browser on (downloading it if needed, again after a failure) or off. Returns at once. */
    fun setEnabled(enabled: Boolean): SourceBrowserStatus {
        if (!enabled) {
            serverConfig.kcefEnabled.value = false
            current.value = SourceBrowserStatus(SourceBrowserState.OFF)
        } else if (!wanted) {
            current.value = SourceBrowserStatus(SourceBrowserState.DOWNLOADING)
            // CEFManager follows the setting
            serverConfig.kcefEnabled.value = true
        } else if (status.value.state == SourceBrowserState.FAILED) {
            current.value = SourceBrowserStatus(SourceBrowserState.DOWNLOADING)
            CEFManager.prepare()
        }
        return status.value
    }

    /** The error a source gets while the browser is off. */
    fun offError() = MadoyomiException(ErrorCode.BROWSER_NEEDED, "The hidden browser is off")

    /** Reports the download; false when the user turned the browser off meanwhile, so the download can stop. */
    fun downloading(percent: Int?): Boolean {
        if (!wanted) return false
        current.value = SourceBrowserStatus(SourceBrowserState.DOWNLOADING, percent)
        return true
    }

    fun ready() = report(SourceBrowserStatus(SourceBrowserState.READY))

    /** Reports a failure and returns the error a source gets for it. */
    fun failed(cause: Throwable): MadoyomiException {
        if (!wanted) return offError()
        val message = cause.message ?: cause.javaClass.simpleName
        report(SourceBrowserStatus(SourceBrowserState.FAILED, error = message))
        return MadoyomiException(ErrorCode.BROWSER_NEEDED, "The hidden browser couldn't be set up: $message", cause = cause)
    }

    fun off() = current.update { if (wanted) it else SourceBrowserStatus(SourceBrowserState.OFF) }

    // a report that arrives after the user turned the browser off doesn't count
    private fun report(status: SourceBrowserStatus) {
        current.value = if (wanted) status else SourceBrowserStatus(SourceBrowserState.OFF)
    }
}
