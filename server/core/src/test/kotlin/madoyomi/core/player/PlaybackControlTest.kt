package madoyomi.core.player

/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import madoyomi.core.error.ErrorCode
import madoyomi.core.error.MadoyomiException
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith
import kotlin.test.assertNull

/**
 * [PlaybackControl]: the app's controls as mpv IPC commands, every value checked first; and [PlayerWindowHost]: the
 * shell's video window from the environment, the window a launch gets, and mpv's log lines for a video output that
 * failed in it.
 */
class PlaybackControlTest {
    private fun bad(control: PlaybackControl): String {
        val e = assertFailsWith<MadoyomiException> { control.commands() }
        assertEquals(ErrorCode.BAD_REQUEST, e.code)
        return e.message.orEmpty()
    }

    @Test
    fun `each field is one command, in the order of the fields`() {
        assertEquals(
            listOf(
                listOf("set_property", "pause", true),
                listOf("seek", 83.5, "absolute"),
                listOf("seek", -10.0, "relative"),
                listOf("set_property", "volume", 64.0),
                listOf("set_property", "mute", false),
                listOf("set_property", "speed", 1.25),
                listOf("set_property", "sid", 2),
                listOf("set_property", "aid", 1),
                listOf("set_property", "sub-delay", -0.5),
                listOf("set_property", "chapter", 3),
                listOf("add", "chapter", -1),
            ),
            PlaybackControl(
                pause = true,
                seekTo = 83.5,
                seekBy = -10.0,
                volume = 64.0,
                mute = false,
                speed = 1.25,
                subtitleTrack = 2,
                audioTrack = 1,
                subtitleDelay = -0.5,
                chapter = 3,
                chapterStep = -1,
            ).commands(),
        )
        assertEquals(listOf(listOf("set_property", "sid", "no")), PlaybackControl(subtitlesOff = true).commands())
        assertEquals(listOf(listOf("seek", 85.0, "relative")), PlaybackControl(seekBy = 85.0).commands())
    }

    @Test
    fun `values out of range, or nothing at all, change nothing`() {
        bad(PlaybackControl())
        bad(PlaybackControl(subtitlesOff = false))
        bad(PlaybackControl(seekTo = -1.0))
        bad(PlaybackControl(seekTo = Double.NaN))
        bad(PlaybackControl(seekBy = 1e9))
        bad(PlaybackControl(volume = 131.0))
        bad(PlaybackControl(volume = -1.0))
        bad(PlaybackControl(speed = 0.1))
        bad(PlaybackControl(speed = 5.0))
        bad(PlaybackControl(subtitleTrack = 0))
        bad(PlaybackControl(subtitleTrack = 2, subtitlesOff = true))
        bad(PlaybackControl(audioTrack = -3))
        bad(PlaybackControl(subtitleDelay = 601.0))
        bad(PlaybackControl(chapter = -1))
        bad(PlaybackControl(chapterStep = 2))
        // a wrong value with right ones: nothing is sent
        assertEquals("volume: must be 0 to 130", bad(PlaybackControl(pause = true, volume = 200.0)))
    }

    @Test
    fun `the shell's video window is a positive decimal handle`() {
        assertEquals(132456L, PlayerWindowHost.parse("132456"))
        assertEquals(132456L, PlayerWindowHost.parse(" 132456 "))
        assertNull(PlayerWindowHost.parse(null))
        assertNull(PlayerWindowHost.parse(""))
        assertNull(PlayerWindowHost.parse("0"))
        assertNull(PlayerWindowHost.parse("-5"))
        assertNull(PlayerWindowHost.parse("0x1f"))
        assertNull(PlayerWindowHost.parse("12 34"))
        assertNull(PlayerWindowHost.parse("99999999999999999999999"))
    }

    @Test
    fun `a launch gets the settings' window, a separate one with the reason when there's no video window`() {
        assertEquals(LaunchWindow.Embedded(7), PlayerWindowHost.decide(PlayerWindow.APP, 7))
        assertEquals(LaunchWindow.Separate(PlayerWindowHost.NO_HOST), PlayerWindowHost.decide(PlayerWindow.APP, null))
        assertEquals(LaunchWindow.Separate(), PlayerWindowHost.decide(PlayerWindow.SEPARATE, 7))
        assertEquals(PlayerWindow.APP, LaunchWindow.Embedded(7).kind)
        assertEquals(PlayerWindow.SEPARATE, LaunchWindow.Separate("x").kind)
    }

    @Test
    fun `mpv's log tells a video output that failed in the app's window`() {
        assertEquals(
            true,
            PlayerWindowHost.videoOutputFailed(
                "[vo/gpu-next/d3d11] Failed to create swapchain\n[cplayer] Error opening/initializing the selected video_out (--vo) device.",
            ),
        )
        assertEquals(true, PlayerWindowHost.videoOutputFailed("[vo/gpu-next] Failed initializing any suitable GPU context!"))
        assertEquals(
            true,
            PlayerWindowHost.videoOutputFailed(
                "[vo/gpu-next/d3d11] Couldn't resize swapchain: The parameter is incorrect. (0x80070057)\n" +
                    "Error opening/initializing the VO window.",
            ),
        )
        assertEquals(false, PlayerWindowHost.videoOutputFailed("[ffmpeg] https: HTTP error 403 Forbidden"))
    }
}
