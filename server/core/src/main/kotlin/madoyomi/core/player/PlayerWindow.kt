package madoyomi.core.player

/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import kotlinx.serialization.Serializable

/** Where episodes play (Settings → Player): in the Madoyomi window, or in mpv's own window. */
@Serializable
enum class PlayerWindow { APP, SEPARATE }

/**
 * The window a session's mpv gets ([PlayerWindowHost.decide]): drawn into the shell's video window ([Embedded], mpv's
 * `--wid`), or in a window of its own ([Separate]; [Separate.fallback] says why when the settings asked for the app's
 * window).
 */
sealed interface LaunchWindow {
    val kind: PlayerWindow

    data class Embedded(
        /** The shell's video window (an HWND). */
        val wid: Long,
    ) : LaunchWindow {
        override val kind get() = PlayerWindow.APP
    }

    data class Separate(
        /** Why the episode doesn't play in the app's window although the settings ask for it; null when they don't. */
        val fallback: String? = null,
    ) : LaunchWindow {
        override val kind get() = PlayerWindow.SEPARATE
    }
}

/**
 * The shell's video window: a child window of the app's main window that the Tauri shell creates at startup, below
 * its webview, and passes to the backend as `MADOYOMI_VIDEO_WID` (a decimal HWND). It lives as long as the app's
 * window, so a backend the shell restarts gets the same one. Without it (the backend run on its own, a shell that
 * couldn't create it, not Windows) episodes play in a separate window.
 */
object PlayerWindowHost {
    const val ENV = "MADOYOMI_VIDEO_WID"

    const val NO_HOST =
        "Madoyomi's window can't show video here, so the episode plays in a separate mpv window."

    const val NOT_SHOWN =
        "mpv couldn't show the video inside the Madoyomi window, so the episode plays in a separate mpv window."

    /** Tests: another source than the environment. */
    @Volatile
    var reader: () -> String? = { System.getenv(ENV) }

    /** The handle, if the shell gave a usable one. */
    fun handle(): Long? = parse(reader())

    /** A positive decimal number, else null. */
    fun parse(value: String?): Long? =
        value
            ?.trim()
            ?.takeIf { it.isNotEmpty() && it.all(Char::isDigit) && it.length <= 19 }
            ?.toLongOrNull()
            ?.takeIf { it > 0 }

    /** The window for a launch: the settings' choice, a separate window when there's no video window. */
    fun decide(
        wanted: PlayerWindow,
        handle: Long?,
    ): LaunchWindow =
        when {
            wanted == PlayerWindow.SEPARATE -> LaunchWindow.Separate()
            handle == null -> LaunchWindow.Separate(NO_HOST)
            else -> LaunchWindow.Embedded(handle)
        }

    /**
     * Lines in mpv's log that mean it couldn't open its video output in the app's window (a GPU context that won't
     * start in a child window); an embedded session that fails early with one plays again in a separate window.
     */
    private val VO_FAILURES =
        listOf(
            "Error opening/initializing the selected video_out",
            // its window: a swapchain that can't take the window's size (found live, mpv 0.41)
            "Error opening/initializing the VO window",
            "Couldn't resize swapchain",
            "Failed initializing any suitable GPU context",
            "Video output gpu-next not available",
            "Video output gpu not available",
        )

    fun videoOutputFailed(log: String): Boolean = VO_FAILURES.any { it in log }
}
