package madoyomi.core.player

/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import madoyomi.core.error.ErrorCode
import madoyomi.core.error.MadoyomiException
import java.io.File
import java.nio.file.Files
import kotlin.test.AfterTest
import kotlin.test.BeforeTest
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith
import kotlin.test.assertFalse
import kotlin.test.assertTrue

/** The player settings' file: defaults, changes, validation, and a file edited by hand. */
class PlayerSettingsTest {
    private val dir: File = Files.createTempDirectory("player-settings").toFile()
    private val file = File(dir, PlayerSettingsStore.FILE_NAME)

    @BeforeTest
    fun useScratchFile() {
        PlayerSettingsStore.fileOverride = file
        PlayerSettingsStore.reload()
    }

    @AfterTest
    fun cleanUp() {
        PlayerSettingsStore.existingInstall = false
        PlayerSettingsStore.fileOverride = null
        PlayerSettingsStore.reload()
        dir.deleteRecursively()
    }

    @Test
    fun `without a file the defaults - 85 percent, the source's order and tracks, no mpv path`() {
        assertEquals(PlayerSettings(), PlayerSettingsStore.current())
        assertEquals(0.85, PlayerSettingsStore.current().watchedThreshold)
        assertFalse(PlayerSettings().sortsVideos)
        assertEquals(PlayerWindow.APP, PlayerSettingsStore.current().window)
        assertEquals(100, PlayerSettingsStore.current().volume)
    }

    @Test
    fun `a new data dir plays in the app's window, one from 0_1_x in a separate window, decided once and written`() {
        // new install: no file
        PlayerSettingsStore.existingInstall = false
        PlayerSettingsStore.reload()
        assertEquals(PlayerWindow.APP, PlayerSettingsStore.current().window)
        assertTrue("\"window\": \"APP\"" in file.readText())
        // the next start sees a database, but the file says it already
        PlayerSettingsStore.existingInstall = true
        PlayerSettingsStore.reload()
        assertEquals(PlayerWindow.APP, PlayerSettingsStore.current().window)

        // an update from 0.1.x: a file without window, and a database from before
        file.writeText("""{"watchedThreshold": 0.9, "mpvPath": "C:/mpv/mpv.exe"}""")
        PlayerSettingsStore.reload()
        assertEquals(
            PlayerSettings(watchedThreshold = 0.9, mpvPath = "C:/mpv/mpv.exe", window = PlayerWindow.SEPARATE),
            PlayerSettingsStore.current(),
        )
        assertTrue("\"window\": \"SEPARATE\"" in file.readText())
        assertTrue("\"mpvPath\": \"C:/mpv/mpv.exe\"" in file.readText())

        // an update from 0.1.x that never changed a player setting
        file.delete()
        PlayerSettingsStore.reload()
        assertEquals(PlayerWindow.SEPARATE, PlayerSettingsStore.current().window)

        // the user's choice stays
        PlayerSettingsStore.update(PlayerSettings.Patch(window = PlayerWindow.APP))
        PlayerSettingsStore.reload()
        assertEquals(PlayerWindow.APP, PlayerSettingsStore.current().window)
    }

    @Test
    fun `the volume is 0 to 130, and one edited out of range is the default`() {
        assertEquals(64, PlayerSettingsStore.update(PlayerSettings.Patch(volume = 64)).volume)
        assertEquals(130, PlayerSettingsStore.update(PlayerSettings.Patch(volume = 130)).volume)
        assertEquals(0, PlayerSettingsStore.update(PlayerSettings.Patch(volume = 0)).volume)
        val e = assertFailsWith<MadoyomiException> { PlayerSettingsStore.update(PlayerSettings.Patch(volume = 131)) }
        assertEquals(ErrorCode.BAD_REQUEST, e.code)
        assertEquals(0, PlayerSettingsStore.current().volume)
        file.writeText("""{"window": "APP", "volume": -5}""")
        PlayerSettingsStore.reload()
        assertEquals(100, PlayerSettingsStore.current().volume)
    }

    @Test
    fun `a change is written and read back, and the fields not given stay`() {
        PlayerSettingsStore.update(PlayerSettings.Patch(watchedThreshold = 0.9, preferredQuality = QualityPreference.P720))
        val after =
            PlayerSettingsStore.update(
                PlayerSettings.Patch(preferredServer = "  VidStreaming ", subtitleLanguage = "OFF", mpvPath = "\"C:\\mpv\\mpv.exe\""),
            )
        val expected =
            PlayerSettings(
                watchedThreshold = 0.9,
                preferredQuality = QualityPreference.P720,
                preferredServer = "VidStreaming",
                subtitleLanguage = "off",
                mpvPath = "C:\\mpv\\mpv.exe",
            )
        assertEquals(expected, after)
        assertTrue(file.readText().contains("\"preferredQuality\": \"P720\""), file.readText())
        assertFalse(File(dir, "${file.name}.tmp").exists())

        PlayerSettingsStore.reload()
        assertEquals(expected, PlayerSettingsStore.current())
        assertTrue(expected.sortsVideos)
    }

    @Test
    fun `the threshold is 50 to 95 percent, rounded to a step of 5`() {
        assertEquals(0.85, PlayerSettingsStore.update(PlayerSettings.Patch(watchedThreshold = 0.86)).watchedThreshold)
        assertEquals(0.5, PlayerSettingsStore.update(PlayerSettings.Patch(watchedThreshold = 0.5)).watchedThreshold)
        assertEquals(0.95, PlayerSettingsStore.update(PlayerSettings.Patch(watchedThreshold = 0.95)).watchedThreshold)
        listOf(0.45, 0.96, 1.0, Double.NaN).forEach { v ->
            val e = assertFailsWith<MadoyomiException> { PlayerSettingsStore.update(PlayerSettings.Patch(watchedThreshold = v)) }
            assertEquals(ErrorCode.BAD_REQUEST, e.code)
            assertEquals("watchedThreshold", e.details["field"])
        }
        assertEquals(0.95, PlayerSettingsStore.current().watchedThreshold)
    }

    @Test
    fun `a wrong field changes nothing, not even the right ones given with it`() {
        val e =
            assertFailsWith<MadoyomiException> {
                PlayerSettingsStore.update(PlayerSettings.Patch(watchedThreshold = 0.6, audioLanguage = "xx"))
            }
        assertEquals("audioLanguage", e.details["field"])
        assertFailsWith<MadoyomiException> { PlayerSettingsStore.update(PlayerSettings.Patch(audioLanguage = "off")) }
        assertFailsWith<MadoyomiException> { PlayerSettingsStore.update(PlayerSettings.Patch(preferredServer = "a\nb")) }
        assertFailsWith<MadoyomiException> { PlayerSettingsStore.update(PlayerSettings.Patch(mpvPath = "C:\\mpv\r\n.exe")) }
        assertFailsWith<MadoyomiException> { PlayerSettingsStore.update(PlayerSettings.Patch(preferredServer = "x".repeat(101))) }
        assertEquals(PlayerSettings(), PlayerSettingsStore.current())
        // only the window decided for a new data dir was written
        assertFalse("0.6" in file.readText() || "xx" in file.readText())
    }

    @Test
    fun `a file edited by hand - unknown keys ignored, wrong values the defaults, unreadable the defaults`() {
        file.writeText(
            """{"watchedThreshold": 2.0, "preferredQuality": "P9999", "preferredServer": "Filemoon", "audioLanguage": "ja",
               "subtitleLanguage": "klingon", "somethingNew": true}""",
        )
        PlayerSettingsStore.reload()
        assertEquals(PlayerSettings(preferredServer = "Filemoon", audioLanguage = "ja"), PlayerSettingsStore.current())

        file.writeText("{not json")
        PlayerSettingsStore.reload()
        assertEquals(PlayerSettings(), PlayerSettingsStore.current())
        // the next change replaces it
        PlayerSettingsStore.update(PlayerSettings.Patch(audioLanguage = "en"))
        PlayerSettingsStore.reload()
        assertEquals("en", PlayerSettingsStore.current().audioLanguage)
    }
}
