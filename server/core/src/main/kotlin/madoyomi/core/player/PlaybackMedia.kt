package madoyomi.core.player

/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import madoyomi.core.error.ErrorCode
import madoyomi.core.error.MadoyomiException

/**
 * What a session's mpv reports besides the position ([PlaybackTracker]), for the app's controls: volume, speed,
 * tracks, chapters, buffering. Each is null or empty until mpv reports it.
 */
data class PlaybackMedia(
    val volume: Double? = null,
    val muted: Boolean = false,
    val speed: Double = 1.0,
    val subtitleDelay: Double = 0.0,
    /** mpv's `sid`/`aid`: the selected track, null for none. */
    val subtitleTrackId: Int? = null,
    val audioTrackId: Int? = null,
    /** The current chapter (0-based), null before the first or without chapters. */
    val chapter: Int? = null,
    val chapters: List<Chapter> = emptyList(),
    val tracks: List<MediaTrack> = emptyList(),
    /** mpv waits for its cache (`paused-for-cache`). */
    val buffering: Boolean = false,
    /** mpv's `vo-configured`: its video output shows a picture; null until reported. */
    val videoShown: Boolean? = null,
) {
    data class Chapter(
        val title: String,
        val timeSeconds: Double,
    )

    data class MediaTrack(
        val id: Int,
        /** mpv's `sub`, `audio` or `video`. */
        val type: String,
        val title: String?,
        val lang: String?,
        val selected: Boolean,
        val external: Boolean,
        val albumArt: Boolean = false,
        /**
         * What finds the same track in another mpv of the same video (a session moved to the other window): the
         * file's own track index, or the external file. Not shown to the API (an external file is a URL).
         */
        val key: String? = null,
    )

    /** A video track plays (not a cover picture): the window has something to show. */
    val hasVideo: Boolean get() = tracks.any { it.type == "video" && it.selected && !it.albumArt }

    companion object {
        /** mpv's `track-list`. */
        fun tracks(value: JsonElement?): List<MediaTrack> =
            (value as? JsonArray).orEmpty().mapNotNull { element ->
                val t = element as? JsonObject ?: return@mapNotNull null
                val id = t["id"].asInt() ?: return@mapNotNull null
                val type = t["type"].asText() ?: return@mapNotNull null
                val external = t["external"].asBoolean() == true
                val key =
                    if (external) {
                        t["external-filename"].asText()?.let { "external:$it" }
                    } else {
                        t["ff-index"].asInt()?.let { "file:$it" }
                    }
                MediaTrack(
                    id = id,
                    type = type,
                    title = t["title"].asText(),
                    lang = t["lang"].asText(),
                    selected = t["selected"].asBoolean() == true,
                    external = external,
                    albumArt = t["albumart"].asBoolean() == true,
                    key = key,
                )
            }

        /** mpv's `chapter-list`. */
        fun chapters(value: JsonElement?): List<Chapter> =
            (value as? JsonArray).orEmpty().mapNotNull { element ->
                val c = element as? JsonObject ?: return@mapNotNull null
                val time = c["time"].asDouble() ?: return@mapNotNull null
                Chapter(c["title"].asText().orEmpty(), time)
            }

        /** mpv's `sid`/`aid`: a track id, or `false` (`no`) for none. */
        fun trackId(value: JsonElement?): Int? = value.asInt()?.takeIf { it > 0 }
    }
}

/**
 * A change the app's controls ask of the running session (`playbackControl`). Only these typed changes reach mpv,
 * never a command of the caller's choosing: mpv's `run`, `subprocess` or `load-script` would start programs. Each field
 * given becomes one IPC command ([commands]), in the order of the fields.
 */
data class PlaybackControl(
    val pause: Boolean? = null,
    /** To this position, in seconds. */
    val seekTo: Double? = null,
    /** By this many seconds (negative: back). */
    val seekBy: Double? = null,
    val volume: Double? = null,
    val mute: Boolean? = null,
    val speed: Double? = null,
    val subtitleTrack: Int? = null,
    /** True: subtitles off (`sid=no`). */
    val subtitlesOff: Boolean? = null,
    val audioTrack: Int? = null,
    /** In seconds; positive shows the subtitles later. */
    val subtitleDelay: Double? = null,
    /** To this chapter (0-based). */
    val chapter: Int? = null,
    /** To the next (1) or the previous (-1) chapter. */
    val chapterStep: Int? = null,
) {
    /** The IPC commands, after checking every value (nothing is sent if one is wrong). */
    fun commands(): List<List<Any>> {
        val out = mutableListOf<List<Any>>()
        pause?.let { out += listOf("set_property", "pause", it) }
        seekTo?.let {
            if (!it.isFinite() || it < 0) bad("seekTo", "must be 0 or more", it)
            out += listOf("seek", it, "absolute")
        }
        seekBy?.let {
            if (!it.isFinite() || it < -MAX_SEEK || it > MAX_SEEK) bad("seekBy", "must be within a day", it)
            out += listOf("seek", it, "relative")
        }
        volume?.let {
            if (!it.isFinite() || it < 0 || it > PlayerSettings.MAX_VOLUME) bad("volume", "must be 0 to ${PlayerSettings.MAX_VOLUME}", it)
            out += listOf("set_property", "volume", it)
        }
        mute?.let { out += listOf("set_property", "mute", it) }
        speed?.let {
            if (!it.isFinite() || it < MIN_SPEED || it > MAX_SPEED) bad("speed", "must be $MIN_SPEED to $MAX_SPEED", it)
            out += listOf("set_property", "speed", it)
        }
        if (subtitlesOff == true && subtitleTrack != null) bad("subtitleTrack", "not with subtitlesOff", subtitleTrack)
        subtitleTrack?.let {
            if (it < 1) bad("subtitleTrack", "must be a track id", it)
            out += listOf("set_property", "sid", it)
        }
        if (subtitlesOff == true) out += listOf("set_property", "sid", "no")
        audioTrack?.let {
            if (it < 1) bad("audioTrack", "must be a track id", it)
            out += listOf("set_property", "aid", it)
        }
        subtitleDelay?.let {
            if (!it.isFinite() || it < -MAX_SUB_DELAY || it > MAX_SUB_DELAY) bad("subtitleDelay", "must be within ten minutes", it)
            out += listOf("set_property", "sub-delay", it)
        }
        chapter?.let {
            if (it < 0) bad("chapter", "must be 0 or more", it)
            out += listOf("set_property", "chapter", it)
        }
        chapterStep?.let {
            if (it != 1 && it != -1) bad("chapterStep", "must be 1 or -1", it)
            out += listOf("add", "chapter", it)
        }
        if (out.isEmpty()) bad("control", "nothing to change", null)
        return out
    }

    private fun bad(
        field: String,
        message: String,
        value: Any?,
    ): Nothing = throw MadoyomiException(ErrorCode.BAD_REQUEST, "$field: $message", mapOf("field" to field, "value" to value))

    companion object {
        const val MIN_SPEED = 0.25
        const val MAX_SPEED = 4.0
        const val MAX_SUB_DELAY = 600.0
        const val MAX_SEEK = 86_400.0
    }
}
