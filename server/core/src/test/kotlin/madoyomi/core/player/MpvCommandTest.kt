package madoyomi.core.player

/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import madoyomi.core.anime.AnimeVideos.EpisodeVideo
import madoyomi.core.anime.AnimeVideos.VideoHeader
import madoyomi.core.anime.AnimeVideos.VideoTrack
import java.io.File
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith
import kotlin.test.assertFalse
import kotlin.test.assertTrue

/**
 * [MpvCommand]: the S4 header forms, subtitles and audio tracks, the source's `mpvArgs` with only
 * the allowed ones kept, and only our own values on the command line. The include file is read back with mpv's
 * fixed-length quoting (`name=%<bytes>%value`), so a value comes back exactly as the source gave it.
 */
class MpvCommandTest {
    private val options =
        MpvCommand.Options(
            title = "One Piece - Episode 1",
            startSeconds = null,
            pipeName = "madoyomi-mpv-test",
            configDir = File("C:/Madoyomi/player"),
            includeFile = File("C:/data/cache/player/test.conf"),
            windows = true,
        )

    private fun video(
        url: String = "https://cdn.example.org/ep1.m3u8",
        headers: List<Pair<String, String>> = emptyList(),
        subtitles: List<String> = emptyList(),
        audio: List<String> = emptyList(),
        mpvArgs: List<Pair<String, String>> = emptyList(),
        ownFiles: Boolean = false,
    ) = EpisodeVideo(
        index = 0,
        videoTitle = "1080p",
        videoUrl = url,
        videoPageUrl = "",
        resolution = 1080,
        bitrate = null,
        headers = headers.map { VideoHeader(it.first, it.second) },
        preferred = false,
        initialized = true,
        subtitleTracks = subtitles.map { VideoTrack(it, "English") },
        audioTracks = audio.map { VideoTrack(it, "Japanese") },
        timestamps = emptyList(),
        mpvArgs = mpvArgs.map { VideoHeader(it.first, it.second) },
        ownFiles = ownFiles,
    )

    /** The include file's options, decoded as mpv decodes `%n%` (n = the value's length in UTF-8 bytes). */
    private fun decode(include: String): List<Pair<String, String>> {
        val bytes = include.toByteArray(Charsets.UTF_8)
        val out = mutableListOf<Pair<String, String>>()
        var i = 0
        while (i < bytes.size) {
            val lineEnd = (i until bytes.size).firstOrNull { bytes[it] == '\n'.code.toByte() } ?: bytes.size
            if (bytes[i] == '#'.code.toByte()) {
                i = lineEnd + 1
                continue
            }
            val eq = (i until lineEnd).first { bytes[it] == '='.code.toByte() }
            val name = String(bytes, i, eq - i, Charsets.UTF_8)
            assertEquals('%'.code.toByte(), bytes[eq + 1], "fixed-length quoting for $name")
            val close = (eq + 2 until bytes.size).first { bytes[it] == '%'.code.toByte() }
            val length = String(bytes, eq + 2, close - eq - 2, Charsets.US_ASCII).toInt()
            val value = String(bytes, close + 1, length, Charsets.UTF_8)
            assertEquals('\n'.code.toByte(), bytes[close + 1 + length], "a line ends after the value of $name")
            out += name to value
            i = close + 2 + length
        }
        return out
    }

    @Test
    fun `headers take S4's forms, every value arrives verbatim, quotes and commas included`() {
        val built =
            MpvCommand.build(
                video(
                    headers =
                        listOf(
                            "User-Agent" to "Mozilla/5.0 (Windows NT 10.0; Win64; x64)",
                            "referer" to "https://animegg.org/",
                            "sec-ch-ua" to "\"Chromium\";v=\"130\", \"Not?A_Brand\";v=\"99\"",
                            "X-Test" to "a,b;c",
                            "Origin" to "https://例え.jp",
                        ),
                ),
                options,
            )

        assertEquals(
            listOf(
                "force-media-title" to "One Piece - Episode 1",
                "user-agent" to "Mozilla/5.0 (Windows NT 10.0; Win64; x64)",
                "referrer" to "https://animegg.org/",
                "http-header-fields-append" to "sec-ch-ua: \"Chromium\";v=\"130\", \"Not?A_Brand\";v=\"99\"",
                "http-header-fields-append" to "X-Test: a,b;c",
                "http-header-fields-append" to "Origin: https://例え.jp",
            ),
            decode(built.include),
        )
        // the length counts UTF-8 bytes: "Origin: https://例え.jp" is 19 ASCII characters and two 3-byte ones
        assertTrue("http-header-fields-append=%25%Origin: https://例え.jp\n" in built.include)
        assertEquals(emptyList(), built.dropped)
        // nothing from the source is on the command line
        assertFalse(built.args.any { "Chromium" in it || "animegg" in it || "Mozilla" in it })
    }

    @Test
    fun `a header with an invalid name or a line break is left out`() {
        val built =
            MpvCommand.build(
                video(headers = listOf("Bad Name" to "x", "X-Split" to "a\r\n--script=evil.lua", "Cookie" to "a=1")),
                options,
            )
        assertEquals(listOf("http-header-fields-append" to "Cookie: a=1"), decode(built.include).drop(1))
        assertEquals(listOf("header with an invalid name", "header X-Split: line break in the value"), built.dropped)
    }

    @Test
    fun `subtitle and audio tracks are kept for IPC with their labels, not put in the include file`() {
        val built =
            MpvCommand.build(
                video(
                    subtitles = listOf("https://subs/en,1.vtt", "https://subs/ep 1.ass", " "),
                    audio = listOf("https://audio/ja.m4a"),
                ),
                options,
            )
        assertEquals(listOf("force-media-title"), decode(built.include).map { it.first })
        assertEquals(
            listOf(
                MpvCommand.Track(MpvCommand.Track.Kind.SUBTITLE, "https://subs/en,1.vtt", "English"),
                MpvCommand.Track(MpvCommand.Track.Kind.SUBTITLE, "https://subs/ep 1.ass", "English"),
                MpvCommand.Track(MpvCommand.Track.Kind.AUDIO, "https://audio/ja.m4a", "Japanese"),
            ),
            built.tracks,
        )
        assertEquals(listOf("sub-add", "https://subs/en,1.vtt", "select", "English"), built.tracks[0].command(select = true))
        assertEquals(listOf("audio-add", "https://audio/ja.m4a", "auto", "Japanese"), built.tracks[2].command(select = false))
        assertEquals(
            listOf("sub-add", "u", "auto", "Subtitles"),
            MpvCommand.Track(MpvCommand.Track.Kind.SUBTITLE, "u", " ").command(select = false),
        )
        assertEquals(listOf("subtitle track English: no usable URL"), built.dropped)
    }

    private val notWeb =
        listOf(
            "C:\\Videos\\ep 1.mkv",
            "\\\\server\\share\\ep 1.mkv",
            "//server/share/ep 1.mkv",
            "file:///C:/Videos/ep%201.mkv",
            "av://lavfi:testsrc",
            "edl://a.mkv",
            "memory://x",
            "data:text/vtt,x",
            "https:/one-slash",
            "https:///no-host",
            "xhttps://cdn.example.org/a",
            "-",
        )

    @Test
    fun `a source's video must be a web address`() {
        for (url in notWeb) {
            assertFailsWith<IllegalArgumentException>(url) { MpvCommand.build(video(url = url), options) }
        }
        for (url in listOf("http://127.0.0.1:8080/a.m3u8", "HTTPS://cdn.example.org/a.mp4", " https://cdn.example.org/a ")) {
            assertEquals(url.trim(), MpvCommand.build(video(url = url), options).args.last())
        }
    }

    @Test
    fun `a source's track that isn't a web address is left out, and the video still plays`() {
        for (url in notWeb) {
            val built = MpvCommand.build(video(subtitles = listOf(url, "https://subs/en.vtt"), audio = listOf(url)), options)
            assertEquals(listOf("https://subs/en.vtt"), built.tracks.map { it.url }, url)
            assertEquals(
                listOf("subtitle track English: not a web address", "audio track Japanese: not a web address"),
                built.dropped,
                url,
            )
        }
    }

    @Test
    fun `the files Madoyomi found itself play by their paths, tracks included`() {
        val path = "C:\\Videos\\ep 1.mkv"
        val built =
            MpvCommand.build(
                video(url = path, subtitles = listOf("C:\\Videos\\ep 1.ass"), audio = listOf("C:\\Videos\\ep 1.m4a"), ownFiles = true),
                options,
            )
        assertEquals(path, built.args.last())
        assertEquals(listOf("C:\\Videos\\ep 1.ass", "C:\\Videos\\ep 1.m4a"), built.tracks.map { it.url })
        assertEquals(emptyList(), built.dropped)
    }

    @Test
    fun `the source's mpvArgs are applied when they are on the list, and left out otherwise`() {
        val built =
            MpvCommand.build(
                video(
                    mpvArgs =
                        listOf(
                            "demuxer-max-bytes" to "50M",
                            "--cache" to "yes",
                            "sub-ass-override" to "force",
                            "input-ipc-server" to "x",
                            "scripts-append" to "x",
                            "--config-dir" to "x",
                            "stream-dump" to "x",
                            "vo-image-outdir" to "x",
                            "ao-pcm-file" to "x",
                            "an-option-of-a-later-mpv" to "x",
                            "Not An Option" to "x",
                            "cache-secs" to "1\n2",
                        ),
                ),
                options,
            )
        assertEquals(
            listOf("demuxer-max-bytes" to "50M", "cache" to "yes", "sub-ass-override" to "force"),
            decode(built.include).drop(1),
        )
        assertEquals(
            listOf(
                "mpv option input-ipc-server (not allowed)",
                "mpv option scripts-append (not allowed)",
                "mpv option config-dir (not allowed)",
                "mpv option stream-dump (not allowed)",
                "mpv option vo-image-outdir (not allowed)",
                "mpv option ao-pcm-file (not allowed)",
                "mpv option an-option-of-a-later-mpv (not allowed)",
                "mpv option with an invalid name",
                "mpv option cache-secs: line break in the value",
            ),
            built.dropped,
        )
    }

    @Test
    fun `the demuxer options a source may pass on are a list too`() {
        val kept =
            listOf(
                "demuxer-lavf-o" to "force_mpegts=1",
                "demuxer-lavf-o" to "force_mpegts=1,extension_picky=0",
                "demuxer-lavf-o-append" to "seg_max_retry=3",
            )
        val built = MpvCommand.build(video(mpvArgs = kept), options)
        assertEquals(kept, decode(built.include).drop(1))
        assertEquals(emptyList(), built.dropped)

        for (value in listOf(
            "protocol_whitelist=x",
            "force_mpegts=1,protocol_whitelist=x",
            "force_mpegts=\"1,protocol_whitelist=x\"",
            "",
        )) {
            val other = MpvCommand.build(video(mpvArgs = listOf("demuxer-lavf-o" to value)), options)
            assertEquals(emptyList(), decode(other.include).drop(1), value)
            assertEquals(listOf("mpv option demuxer-lavf-o: a value that isn't allowed"), other.dropped, value)
        }
    }

    @Test
    fun `the command line has only Madoyomi's values, ytdl off, and the URL after --`() {
        val built = MpvCommand.build(video(url = " https://cdn.example.org/a\"b.m3u8?x=1 "), options.copy(startSeconds = 83.5))
        assertEquals(
            listOf(
                "--config-dir=${File("C:/Madoyomi/player").absolutePath}",
                "--include=${File("C:/data/cache/player/test.conf").absolutePath}",
                """--input-ipc-server=\\.\pipe\madoyomi-mpv-test""",
                "--ytdl=no",
                "--idle=no",
                "--force-window=immediate",
                "--msg-level=all=warn",
                "--start=83.5",
                "--",
                "https://cdn.example.org/a%22b.m3u8?x=1",
            ),
            built.args,
        )
    }

    @Test
    fun `in the app's window - mpv draws into the shell's window, without controls or keys of its own, after the include`() {
        val built =
            MpvCommand.build(
                video(mpvArgs = listOf("osc" to "yes", "wid" to "1", "wid-append" to "2", "input-default-bindings" to "yes")),
                options.copy(window = LaunchWindow.Embedded(132_456), startSeconds = 10.0),
            )
        assertEquals(
            listOf(
                "--config-dir=${File("C:/Madoyomi/player").absolutePath}",
                "--include=${File("C:/data/cache/player/test.conf").absolutePath}",
                """--input-ipc-server=\\.\pipe\madoyomi-mpv-test""",
                "--ytdl=no",
                "--idle=no",
                "--force-window=immediate",
                "--msg-level=all=warn",
                "--wid=132456",
                "--osc=no",
                "--input-default-bindings=no",
                "--input-vo-keyboard=no",
                "--input-cursor=no",
                "--cursor-autohide=no",
                "--start=10",
                "--",
                "https://cdn.example.org/ep1.m3u8",
            ),
            built.args,
        )
        // the controls, the bindings and the window are never the source's to set
        assertEquals(emptyList(), decode(built.include).drop(1))
        assertEquals(
            listOf("osc", "wid", "wid-append", "input-default-bindings").map { "mpv option $it (not allowed)" },
            built.dropped,
        )
    }

    @Test
    fun `in a separate window the command line is the one it always was, and wid stays ours`() {
        val separate = MpvCommand.build(video(mpvArgs = listOf("wid" to "99")), options.copy(window = LaunchWindow.Separate("why")))
        val default = MpvCommand.build(video(mpvArgs = listOf("wid" to "99")), options)
        assertEquals(default.args, separate.args)
        assertFalse(separate.args.any { it.startsWith("--wid") || it.startsWith("--osc") || (it.startsWith("--input-") && "ipc" !in it) })
        assertEquals(listOf("mpv option wid (not allowed)"), separate.dropped)
    }

    @Test
    fun `the remembered volume, and a moved session's speed and subtitle delay, are Madoyomi's own options`() {
        val plain = MpvCommand.build(video(), options)
        assertFalse(plain.args.any { it.startsWith("--volume") || it.startsWith("--speed") || it.startsWith("--sub-delay") })
        val built =
            MpvCommand.build(video(), options.copy(volume = 64, speed = 1.5, subtitleDelay = -0.25, startSeconds = 5.0))
        assertEquals(
            listOf("--volume=64", "--speed=1.5", "--sub-delay=-0.25", "--start=5", "--"),
            built.args.dropWhile { !it.startsWith("--volume") }.dropLast(1),
        )
        assertTrue("--volume=130" in MpvCommand.build(video(), options.copy(volume = 500)).args)
        assertFalse(MpvCommand.build(video(), options.copy(speed = 1.0, subtitleDelay = 0.0)).args.any { it.startsWith("--speed") })
    }

    @Test
    fun `no start time starts at the beginning, and whole seconds have no decimals`() {
        assertFalse(MpvCommand.build(video(), options).args.any { it.startsWith("--start") })
        assertFalse(MpvCommand.build(video(), options.copy(startSeconds = 0.0)).args.any { it.startsWith("--start") })
        assertTrue("--start=600" in MpvCommand.build(video(), options.copy(startSeconds = 600.0)).args)
        assertTrue("--start=1.25" in MpvCommand.build(video(), options.copy(startSeconds = 1.2500001)).args)
    }

    @Test
    fun `a URL that is empty or has a line break can't be played`() {
        assertFailsWith<IllegalArgumentException> { MpvCommand.build(video(url = "  "), options) }
        assertFailsWith<IllegalArgumentException> { MpvCommand.build(video(url = "https://a/b\n--script=x"), options) }
    }

    @Test
    fun `the pipe is a Windows named pipe`() {
        assertEquals("""\\.\pipe\madoyomi-mpv-1""", MpvCommand.pipePath("madoyomi-mpv-1", windows = true))
        assertEquals("/tmp/madoyomi-mpv-1.sock", MpvCommand.pipePath("madoyomi-mpv-1", windows = false))
    }
}
