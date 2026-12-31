package madoyomi.api.graphql

/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import com.expediagroup.graphql.generator.annotations.GraphQLDescription
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.filter
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.withContext
import madoyomi.core.player.PlaybackControl
import madoyomi.core.player.PlaybackMedia
import madoyomi.core.player.PlaybackSessions
import madoyomi.core.player.PlayerWindow
import madoyomi.core.player.VideoRef
import suwayomi.tachidesk.graphql.directives.RequireAuth
import suwayomi.tachidesk.server.JavalinSetup.future
import java.util.concurrent.CompletableFuture

/** [PlaybackSessions.State] in the schema (a type named `State` would be too vague there). */
enum class PlaybackState { RUNNING, EXITED, STOPPED }

@GraphQLDescription("A subtitle, audio or video track of the playing file, as mpv lists it")
data class PlaybackTrackType(
    @GraphQLDescription("mpv's track id, per type: what playbackControl's subtitleTrack and audioTrack take")
    val id: Int,
    @GraphQLDescription("sub, audio or video")
    val type: String,
    val title: String?,
    val lang: String?,
    val selected: Boolean,
    @GraphQLDescription("Added from the source (or a download's file), not the file's own")
    val external: Boolean,
) {
    constructor(t: PlaybackMedia.MediaTrack) : this(t.id, t.type, t.title, t.lang, t.selected, t.external)
}

@GraphQLDescription("A chapter of the playing file")
data class PlaybackChapterType(
    val title: String,
    val timeSeconds: Double,
)

/** A playback session: the backend's mpv process for one episode (one session at a time). */
@GraphQLDescription("The backend's mpv session for one episode; one at a time")
data class PlaybackSessionType(
    val id: String,
    val episodeId: Int,
    val animeId: Int,
    @GraphQLDescription("What mpv shows as its title: \"<anime> - <episode>\"")
    val title: String,
    val videoTitle: String,
    val state: PlaybackState,
    @GraphQLDescription("Epoch milliseconds")
    val startedAt: Long,
    @GraphQLDescription("Epoch milliseconds, once mpv exited or was stopped")
    val endedAt: Long?,
    @GraphQLDescription("mpv's exit code, if known")
    val exitCode: Int?,
    @GraphQLDescription("mpv's position in seconds; null until mpv reports it over IPC")
    val positionSeconds: Double?,
    @GraphQLDescription("The video's duration in seconds; null while unknown")
    val durationSeconds: Double?,
    val paused: Boolean,
    @GraphQLDescription("Where it plays: APP (the Madoyomi window) or SEPARATE (mpv's own window)")
    val window: PlayerWindow,
    @GraphQLDescription("Why it plays in a separate window although the player settings ask for the app's; null otherwise")
    val windowFallback: String?,
    @GraphQLDescription("mpv's volume, 0 to 130; null until reported")
    val volume: Double?,
    val muted: Boolean,
    val speed: Double,
    @GraphQLDescription("In seconds; positive shows the subtitles later")
    val subtitleDelay: Double,
    @GraphQLDescription("The selected subtitle track's id; null: none")
    val subtitleTrackId: Int?,
    @GraphQLDescription("The selected audio track's id; null: none")
    val audioTrackId: Int?,
    @GraphQLDescription("The current chapter, 0-based; null before the first or without chapters")
    val chapter: Int?,
    val chapters: List<PlaybackChapterType>,
    val tracks: List<PlaybackTrackType>,
    @GraphQLDescription("mpv waits for its cache")
    val buffering: Boolean,
) {
    constructor(session: PlaybackSessions.Session) : this(
        id = session.id,
        episodeId = session.episodeId,
        animeId = session.animeId,
        title = session.title,
        videoTitle = session.videoTitle,
        state = PlaybackState.valueOf(session.state.name),
        startedAt = session.startedAt,
        endedAt = session.endedAt,
        exitCode = session.exitCode,
        positionSeconds = session.positionSeconds,
        durationSeconds = session.durationSeconds,
        paused = session.paused,
        window = session.window,
        windowFallback = session.windowFallback,
        volume = session.media.volume,
        muted = session.media.muted,
        speed = session.media.speed,
        subtitleDelay = session.media.subtitleDelay,
        subtitleTrackId = session.media.subtitleTrackId,
        audioTrackId = session.media.audioTrackId,
        chapter = session.media.chapter,
        chapters = session.media.chapters.map { PlaybackChapterType(it.title, it.timeSeconds) },
        tracks = session.media.tracks.map(::PlaybackTrackType),
        buffering = session.media.buffering,
    )
}

/** [PlaybackSessions.EventType] in the schema. */
enum class PlaybackEventKind { STARTED, PROGRESS, STATE, WATCHED, ENDED, RETRYING, ERROR, CLOSED }

@GraphQLDescription("A video by what stays the same between fetches of an episode's videos (indexes don't)")
data class PlaybackVideoRefType(
    @GraphQLDescription("EpisodeHosterType.name")
    val hosterName: String,
    @GraphQLDescription("EpisodeVideoType.videoTitle")
    val videoTitle: String,
    val resolution: Int?,
) {
    constructor(ref: VideoRef) : this(ref.hosterName, ref.videoTitle, ref.resolution)
}

@GraphQLDescription("Something that happened in a playback session (playbackEvents)")
data class PlaybackEventType(
    val type: PlaybackEventKind,
    @GraphQLDescription("The session as it is now, with its position")
    val session: PlaybackSessionType,
    @GraphQLDescription("ENDED: the next episode in the source's order, if there is one")
    val nextEpisodeId: Int?,
    @GraphQLDescription(
        "ENDED: mpv's end-file reason (eof, or quit for a quit past the watched threshold). CLOSED: moved when the " +
            "episode plays on in a new session (movePlayback, or the app's window couldn't show it)",
    )
    val reason: String?,
    @GraphQLDescription("RETRYING, ERROR: what went wrong")
    val message: String?,
    @GraphQLDescription("RETRYING, ERROR: the last HTTP error status in mpv's log, if any")
    val httpStatus: Int?,
    @GraphQLDescription("ERROR: whether the videos had been fetched again before it (the failure is final)")
    val retried: Boolean,
    @GraphQLDescription("RETRYING, ERROR: the video that failed")
    val failedVideo: PlaybackVideoRefType?,
    @GraphQLDescription("ERROR: the video to offer instead, the next one in the source's order, if there is one")
    val nextVideo: PlaybackVideoRefType?,
) {
    constructor(event: PlaybackSessions.Event) : this(
        type = PlaybackEventKind.valueOf(event.type.name),
        session = PlaybackSessionType(event.session),
        nextEpisodeId = event.nextEpisodeId,
        reason = event.reason,
        message = event.message,
        httpStatus = event.httpStatus,
        retried = event.retried,
        failedVideo = event.failedVideo?.let(::PlaybackVideoRefType),
        nextVideo = event.nextVideo?.let(::PlaybackVideoRefType),
    )
}

/** Over `graphql-transport-ws` at `/api/graphql`. Nothing is replayed: subscribe before `playEpisode`. */
class PlaybackSubscription {
    @RequireAuth
    @GraphQLDescription(
        "Playback events of every session, or only of episodeId: STARTED (IPC connected), PROGRESS (at most once a " +
            "second, and on pause, resume and seek), STATE (volume, tracks, chapters, buffering changed), WATCHED (once " +
            "per session), ENDED (with the next episode), " +
            "RETRYING (mpv couldn't open the video: its videos are fetched again once), ERROR (mpv ended early; with " +
            "the next video to offer), CLOSED (always last)",
    )
    fun playbackEvents(episodeId: Int? = null): Flow<PlaybackEventType> =
        PlaybackSessions.events
            .filter { episodeId == null || it.session.episodeId == episodeId }
            .map(::PlaybackEventType)
}

class PlaybackQuery {
    @RequireAuth
    @GraphQLDescription("The playback session that is running, else the last one, else null")
    fun playbackSession(): PlaybackSessionType? = PlaybackSessions.current()?.let(::PlaybackSessionType)
}

class PlaybackMutation {
    data class PlayEpisodeInput(
        val clientMutationId: String? = null,
        val episodeId: Int,
        @GraphQLDescription("EpisodeHosterType.index of the episode's last fetchEpisodeVideos")
        val hosterIndex: Int,
        @GraphQLDescription("EpisodeVideoType.index within the hoster")
        val videoIndex: Int,
        @GraphQLDescription("Where to start, in seconds; null or 0 is the beginning")
        val startSeconds: Double? = null,
        @GraphQLDescription("The addresses that aren't web addresses (NOT_A_WEB_ADDRESS's video and tracks) the user agreed to open")
        val allowAddresses: List<String>? = null,
        @GraphQLDescription("Play without the subtitle and audio tracks that aren't at a web address, instead of asking")
        val skipOtherTracks: Boolean? = null,
    )

    data class PlayEpisodePayload(
        val clientMutationId: String?,
        val session: PlaybackSessionType,
    )

    @RequireAuth
    @GraphQLDescription(
        "Plays a video of the episode in mpv, in the window the player settings name (the session's window says " +
            "which it got): resolves the video first, then replaces the running session. PLAYER_NOT_FOUND without " +
            "mpv, PLAYER_FAILED if it can't start, NOT_A_WEB_ADDRESS when the user has to decide about an address",
    )
    fun playEpisode(input: PlayEpisodeInput): CompletableFuture<PlayEpisodePayload?> =
        future {
            val session =
                PlaybackSessions.play(
                    input.episodeId,
                    input.hosterIndex,
                    input.videoIndex,
                    input.startSeconds,
                    allowAddresses = input.allowAddresses.orEmpty().toSet(),
                    skipOtherTracks = input.skipOtherTracks == true,
                )
            PlayEpisodePayload(input.clientMutationId, PlaybackSessionType(session))
        }

    data class StopPlaybackInput(
        val clientMutationId: String? = null,
        @GraphQLDescription("Only this session: nothing is stopped when another one plays")
        val sessionId: String? = null,
    )

    data class StopPlaybackPayload(
        val clientMutationId: String?,
        @GraphQLDescription("The session that was stopped; null if none was running")
        val session: PlaybackSessionType?,
    )

    @RequireAuth
    @GraphQLDescription("Closes mpv (with sessionId: only if that session is the one playing)")
    fun stopPlayback(input: StopPlaybackInput): StopPlaybackPayload =
        StopPlaybackPayload(input.clientMutationId, PlaybackSessions.stop(input.sessionId)?.let(::PlaybackSessionType))

    @GraphQLDescription("Changes for the running session; each field given is applied, in this order")
    data class PlaybackControlInput(
        val clientMutationId: String? = null,
        val sessionId: String,
        val pause: Boolean? = null,
        @GraphQLDescription("To this position, in seconds")
        val seekTo: Double? = null,
        @GraphQLDescription("By this many seconds; negative goes back")
        val seekBy: Double? = null,
        @GraphQLDescription("0 to 130 (remembered for the next episodes)")
        val volume: Double? = null,
        val mute: Boolean? = null,
        @GraphQLDescription("0.25 to 4")
        val speed: Double? = null,
        @GraphQLDescription("A subtitle track's id (PlaybackTrackType.id)")
        val subtitleTrack: Int? = null,
        @GraphQLDescription("true: no subtitles")
        val subtitlesOff: Boolean? = null,
        @GraphQLDescription("An audio track's id")
        val audioTrack: Int? = null,
        @GraphQLDescription("In seconds, -600 to 600; positive shows the subtitles later")
        val subtitleDelay: Double? = null,
        @GraphQLDescription("To this chapter, 0-based")
        val chapter: Int? = null,
        @GraphQLDescription("1: the next chapter; -1: the previous")
        val chapterStep: Int? = null,
    )

    data class PlaybackControlPayload(
        val clientMutationId: String?,
        val session: PlaybackSessionType,
    )

    @RequireAuth
    @GraphQLDescription(
        "The app's player controls: typed changes sent to the running session's mpv over IPC. NOT_FOUND when " +
            "sessionId isn't the one playing, BAD_REQUEST for a value out of range, PLAYER_FAILED when mpv refuses",
    )
    fun playbackControl(input: PlaybackControlInput): CompletableFuture<PlaybackControlPayload?> =
        future {
            val control =
                PlaybackControl(
                    pause = input.pause,
                    seekTo = input.seekTo,
                    seekBy = input.seekBy,
                    volume = input.volume,
                    mute = input.mute,
                    speed = input.speed,
                    subtitleTrack = input.subtitleTrack,
                    subtitlesOff = input.subtitlesOff,
                    audioTrack = input.audioTrack,
                    subtitleDelay = input.subtitleDelay,
                    chapter = input.chapter,
                    chapterStep = input.chapterStep,
                )
            val session = withContext(Dispatchers.IO) { PlaybackSessions.control(input.sessionId, control) }
            PlaybackControlPayload(input.clientMutationId, PlaybackSessionType(session))
        }

    data class MovePlaybackInput(
        val clientMutationId: String? = null,
        val sessionId: String,
        val window: PlayerWindow,
    )

    @RequireAuth
    @GraphQLDescription(
        "Plays the running session on in the other window (APP: the Madoyomi window, SEPARATE: mpv's own) from its " +
            "position, with its tracks, speed and subtitle delay. The session ends (CLOSED, reason moved) and the " +
            "new one is returned. PLAYER_FAILED for APP when the app has no video window",
    )
    fun movePlayback(input: MovePlaybackInput): CompletableFuture<PlayEpisodePayload?> =
        future {
            val session = withContext(Dispatchers.IO) { PlaybackSessions.move(input.sessionId, input.window) }
            PlayEpisodePayload(input.clientMutationId, PlaybackSessionType(session))
        }
}
