package madoyomi.core.player

/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import madoyomi.core.anime.AnimeVideos.EpisodeVideo
import madoyomi.core.anime.AnimeVideos.isWebUrl
import java.io.File
import java.util.Locale

/**
 * The mpv command line for one video (with the early mpv spike's findings).
 *
 * Everything that comes from the source (headers, the title, subtitle and audio URLs, the video's own `mpvArgs`) goes
 * into a per-session config file that mpv reads with `--include`, written with mpv's fixed-length quoting
 * (`option=%<bytes>%value`), so any character arrives verbatim. Only our own values are on the command line: the
 * config dir, the include file, the IPC pipe, the start time, the volume, the window and the URL after `--`. The reasons:
 * - Java's `ProcessBuilder` on Windows doesn't escape a `"` inside an argument, so a header value such as
 *   `sec-ch-ua: "Chromium";v="130"` would be cut, and a crafted one could add options;
 * - other processes can read a process's command line, and headers may carry cookies.
 *
 * Headers (S4): `User-Agent` → `user-agent`, `Referer` → `referrer`, every other header one
 * `http-header-fields-append=Name: value` (never the comma-joined `http-header-fields`, which splits values on `,`).
 * Subtitles and audio tracks are not in the file: the session adds them over IPC with their labels ([Track]).
 * `--ytdl=no` always: otherwise mpv's ytdl hook retries a failed URL through yt-dlp with a browser User-Agent.
 *
 * mpv opens much more than web addresses (files, network shares, devices), so a source's video and
 * tracks must be `http` or `https`; only the files Madoyomi found itself ([EpisodeVideo.ownFiles]) are played by path.
 *
 * A header with an invalid name or a line break, and an `mpvArgs` option that isn't one of [ALLOWED_OPTIONS] (what a
 * source needs for its stream, its subtitles or the picture) are left out and listed in [Built.dropped].
 *
 * The window ([Options.window]): in a window of its own the command line is the one Madoyomi always had; in the app's
 * window ([LaunchWindow.Embedded]) mpv draws into the shell's video window (`--wid`) as a picture only: no on-screen
 * controller, no key or mouse bindings of its own (the app draws the controls and drives mpv over IPC). None of these
 * is an option a source may set, and they come after the include file, so they win in any case.
 */
object MpvCommand {
    data class Options(
        val title: String,
        /** Where to start, in seconds (`--start`); null or ≤ 0 starts at the beginning. */
        val startSeconds: Double?,
        /** The IPC pipe's name; the path is [pipePath]. */
        val pipeName: String,
        /** mpv's config dir (`player/` in dev, the bundled one in release, else one in the data dir). */
        val configDir: File,
        /** Where the session's config file ([Built.include]) is written. */
        val includeFile: File,
        val windows: Boolean = MpvLocator.isWindows,
        val window: LaunchWindow = LaunchWindow.Separate(),
        /** mpv's volume (the player settings'); 100, mpv's own, isn't written. */
        val volume: Int = PlayerSettings.DEFAULT_VOLUME,
        /** A session moved to the other window keeps its speed and subtitle delay; null leaves mpv's own. */
        val speed: Double? = null,
        val subtitleDelay: Double? = null,
    )

    data class Built(
        /** The arguments after the executable. */
        val args: List<String>,
        /** The content of [Options.includeFile]. */
        val include: String,
        /** What was left out, and why (for the log). */
        val dropped: List<String>,
        /** The external subtitle and audio tracks, added over IPC once the file is loaded ([Track.command]). */
        val tracks: List<Track> = emptyList(),
    )

    /**
     * An external subtitle or audio track. It is added over IPC (`sub-add`/`audio-add` with the source's label as its
     * title) rather than with `sub-files-append`/`audio-files-append`, which can't name a track: mpv would show the
     * URL's file name. The first subtitle track is selected (as mpv selects a single `--sub-file`), and the first
     * audio track when the file has no audio of its own.
     */
    data class Track(
        val kind: Kind,
        val url: String,
        val title: String,
    ) {
        enum class Kind { SUBTITLE, AUDIO }

        /** The IPC command; [select] selects the track as it is added. */
        fun command(select: Boolean): List<String> =
            listOf(
                if (kind == Kind.SUBTITLE) "sub-add" else "audio-add",
                url,
                if (select) "select" else "auto",
                title.ifBlank { if (kind == Kind.SUBTITLE) "Subtitles" else "Audio" },
            )
    }

    fun pipePath(
        name: String,
        windows: Boolean = MpvLocator.isWindows,
    ): String = if (windows) """\\.\pipe\$name""" else "/tmp/$name.sock"

    fun build(
        video: EpisodeVideo,
        options: Options,
    ): Built {
        val url = playableUrl(video.videoUrl, video.ownFiles)
        val dropped = mutableListOf<String>()
        val include = StringBuilder("# Madoyomi playback session: generated, deleted when mpv exits\n")

        fun option(
            name: String,
            value: String,
        ) {
            include
                .append(name)
                .append("=%")
                .append(value.toByteArray(Charsets.UTF_8).size)
                .append('%')
                .append(value)
                .append('\n')
        }

        if (options.title.isNotBlank() && !hasLineBreak(options.title)) option("force-media-title", options.title)
        for (header in video.headers) {
            val name = header.name.trim()
            val value = header.value.trim()
            when {
                !HEADER_NAME.matches(name) -> dropped += "header with an invalid name"
                hasLineBreak(value) -> dropped += "header $name: line break in the value"
                name.equals("User-Agent", ignoreCase = true) -> option("user-agent", value)
                name.equals("Referer", ignoreCase = true) -> option("referrer", value)
                else -> option("http-header-fields-append", "$name: $value")
            }
        }
        val tracks = mutableListOf<Track>()
        for (track in video.subtitleTracks) {
            when {
                track.url.isBlank() || hasLineBreak(track.url) -> dropped += "subtitle track ${track.lang}: no usable URL"
                !video.ownFiles && !isWebUrl(track.url) -> dropped += "subtitle track ${track.lang}: not a web address"
                else -> tracks += Track(Track.Kind.SUBTITLE, track.url.trim(), track.lang.trim())
            }
        }
        for (track in video.audioTracks) {
            when {
                track.url.isBlank() || hasLineBreak(track.url) -> dropped += "audio track ${track.lang}: no usable URL"
                !video.ownFiles && !isWebUrl(track.url) -> dropped += "audio track ${track.lang}: not a web address"
                else -> tracks += Track(Track.Kind.AUDIO, track.url.trim(), track.lang.trim())
            }
        }
        for (arg in video.mpvArgs) {
            val name = arg.name.trim().removePrefix("--")
            when {
                !OPTION_NAME.matches(name) -> dropped += "mpv option with an invalid name"
                name.replace(LIST_SUFFIX, "") !in ALLOWED_OPTIONS -> dropped += "mpv option $name (not allowed)"
                hasLineBreak(arg.value) -> dropped += "mpv option $name: line break in the value"
                !allowedValue(name, arg.value) -> dropped += "mpv option $name: a value that isn't allowed"
                else -> option(name, arg.value)
            }
        }

        val args =
            buildList {
                add("--config-dir=${options.configDir.absolutePath}")
                add("--include=${options.includeFile.absolutePath}")
                // ours, after the include: a later option wins
                add("--input-ipc-server=${pipePath(options.pipeName, options.windows)}")
                add("--ytdl=no")
                add("--idle=no")
                add("--force-window=immediate")
                add("--msg-level=all=warn")
                if (options.volume != PlayerSettings.DEFAULT_VOLUME) {
                    add("--volume=${options.volume.coerceIn(0, PlayerSettings.MAX_VOLUME)}")
                }
                (options.window as? LaunchWindow.Embedded)?.let { addAll(embedded(it.wid)) }
                options.speed?.takeIf { it.isFinite() && it != 1.0 }?.let { add("--speed=${seconds(it)}") }
                options.subtitleDelay?.takeIf { it.isFinite() && it != 0.0 }?.let { add("--sub-delay=${seconds(it)}") }
                options.startSeconds?.takeIf { it > 0 }?.let { add("--start=${seconds(it)}") }
                add("--")
                add(url)
            }
        return Built(args, include.toString(), dropped, tracks)
    }

    /**
     * The app's window: mpv draws into [wid] and does nothing else there. The window is disabled and below the app's
     * page, so it never gets the keyboard or the mouse; mpv's own bindings and controller are off as well, so nothing
     * it draws or does competes with the app's controls.
     */
    fun embedded(wid: Long): List<String> =
        listOf(
            "--wid=$wid",
            "--osc=no",
            "--input-default-bindings=no",
            "--input-vo-keyboard=no",
            "--input-cursor=no",
            "--cursor-autohide=no",
        )

    /**
     * The URL as one safe argument: no line breaks or NUL, and `"` percent-encoded (Java doesn't escape it on Windows;
     * `%22` is the same URL). A web address, unless it is one of Madoyomi's [ownFiles].
     */
    fun playableUrl(
        url: String,
        ownFiles: Boolean = false,
    ): String {
        val trimmed = url.trim()
        require(trimmed.isNotEmpty()) { "The video has no URL" }
        require(!hasLineBreak(trimmed) && '\u0000' !in trimmed) { "The video URL has a line break" }
        require(ownFiles || isWebUrl(trimmed)) { "The video URL isn't a web address" }
        return trimmed.replace("\"", "%22")
    }

    /**
     * The options a source's `mpvArgs` may set; every other one is left out. They tune how the stream is read and what is
     * shown. None of them writes or loads a file, runs something, or changes how Madoyomi drives mpv, and an option added
     * here must not either.
     */
    val ALLOWED_OPTIONS =
        setOf(
            // the stream
            "cache",
            "cache-pause",
            "cache-pause-initial",
            "cache-pause-wait",
            "cache-secs",
            "demuxer-lavf-analyzeduration",
            "demuxer-lavf-o",
            "demuxer-lavf-probe-info",
            "demuxer-lavf-probesize",
            "demuxer-max-back-bytes",
            "demuxer-max-bytes",
            "demuxer-readahead-secs",
            "demuxer-seekable-cache",
            "force-seekable",
            "hls-bitrate",
            "network-timeout",
            // the tracks
            "aid",
            "alang",
            "audio-delay",
            "sid",
            "slang",
            "sub-ass-override",
            "sub-auto",
            "sub-codepage",
            "sub-delay",
            "sub-fix-timing",
            "sub-font-size",
            "sub-pos",
            "sub-scale",
            "sub-visibility",
            // the picture
            "deinterlace",
            "hwdec",
            "video-aspect-override",
            "video-rotate",
        )

    /** What `demuxer-lavf-o` may pass on to FFmpeg's demuxer. */
    val ALLOWED_DEMUXER_OPTIONS =
        setOf(
            "allowed_segment_extensions",
            "analyzeduration",
            "extension_picky",
            "fflags",
            "force_mpegts",
            "http_multiple",
            "http_persistent",
            "http_seekable",
            "live_start_index",
            "max_reload",
            "m3u8_hold_counters",
            "probesize",
            "seg_max_retry",
        )

    private fun allowedValue(
        name: String,
        value: String,
    ): Boolean =
        name.replace(LIST_SUFFIX, "") != "demuxer-lavf-o" ||
            value.split(',').all { it.substringBefore('=').trim() in ALLOWED_DEMUXER_OPTIONS }

    private fun hasLineBreak(value: String) = value.any { it == '\n' || it == '\r' }

    internal fun seconds(value: Double): String =
        String
            .format(Locale.ROOT, "%.3f", value)
            .trimEnd('0')
            .trimEnd('.')

    // RFC 9110 token
    private val HEADER_NAME = Regex("^[!#$%&'*+.^_`|~0-9A-Za-z-]+$")
    private val OPTION_NAME = Regex("^[a-z0-9][a-z0-9-]*$")

    // a list option can be set whole or by entry (`demuxer-lavf-o-append`)
    private val LIST_SUFFIX = Regex("-(append|add|set)$")
}
