package madoyomi.core.player

/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import io.github.oshai.kotlinlogging.KotlinLogging
import kotlinx.coroutines.channels.BufferOverflow
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.SharedFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asSharedFlow
import kotlinx.coroutines.runBlocking
import madoyomi.core.anime.AnimeEntries
import madoyomi.core.anime.AnimeVideos
import madoyomi.core.anime.AnimeVideos.EpisodeVideo
import madoyomi.core.anime.model.table.AnimeTable
import madoyomi.core.anime.model.table.EpisodeTable
import madoyomi.core.error.ErrorCode
import madoyomi.core.error.MadoyomiException
import madoyomi.core.logs.LogFiles
import suwayomi.tachidesk.server.ApplicationDirs
import uy.kohesive.injekt.injectLazy
import java.io.File
import java.io.IOException
import java.net.URI
import java.time.Instant
import java.util.Properties
import java.util.UUID
import java.util.concurrent.CompletableFuture
import java.util.concurrent.Executors
import java.util.concurrent.ScheduledFuture
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicBoolean
import kotlin.math.roundToInt

/**
 * The backend owns mpv: one playback session at a time, in the Madoyomi window (drawn into the shell's video window,
 * [PlayerWindowHost]) or in mpv's own window, as the player settings' `window` says.
 *
 * - [play] resolves the video right before the launch (URLs expire), builds the command ([MpvCommand]), stops the
 *   current session and starts mpv. mpv's output goes to `<data dir>/logs/mpv.log`, one file per session: the
 *   earlier ones move to `mpv.1.log` … (the last [MPV_LOGS_KEPT] kept, [LogFiles]).
 * - The process is a child of the JVM, so it is in the Tauri shell's Job Object too: when the app dies, mpv dies.
 *   A normal backend exit stops it from a shutdown hook.
 * - A backend that crashed and was restarted by the shell left its mpv running, with nothing tracking it. Each session
 *   writes `<data dir>/cache/player/<id>.session` (pid, executable, start time), and [reapOrphans] at startup ends a
 *   process that still matches one, then clears the dir (the session config files included).
 * - The session's config file (headers and the rest, [MpvCommand]) lives in the same dir and is deleted when mpv exits.
 * - mpv gets the backend's environment without `MADOYOMI_TOKEN`.
 * - Over the IPC pipe ([MpvIpcClient]): the session observes mpv's position ([PlaybackTracker]), saves
 *   progress into `EPISODE` ([EpisodeProgress]), marks the episode watched at [watchedThreshold], adds the external
 *   subtitle and audio tracks with their labels, selects the subtitle and audio track by the player settings'
 *   languages ([TrackSelection]), and stops mpv with `quit` before it would kill it. [events] carries
 *   what happens (nothing is replayed: subscribe first).
 * - The player settings ([PlayerSettingsStore]) are read at each launch: which mpv ([MpvLocator], the
 *   settings' path first) and the track languages; the watched threshold at every position.
 * - When mpv can't open the video: a failure before playback started, or with an HTTP 401/403/404/410 in
 *   mpv's log, fetches the episode's videos again once (URLs expire), finds the same video ([VideoChoices.find]) and
 *   plays it from where the failed session was (RETRYING, then the new session). If that fails too, ERROR names the
 *   video to offer instead ([VideoChoices.next]).
 *
 * - In the app's window the app draws the controls: [control] sends them over IPC as typed changes only, and
 *   [PlaybackMedia] (volume, tracks, chapters, …) comes back as STATE events. A session that can't show its picture
 *   there (mpv's video output failed, or it never showed a frame while playing) plays again in a separate window from
 *   where it was, with [Session.windowFallback] saying why; the setting stays as it is.
 * - [move] plays the running session on in the other window from its position, with its tracks, speed and subtitle
 *   delay; a key in mpv's own window (`script-message madoyomi-watch-in-app`, input.conf) asks for the same.
 * - The volume is remembered in the player settings (the last one set in either window), so it doesn't reset each
 *   episode.
 *
 * A session is RUNNING until mpv exits (EXITED) or Madoyomi stops it (STOPPED).
 */
object PlaybackSessions {
    private val logger = KotlinLogging.logger {}

    /** mpv's logs kept: this session's `mpv.log` and the nine before it. */
    const val MPV_LOGS_KEPT = 10

    /** CLOSED's reason for a session that plays on in another one ([move], the embedded fallback). */
    const val MOVED = "moved"

    /** The `script-message` of mpv's key that asks to watch in the Madoyomi window (player/input.conf). */
    const val WATCH_IN_APP_MESSAGE = "madoyomi-watch-in-app"

    /**
     * Seconds of playback after which a session in the app's window must show a picture (mpv's `vo-configured`) if it
     * has a video track; otherwise it plays again in a separate window.
     */
    const val PICTURE_CHECK_SECONDS = 2.0

    private const val STATE_EVENT_MILLIS = 100L
    private const val VOLUME_SAVE_MILLIS = 1_000L
    private const val CONTROL_TIMEOUT_SECONDS = 5L

    private val scheduler =
        Executors.newSingleThreadScheduledExecutor { r -> Thread(r, "playback-scheduler").apply { isDaemon = true } }

    @Volatile
    private var volumeSave: ScheduledFuture<*>? = null
    private val applicationDirs: ApplicationDirs by injectLazy()

    enum class State { RUNNING, EXITED, STOPPED }

    data class Session(
        val id: String,
        val episodeId: Int,
        val animeId: Int,
        /** What mpv shows as the title: "<anime> - <episode>". */
        val title: String,
        val videoTitle: String,
        /** The IPC pipe's name (`\\.\pipe\<pipeName>` on Windows). */
        val pipeName: String,
        val pid: Long,
        /** Epoch milliseconds. */
        val startedAt: Long,
        val state: State,
        /** mpv's exit code once it [State.EXITED] (or was [State.STOPPED]), if known. */
        val exitCode: Int?,
        val endedAt: Long?,
        /** mpv's position and duration in seconds (null until mpv reports them over IPC), and whether it is paused. */
        val positionSeconds: Double? = null,
        val durationSeconds: Double? = null,
        val paused: Boolean = false,
        /** Where it plays. */
        val window: PlayerWindow = PlayerWindow.SEPARATE,
        /** Why it plays in a separate window although the settings ask for the app's; null otherwise. */
        val windowFallback: String? = null,
        val media: PlaybackMedia = PlaybackMedia(),
    )

    enum class EventType {
        /** The IPC pipe is connected: progress follows. */
        STARTED,

        /** The position moved (at most once a second), or mpv paused, resumed or seeked. */
        PROGRESS,

        /** The media state changed: volume, mute, speed, subtitle delay, tracks, chapters, buffering. */
        STATE,

        /** The episode was marked watched (the threshold was reached; once per session). */
        WATCHED,

        /** The end of the file, or a quit past the threshold; [Event.nextEpisodeId] is the next episode, if any. */
        ENDED,

        /**
         * mpv could not open the video, and the backend fetches the episode's videos again to play the same one from
         * the same position ([Event.message], [Event.httpStatus]). The session's CLOSED follows once that is decided;
         * then the new session's events, or ERROR.
         */
        RETRYING,

        /**
         * mpv ended early: the video failed to play, or mpv exited with an error ([Event.message]). [Event.retried]
         * once the videos were fetched again; [Event.nextVideo] is the one to offer instead.
         */
        ERROR,

        /** The session is over (always the last event of a session; after ENDED or ERROR if there was one). */
        CLOSED,
    }

    data class Event(
        val type: EventType,
        val session: Session,
        val nextEpisodeId: Int? = null,
        /** For ENDED: mpv's end-file reason (`eof`, `quit`). For CLOSED: [MOVED] when it plays on in another session. */
        val reason: String? = null,
        val message: String? = null,
        /** RETRYING, ERROR: the last `HTTP error` status in mpv's log, if any. */
        val httpStatus: Int? = null,
        /** ERROR: whether the videos had been fetched again (the failure is final). */
        val retried: Boolean = false,
        /** RETRYING, ERROR: the video that failed. */
        val failedVideo: VideoRef? = null,
        /** ERROR: the video to offer instead, the next in the source's order ([VideoChoices.next]), if there is one. */
        val nextVideo: VideoRef? = null,
    )

    /** What a session moved to the other window keeps: its tracks (by [PlaybackMedia.MediaTrack.key]), speed, delay. */
    internal data class Keep(
        val speed: Double?,
        val subtitleDelay: Double?,
        /** The subtitle track's key; null with [subtitlesOff] for none, else mpv's choice. */
        val subtitleKey: String?,
        val subtitlesOff: Boolean,
        val audioKey: String?,
    )

    private class Live(
        @Volatile var session: Session,
        val process: Process,
        val files: List<File>,
        val tracks: List<MpvCommand.Track>,
        /** The video, to find it again after a refetch; null for a launch without one (tests): no retry. */
        val ref: VideoRef?,
        /** 0 for a play, 1 for the relaunch after the videos were fetched again (no second retry). */
        val attempt: Int,
        val startSeconds: Double?,
        /** The resolved video, to play it on in the other window ([move]). */
        val video: EpisodeVideo,
        val window: LaunchWindow,
        val keep: Keep?,
    ) {
        lateinit var tracker: PlaybackTracker
        val client = CompletableFuture<MpvIpcClient>()

        @Volatile
        var finished = false

        /** Ended to play on in another session ([move], the embedded fallback): its CLOSED says [MOVED]. */
        @Volatile
        var moving = false

        /** The first position mpv reported, and whether the picture check of the app's window was done. */
        @Volatile
        var firstPosition: Double? = null

        @Volatile
        var pictureChecked = false

        val statePending = AtomicBoolean(false)

        fun snapshot(): Session =
            tracker.snapshot().let {
                session.copy(
                    positionSeconds = it.positionSeconds,
                    durationSeconds = it.durationSeconds,
                    paused = it.paused,
                    media = it.media,
                )
            }

        fun clientNow(): MpvIpcClient? = client.getNow(null)
    }

    private val lock = Any()

    @Volatile
    private var live: Live? = null

    @Volatile
    private var last: Session? = null

    /** A failed session whose videos are being fetched again (RETRYING sent, CLOSED not yet). */
    private var pendingRetry: Live? = null

    private val hookAdded = AtomicBoolean(false)

    /**
     * The command that starts mpv, before its arguments ([MpvLocator], with the player settings' path first). Tests
     * replace it with a fake mpv.
     */
    @Volatile
    var executable: () -> List<String> = { listOf(MpvLocator.locate(PlayerSettingsStore.current().mpvPath).path) }

    /** The share of the duration at which an episode is marked watched: the player settings', read when it is used. */
    val watchedThreshold: Double get() = PlayerSettingsStore.current().watchedThreshold

    /** How long to wait for mpv's IPC pipe after the start (an HLS stream can take a while to open). */
    @Volatile
    var ipcConnectTimeoutMillis: Long = 60_000

    private val eventFlow = MutableSharedFlow<Event>(extraBufferCapacity = 256, onBufferOverflow = BufferOverflow.DROP_OLDEST)

    /** What happens in sessions, as it happens. Nothing is replayed. */
    val events: SharedFlow<Event> = eventFlow.asSharedFlow()

    /** How many collect [events] (tests wait for a subscription). */
    val eventSubscribers: StateFlow<Int> get() = eventFlow.subscriptionCount

    private fun emit(event: Event) {
        eventFlow.tryEmit(event)
    }

    /** The running session (with its position), else the last one (ended), else null. */
    fun current(): Session? = live?.snapshot() ?: last

    /**
     * Plays video [videoIndex] of hoster [hosterIndex] of the episode (indexes of its last `fetchEpisodeVideos`; the
     * video is resolved first), from [startSeconds]. Replaces the current session.
     *
     * An address of the source that isn't a web address (it could open a file on this PC, or connect to another computer)
     * needs the user's yes: `NOT_A_WEB_ADDRESS`, unless it is one of [allowAddresses]. With [skipOtherTracks], the video
     * plays without such tracks.
     */
    suspend fun play(
        episodeId: Int,
        hosterIndex: Int,
        videoIndex: Int,
        startSeconds: Double? = null,
        allowAddresses: Set<String> = emptySet(),
        skipOtherTracks: Boolean = false,
    ): Session {
        val video = checkAddresses(AnimeVideos.resolveVideo(episodeId, hosterIndex, videoIndex), allowAddresses, skipOtherTracks)
        val ref = VideoRef(AnimeVideos.hosterName(episodeId, hosterIndex).orEmpty(), video.videoTitle, video.resolution)
        val episode = AnimeEntries.episodeRow(episodeId)
        val anime = AnimeEntries.animeRow(episode[EpisodeTable.anime].value)
        val title = "${anime[AnimeTable.title]} - ${episode[EpisodeTable.name]}"
        return launch(episodeId, anime[AnimeTable.id].value, title, video, startSeconds, ref)
    }

    /** [video] as it may be opened, or `NOT_A_WEB_ADDRESS` with the addresses the user has to decide about. */
    fun checkAddresses(
        video: EpisodeVideo,
        allowed: Set<String>,
        skipTracks: Boolean,
    ): EpisodeVideo {
        if (video.ownFiles || video.videoUrl.isBlank()) return video
        val videoUrl = video.videoUrl.takeUnless(AnimeVideos::isWebUrl)
        val tracks =
            (video.subtitleTracks + video.audioTracks).map { it.url }.filter { it.isNotBlank() && !AnimeVideos.isWebUrl(it) }
        val asked = listOfNotNull(videoUrl) + if (skipTracks) emptyList() else tracks
        if (asked.isEmpty()) return video // launch leaves out the skipped tracks
        if (!allowed.containsAll(asked)) {
            throw MadoyomiException(
                ErrorCode.NOT_A_WEB_ADDRESS,
                "The source gave an address that isn't a web address (http or https)",
                mapOf("video" to videoUrl, "tracks" to tracks),
            )
        }
        val web = { t: AnimeVideos.VideoTrack -> !skipTracks || AnimeVideos.isWebUrl(t.url) }
        return video.copy(
            ownFiles = true,
            subtitleTracks = video.subtitleTracks.filter(web),
            audioTracks = video.audioTracks.filter(web),
        )
    }

    /** [play] after the video is known. */
    internal fun launch(
        episodeId: Int,
        animeId: Int,
        title: String,
        video: EpisodeVideo,
        startSeconds: Double?,
        ref: VideoRef? = null,
        attempt: Int = 0,
        /** The window to use instead of the settings' ([move], the fallback); null: the settings'. */
        window: LaunchWindow? = null,
        keep: Keep? = null,
    ): Session {
        if (video.videoUrl.isBlank()) {
            throw MadoyomiException(ErrorCode.SOURCE_FAILED, "The video has no URL", mapOf("episodeId" to episodeId))
        }
        if (!video.ownFiles && !AnimeVideos.isWebUrl(video.videoUrl)) {
            throw MadoyomiException(
                ErrorCode.SOURCE_FAILED,
                "The source gave an address that isn't a web address (http or https), so it isn't played",
                mapOf("episodeId" to episodeId),
            )
        }
        // before anything is stopped: a missing mpv leaves the current session playing
        val command = executable()
        val id = UUID.randomUUID().toString()
        val dirs = dirs()
        val include = File(dirs.sessions, "$id.conf")
        val record = File(dirs.sessions, "$id.session")
        val pipeName = "madoyomi-mpv-$id"
        val settings = PlayerSettingsStore.current()
        val target = window ?: PlayerWindowHost.decide(settings.window, PlayerWindowHost.handle())
        val built =
            MpvCommand.build(
                video,
                MpvCommand.Options(
                    title,
                    startSeconds,
                    pipeName,
                    dirs.config,
                    include,
                    window = target,
                    volume = settings.volume,
                    speed = keep?.speed,
                    subtitleDelay = keep?.subtitleDelay,
                ),
            )
        built.dropped.forEach { logger.warn { "playback $id: left out $it" } }

        synchronized(lock) {
            cancelRetryLocked()
            stopLocked()
            include.writeText(built.include, Charsets.UTF_8)
            // One log per session, the last MPV_LOGS_KEPT kept (mpv.log, mpv.1.log, …)
            LogFiles.rotate(dirs.log, MPV_LOGS_KEPT)
            runCatching { dirs.log.writeText("# Madoyomi playback $id at ${Instant.now()}: ${command.first()}\n", Charsets.UTF_8) }
                .onFailure { logger.warn { "playback $id: could not start ${dirs.log.name}: ${it.message}" } }
            val process =
                try {
                    ProcessBuilder(command + built.args)
                        .redirectErrorStream(true)
                        .redirectOutput(ProcessBuilder.Redirect.appendTo(dirs.log))
                        .also { scrubEnvironment(it.environment()) }
                        .start()
                } catch (e: IOException) {
                    include.delete()
                    throw MadoyomiException(
                        ErrorCode.PLAYER_FAILED,
                        "mpv could not be started: ${e.message}",
                        mapOf("cause" to e.message, "executable" to command.first()),
                        e,
                    )
                }
            runCatching { process.outputStream.close() }
            writeRecord(record, id, process)
            val session =
                Session(
                    id = id,
                    episodeId = episodeId,
                    animeId = animeId,
                    title = title,
                    videoTitle = video.videoTitle,
                    pipeName = pipeName,
                    pid = process.pid(),
                    startedAt = System.currentTimeMillis(),
                    state = State.RUNNING,
                    exitCode = null,
                    endedAt = null,
                    window = target.kind,
                    windowFallback = (target as? LaunchWindow.Separate)?.fallback,
                )
            val entry =
                Live(session, process, listOf(include, record), built.tracks, ref, attempt, startSeconds, video, target, keep)
            entry.tracker = PlaybackTracker(hooks(entry), { watchedThreshold })
            live = entry
            last = session
            process.onExit().thenAccept { onExit(entry) }
            addShutdownHook()
            connectIpc(entry)
            logger.info {
                "playback $id: episode $episodeId, ${video.videoTitle} from ${hostOf(video.videoUrl)}, mpv pid ${process.pid()}, " +
                    when (target) {
                        is LaunchWindow.Embedded -> "in the app's window"
                        is LaunchWindow.Separate -> "in a separate window" + (target.fallback?.let { " ($it)" } ?: "")
                    }
            }
            return session
        }
    }

    /** What mpv must not inherit from the backend's environment: the API token. */
    internal fun scrubEnvironment(env: MutableMap<String, String>) {
        env.keys.removeIf { it.equals("MADOYOMI_TOKEN", ignoreCase = true) }
    }

    /**
     * Stops the current session (or a pending retry); returns it, or null if none was running. With [sessionId], only
     * if that is the one running (the app's player leaving stops its own session, never one that replaced it).
     */
    fun stop(sessionId: String? = null): Session? =
        synchronized(lock) {
            if (sessionId != null && live?.session?.id != sessionId && pendingRetry?.session?.id != sessionId) return null
            cancelRetryLocked()
            stopLocked()
        }

    /** The running session [sessionId], else NOT_FOUND. */
    private fun running(sessionId: String): Live =
        live?.takeIf { it.session.id == sessionId && !it.finished }
            ?: throw MadoyomiException(
                ErrorCode.NOT_FOUND,
                "That playback session isn't running",
                mapOf("sessionId" to sessionId),
            )

    /**
     * Sends the app's controls to the running session [sessionId] ([PlaybackControl.commands]: checked first, then one
     * IPC command each, in order). Returns the session; NOT_FOUND if it isn't the one running, PLAYER_FAILED when mpv
     * isn't connected yet or refuses a command.
     */
    fun control(
        sessionId: String,
        control: PlaybackControl,
    ): Session {
        val commands = control.commands()
        val entry = running(sessionId)
        val client =
            entry.clientNow()
                ?: throw MadoyomiException(ErrorCode.PLAYER_FAILED, "mpv isn't ready yet", mapOf("sessionId" to sessionId))
        for (command in commands) {
            try {
                client.command(*command.toTypedArray()).get(CONTROL_TIMEOUT_SECONDS, TimeUnit.SECONDS)
            } catch (e: Exception) {
                val cause = (e as? java.util.concurrent.ExecutionException)?.cause ?: e
                throw MadoyomiException(
                    ErrorCode.PLAYER_FAILED,
                    "mpv refused ${command.take(2).joinToString(" ")}: ${cause.message}",
                    mapOf("sessionId" to sessionId, "command" to command.first()),
                    cause,
                )
            }
        }
        return entry.snapshot()
    }

    /**
     * Plays the running session [sessionId] on in the other [window], from its position, with its tracks, speed and
     * subtitle delay: the session ends (CLOSED with [MOVED], its progress saved) and a new one starts. The same window
     * returns the session as it is. PLAYER_FAILED for the app's window when the shell gave none.
     */
    fun move(
        sessionId: String,
        window: PlayerWindow,
    ): Session =
        synchronized(lock) {
            val entry = running(sessionId)
            if (entry.window.kind == window) return entry.snapshot()
            val target =
                when (window) {
                    PlayerWindow.SEPARATE -> {
                        LaunchWindow.Separate()
                    }

                    PlayerWindow.APP -> {
                        PlayerWindowHost.handle()?.let { LaunchWindow.Embedded(it) }
                            ?: throw MadoyomiException(ErrorCode.PLAYER_FAILED, PlayerWindowHost.NO_HOST, mapOf("sessionId" to sessionId))
                    }
                }
            moveLocked(entry, target)
        }

    private fun moveLocked(
        entry: Live,
        target: LaunchWindow,
    ): Session {
        val now = entry.snapshot()
        val media = now.media

        // mpv numbers the tracks per type: a subtitle and an audio track can both be 1
        fun key(
            type: String,
            id: Int?,
        ) = media.tracks.firstOrNull { it.type == type && it.id == id }?.key
        val keep =
            Keep(
                speed = media.speed,
                subtitleDelay = media.subtitleDelay,
                subtitleKey = key("sub", media.subtitleTrackId),
                subtitlesOff = media.tracks.isNotEmpty() && media.subtitleTrackId == null,
                audioKey = key("audio", media.audioTrackId),
            )
        val start = now.positionSeconds?.takeIf { it > 0 } ?: entry.startSeconds
        entry.moving = true
        logger.info {
            "playback ${now.id}: playing on in ${if (target is LaunchWindow.Embedded) "the app's" else "a separate"} window from ${start ?: 0.0} s"
        }
        return launch(now.episodeId, now.animeId, now.title, entry.video, start, entry.ref, entry.attempt, target, keep)
    }

    /** [moveLocked] off the IPC reader's thread (stopping mpv waits for its reply on that thread). */
    private fun moveLater(
        entry: Live,
        target: LaunchWindow,
        why: String,
    ) {
        Thread({
            synchronized(lock) {
                if (live !== entry || entry.finished) return@Thread
                logger.warn { "playback ${entry.session.id}: $why" }
                runCatching { moveLocked(entry, target) }
                    .onFailure { logger.warn(it) { "playback ${entry.session.id}: could not play on in the other window" } }
            }
        }, "playback-move-${entry.session.id}").apply { isDaemon = true }.start()
    }

    /** A retry that a new play or a stop overtakes: its session is CLOSED now, and the retry drops its result. */
    private fun cancelRetryLocked() {
        val pending = pendingRetry ?: return
        pendingRetry = null
        logger.info { "playback ${pending.session.id}: the retry was cancelled" }
        emit(Event(EventType.CLOSED, pending.session))
    }

    private fun stopLocked(): Session? {
        val entry = live ?: return null
        live = null
        entry.finished = true
        // quit over IPC first (mpv exits with 0 and its end-file reaches the tracker); destroy() is TerminateProcess
        // on Windows, the fallback
        val quitSent = entry.clientNow()?.let { client -> runCatching { client.command("quit") }.isSuccess } ?: false
        var exited = quitSent && entry.process.waitFor(3, TimeUnit.SECONDS)
        if (!exited) {
            entry.process.destroy()
            exited = entry.process.waitFor(5, TimeUnit.SECONDS)
            if (!exited) entry.process.destroyForcibly()
        }
        val exitCode = if (exited) runCatching { entry.process.exitValue() }.getOrNull() else null
        val stopped = finish(entry, stopped = true, exitCode = exitCode, state = State.STOPPED)
        logger.info { "playback ${stopped.id}: stopped${if (quitSent) " (quit over IPC)" else ""}" }
        return stopped
    }

    private fun onExit(entry: Live) {
        synchronized(lock) {
            if (entry.finished) {
                entry.files.forEach { it.delete() }
                return
            }
            entry.finished = true
            if (live === entry) live = null
            val exitCode = runCatching { entry.process.exitValue() }.getOrNull()
            val ended = finish(entry, stopped = false, exitCode = exitCode, state = State.EXITED)
            logger.info { "playback ${ended.id}: mpv exited with code ${ended.exitCode}" }
        }
    }

    /** The end of a session: the last save, its outcome as events, its files deleted. */
    private fun finish(
        entry: Live,
        stopped: Boolean,
        exitCode: Int?,
        state: State,
    ): Session {
        entry.clientNow()?.let { client ->
            // mpv closed the pipe when it exited: let the reader hand over what mpv sent last (end-file)
            client.awaitClosed(2_000)
            client.close()
        }
        val log = MpvLog.tail(dirs().log)
        val status = MpvLog.httpStatus(log)
        val outcome =
            entry.tracker.finish(stopped, exitCode).let { o ->
                // mpv treats a URL that stops answering (403 after it expired) as the end of the file: an eof well
                // before the end, with an HTTP error in its log, is a failure (found live)
                val at = entry.tracker.snapshot()
                if (o is PlaybackTracker.Outcome.Ended && o.reason == "eof" && status != null &&
                    MpvLog.endedEarly(at.positionSeconds, at.durationSeconds)
                ) {
                    PlaybackTracker.Outcome.Failed(
                        "mpv stopped reading the video at ${clock(at.positionSeconds)} of ${clock(at.durationSeconds)}",
                    )
                } else {
                    o
                }
            }
        val ended = entry.snapshot().copy(state = state, exitCode = exitCode, endedAt = System.currentTimeMillis())
        entry.session = ended
        if (last?.id == ended.id) last = ended
        entry.files.forEach { it.delete() }
        if (entry.moving) {
            emit(Event(EventType.CLOSED, ended, reason = MOVED))
            return ended
        }
        // the app's window couldn't show the video: the same video in a separate window, from where it was
        if (outcome is PlaybackTracker.Outcome.Failed && entry.window is LaunchWindow.Embedded &&
            entry.tracker.neverPlayed && PlayerWindowHost.videoOutputFailed(log)
        ) {
            val start = ended.positionSeconds?.takeIf { it > 0 } ?: entry.startSeconds
            val next =
                runCatching {
                    launch(
                        ended.episodeId,
                        ended.animeId,
                        ended.title,
                        entry.video,
                        start,
                        entry.ref,
                        entry.attempt,
                        LaunchWindow.Separate(PlayerWindowHost.NOT_SHOWN),
                        entry.keep,
                    )
                }
            if (next.isSuccess) {
                logger.warn { "playback ${ended.id}: mpv's video output failed in the app's window; playing in a separate window" }
                emit(Event(EventType.CLOSED, ended, reason = MOVED))
                return ended
            }
            logger.warn(next.exceptionOrNull()) { "playback ${ended.id}: could not play in a separate window either" }
        }
        when (outcome) {
            is PlaybackTracker.Outcome.Ended -> {
                val next = runCatching { EpisodeProgress.nextEpisode(ended.episodeId) }.getOrNull()
                logger.info { "playback ${ended.id}: ended (${outcome.reason}), next episode ${next ?: "none"}" }
                emit(Event(EventType.ENDED, ended, nextEpisodeId = next, reason = outcome.reason))
            }

            is PlaybackTracker.Outcome.Failed -> {
                val message = outcome.message + (status?.let { " (HTTP $it)" } ?: "")
                // early: mpv never got the video playing (no position, or "no audio or video data played")
                val early = entry.tracker.neverPlayed
                val ref = entry.ref
                if (ref != null && entry.attempt == 0 && (early || status in MpvLog.EXPIRED_STATUSES)) {
                    logger.warn { "playback ${ended.id}: $message; fetching the videos again" }
                    emit(Event(EventType.RETRYING, ended, message = message, httpStatus = status, failedVideo = ref))
                    pendingRetry = entry
                    retry(entry, ended, ref, message, status)
                    // CLOSED once the retry is decided
                    return ended
                }
                val next =
                    ref?.let { r ->
                        runCatching { AnimeVideos.cachedHosters(ended.episodeId) }.getOrNull()?.let { VideoChoices.next(it, r) }
                    }
                logger.warn { "playback ${ended.id}: $message${if (entry.attempt > 0) " (after fetching the videos again)" else ""}" }
                emit(
                    Event(
                        EventType.ERROR,
                        ended,
                        message = message,
                        httpStatus = status,
                        retried = entry.attempt > 0,
                        failedVideo = ref,
                        nextVideo = next?.ref,
                    ),
                )
            }

            PlaybackTracker.Outcome.Closed -> {
                Unit
            }
        }
        emit(Event(EventType.CLOSED, ended))
        return ended
    }

    /**
     * Fetches the failed session's episode videos again (in the background: a source can take a while), finds the
     * same video, and plays it from where the failed session was (its last position, else where it started), as
     * attempt 1. If the source fails, the video isn't there any more, or mpv can't start, ERROR (with the next video
     * to offer), then the failed session's CLOSED. A play or stop meanwhile cancels it ([cancelRetryLocked]).
     */
    private fun retry(
        entry: Live,
        ended: Session,
        ref: VideoRef,
        message: String,
        status: Int?,
    ) {
        Thread({
            var hosters: List<AnimeVideos.EpisodeHoster>? = null
            val found =
                runCatching {
                    runBlocking {
                        val fresh = AnimeVideos.fetchEpisodeVideos(ended.episodeId).also { hosters = it }
                        val position = VideoChoices.find(fresh, ref) ?: error("the video isn't among the episode's videos any more")
                        position to AnimeVideos.resolveVideo(ended.episodeId, position.hosterIndex, position.videoIndex)
                    }
                }
            synchronized(lock) {
                if (pendingRetry !== entry) return@Thread
                pendingRetry = null
                val failure =
                    found.fold(
                        onSuccess = { (position, video) ->
                            runCatching {
                                val start = ended.positionSeconds?.takeIf { it > 0 } ?: entry.startSeconds
                                // a session that fell back to a separate window stays there; otherwise the settings decide
                                val window = (entry.window as? LaunchWindow.Separate)?.takeIf { it.fallback != null }
                                val next =
                                    launch(
                                        ended.episodeId,
                                        ended.animeId,
                                        ended.title,
                                        video,
                                        start,
                                        position.ref,
                                        attempt = 1,
                                        window = window,
                                    )
                                logger.info {
                                    "playback ${ended.id}: fetched the videos again, playing ${video.videoTitle} as ${next.id} from ${start ?: 0.0} s"
                                }
                            }.exceptionOrNull()
                        },
                        onFailure = { it },
                    )
                if (failure != null) {
                    val reason = (failure as? MadoyomiException)?.message ?: failure.message ?: failure.javaClass.simpleName
                    val all = hosters ?: runCatching { AnimeVideos.cachedHosters(ended.episodeId) }.getOrNull()
                    val next = all?.let { VideoChoices.next(it, ref) }
                    logger.warn { "playback ${ended.id}: fetching the videos again didn't help: $reason" }
                    emit(
                        Event(
                            EventType.ERROR,
                            ended,
                            message = "$message. Fetching the videos again didn't help: $reason",
                            httpStatus = status,
                            retried = true,
                            failedVideo = ref,
                            nextVideo = next?.ref,
                        ),
                    )
                }
                emit(Event(EventType.CLOSED, ended))
            }
        }, "playback-retry-${ended.id}").apply { isDaemon = true }.start()
    }

    /** What the session's tracker does: saves into `EPISODE`, the watched mark, events, the external tracks. */
    private fun hooks(entry: Live) =
        object : PlaybackTracker.Hooks {
            private val id get() = entry.session.id
            private val episodeId get() = entry.session.episodeId

            override fun save(
                positionMillis: Long,
                durationMillis: Long,
            ) {
                runCatching { EpisodeProgress.save(episodeId, positionMillis, durationMillis) }
                    .onFailure { logger.warn(it) { "playback $id: could not save the progress" } }
            }

            override fun markWatched(): Boolean =
                runCatching { EpisodeProgress.markWatched(episodeId) }
                    .onFailure { logger.warn(it) { "playback $id: could not mark the episode watched" } }
                    .getOrDefault(false)

            override fun progress(snapshot: PlaybackTracker.Snapshot) {
                emit(Event(EventType.PROGRESS, entry.snapshot()))
                checkPicture(entry, snapshot)
            }

            override fun state(snapshot: PlaybackTracker.Snapshot) {
                // mpv reports several properties at once (all of them when observed): one STATE for a burst
                if (!entry.statePending.compareAndSet(false, true)) return
                scheduler.schedule({
                    entry.statePending.set(false)
                    if (!entry.finished) emit(Event(EventType.STATE, entry.snapshot()))
                }, STATE_EVENT_MILLIS, TimeUnit.MILLISECONDS)
            }

            override fun volumeChanged(volume: Double) = rememberVolume(volume)

            override fun clientMessage(args: List<String>) {
                if (args.first() != WATCH_IN_APP_MESSAGE || entry.window !is LaunchWindow.Separate) return
                val handle = PlayerWindowHost.handle()
                if (handle == null) {
                    entry.clientNow()?.command("show-text", "Madoyomi can't show video in its window here", 4000)
                    return
                }
                moveLater(entry, LaunchWindow.Embedded(handle), "watching in the app's window (mpv's key)")
            }

            override fun watched(snapshot: PlaybackTracker.Snapshot) {
                logger.info { "playback $id: episode $episodeId marked watched at ${snapshot.positionSeconds} s" }
                emit(Event(EventType.WATCHED, entry.snapshot()))
            }

            override fun fileLoaded() {
                val settings = PlayerSettingsStore.current()
                if (entry.keep == null && !TrackSelection.needed(entry.tracks, settings)) return
                entry.client.thenAccept { client -> addTracks(entry, client, settings) }
            }
        }

    /**
     * `sub-add`/`audio-add` for the video's external tracks, with their labels as titles (mpv loads them async, and
     * none is selected as it is added). Once all are loaded (or failed), the subtitle and audio track are chosen from
     * mpv's `track-list`, the file's own tracks included ([TrackSelection]: the settings' languages, else the default
     * rule), and set as `sid`/`aid`.
     */
    private fun addTracks(
        entry: Live,
        client: MpvIpcClient,
        settings: PlayerSettings,
    ) {
        val id = entry.session.id
        val adds =
            entry.tracks.map { track ->
                client.command(*track.command(select = false).toTypedArray(), async = true).handle { _, error ->
                    if (error != null && !client.isClosed) {
                        logger.warn {
                            "playback $id: mpv could not add the ${track.kind.name.lowercase()} track ${track.title}: ${error.message}"
                        }
                    }
                }
            }
        CompletableFuture
            .allOf(*adds.toTypedArray())
            .orTimeout(TRACKS_TIMEOUT_SECONDS, TimeUnit.SECONDS)
            .handle { _, _ ->
                client.command("get_property", "track-list").thenAccept { list ->
                    val selection = kept(entry.keep, list) ?: TrackSelection.choose(list, entry.tracks, settings)
                    apply(client, "sid", selection.subtitle, id)
                    apply(client, "aid", selection.audio, id)
                    if (selection.subtitle != TrackSelection.Choice.Keep || selection.audio != TrackSelection.Choice.Keep) {
                        logger.info { "playback $id: subtitles ${describe(selection.subtitle)}, audio ${describe(selection.audio)}" }
                    }
                }
            }
    }

    /** A moved session's tracks, found by their keys in the new mpv's `track-list`; null when it keeps none. */
    private fun kept(
        keep: Keep?,
        list: kotlinx.serialization.json.JsonElement?,
    ): TrackSelection.Selection? {
        keep ?: return null
        val tracks = PlaybackMedia.tracks(list)

        fun find(
            type: String,
            key: String?,
        ) = key?.let { k -> tracks.firstOrNull { it.type == type && it.key == k } }?.let { TrackSelection.Choice.Track(it.id) }
        return TrackSelection.Selection(
            subtitle = if (keep.subtitlesOff) TrackSelection.Choice.Off else find("sub", keep.subtitleKey) ?: TrackSelection.Choice.Keep,
            audio = find("audio", keep.audioKey) ?: TrackSelection.Choice.Keep,
        )
    }

    /**
     * In the app's window: once the session has played [PICTURE_CHECK_SECONDS] past its first position, a video track
     * must show a picture (`vo-configured`); otherwise mpv couldn't draw into the app's window, and the session plays
     * on in a separate window.
     */
    private fun checkPicture(
        entry: Live,
        snapshot: PlaybackTracker.Snapshot,
    ) {
        if (entry.window !is LaunchWindow.Embedded || entry.pictureChecked) return
        val position = snapshot.positionSeconds ?: return
        val first = entry.firstPosition ?: position.also { entry.firstPosition = it }
        if (position - first < PICTURE_CHECK_SECONDS) return
        entry.pictureChecked = true
        val media = snapshot.media
        if (media.hasVideo && media.videoShown != true) {
            moveLater(
                entry,
                LaunchWindow.Separate(PlayerWindowHost.NOT_SHOWN),
                "no picture in the app's window; playing in a separate window",
            )
        }
    }

    /** The volume set in either window, saved in the player settings a moment after the last change. */
    private fun rememberVolume(volume: Double) {
        val value = volume.roundToInt().coerceIn(0, PlayerSettings.MAX_VOLUME)
        volumeSave?.cancel(false)
        volumeSave =
            scheduler.schedule({
                runCatching { PlayerSettingsStore.update(PlayerSettings.Patch(volume = value)) }
                    .onFailure { logger.warn(it) { "could not save the volume" } }
            }, VOLUME_SAVE_MILLIS, TimeUnit.MILLISECONDS)
    }

    /** How long the external tracks may take to load before the selection is made without the slow ones. */
    private const val TRACKS_TIMEOUT_SECONDS = 30L

    private fun apply(
        client: MpvIpcClient,
        property: String,
        choice: TrackSelection.Choice,
        id: String,
    ) {
        val value: Any =
            when (choice) {
                TrackSelection.Choice.Keep -> return
                TrackSelection.Choice.Off -> "no"
                is TrackSelection.Choice.Track -> choice.id
            }
        client.command("set_property", property, value).whenComplete { _, error ->
            if (error != null && !client.isClosed) logger.warn { "playback $id: mpv could not set $property=$value: ${error.message}" }
        }
    }

    private fun describe(choice: TrackSelection.Choice): String =
        when (choice) {
            TrackSelection.Choice.Keep -> "as mpv chose"
            TrackSelection.Choice.Off -> "off"
            is TrackSelection.Choice.Track -> "track ${choice.id}"
        }

    /** Connects to the session's IPC pipe in the background, then observes the [PlaybackTracker.OBSERVED] properties. */
    private fun connectIpc(entry: Live) {
        val id = entry.session.id
        Thread({
            val client =
                MpvIpcClient.connect(
                    pipeName = entry.session.pipeName,
                    timeoutMillis = ipcConnectTimeoutMillis,
                    onEvent = { entry.tracker.onMessage(it) },
                    keepTrying = { entry.process.isAlive && !entry.finished },
                )
            when {
                client == null -> {
                    if (entry.process.isAlive &&
                        !entry.finished
                    ) {
                        logger.warn { "playback $id: mpv's IPC pipe never opened; no progress is saved" }
                    }
                }

                entry.finished || !entry.process.isAlive -> {
                    client.close()
                }

                else -> {
                    entry.client.complete(client)
                    logger.debug { "playback $id: IPC connected" }
                    // before the observations, whose first values are PROGRESS events
                    emit(Event(EventType.STARTED, entry.snapshot()))
                    PlaybackTracker.OBSERVED.forEachIndexed { i, name -> client.observe(i + 1, name) }
                }
            }
        }, "mpv-ipc-connect-$id").apply { isDaemon = true }.start()
    }

    /**
     * Ends the mpv processes that sessions of an earlier backend left running (that backend crashed or was killed),
     * matched by pid, executable and start time so a reused pid is never hit, and clears the sessions dir. Returns how
     * many were ended. Called once at startup.
     */
    fun reapOrphans(): Int {
        val dir = dirs().sessions
        var ended = 0
        dir.listFiles { f -> f.name.endsWith(".session") }.orEmpty().forEach { file ->
            val props = Properties()
            runCatching { file.reader(Charsets.UTF_8).use(props::load) }
            val pid = props.getProperty("pid")?.toLongOrNull()
            val handle = pid?.let { ProcessHandle.of(it).orElse(null) }
            if (handle != null && handle.isAlive && matches(handle, props)) {
                handle.descendants().forEach { it.destroy() }
                handle.destroy()
                ended++
                logger.info { "playback ${props.getProperty("id")}: ended the mpv (pid $pid) an earlier backend left running" }
            }
        }
        dir.listFiles { f -> f.name.endsWith(".session") || f.name.endsWith(".conf") }.orEmpty().forEach { it.delete() }
        return ended
    }

    private fun matches(
        handle: ProcessHandle,
        props: Properties,
    ): Boolean {
        val info = handle.info()
        val command = info.command().orElse(null) ?: return false
        if (!command.equals(props.getProperty("command"), ignoreCase = true)) return false
        val started = props.getProperty("startedAt")?.toLongOrNull()
        val actual = info.startInstant().orElse(null)?.toEpochMilli()
        return started == null || actual == null || started == actual
    }

    private fun writeRecord(
        file: File,
        id: String,
        process: Process,
    ) {
        val info = process.toHandle().info()
        val props = Properties()
        props.setProperty("id", id)
        props.setProperty("pid", process.pid().toString())
        info.command().ifPresent { props.setProperty("command", it) }
        info.startInstant().ifPresent { props.setProperty("startedAt", it.toEpochMilli().toString()) }
        runCatching { file.writer(Charsets.UTF_8).use { props.store(it, "Madoyomi playback session") } }
            .onFailure { logger.warn(it) { "playback $id: could not write ${file.path}" } }
    }

    private fun addShutdownHook() {
        if (!hookAdded.compareAndSet(false, true)) return
        Runtime.getRuntime().addShutdownHook(
            Thread({
                // no lock: a thread holding it may never let go during shutdown. onExit may not run any more, so the
                // session's files go here too
                // the last progress was saved at most 5 s ago: no database here, it may be shutting down too
                live?.let { entry ->
                    entry.finished = true
                    val quitSent = entry.clientNow()?.let { runCatching { it.command("quit") }.isSuccess } ?: false
                    val exited = quitSent && runCatching { entry.process.waitFor(2, TimeUnit.SECONDS) }.getOrDefault(false)
                    if (!exited) {
                        entry.process.destroy()
                        runCatching { entry.process.waitFor(2, TimeUnit.SECONDS) }
                    }
                    entry.files.forEach { it.delete() }
                }
            }, "playback-shutdown"),
        )
    }

    private fun clock(seconds: Double?): String {
        val total = (seconds ?: 0.0).toLong().coerceAtLeast(0)
        return if (total >= 3600) {
            "%d:%02d:%02d".format(total / 3600, total % 3600 / 60, total % 60)
        } else {
            "%d:%02d".format(total / 60, total % 60)
        }
    }

    private fun hostOf(url: String): String =
        if ("://" !in url) "a local file (a download)" else runCatching { URI(url).host }.getOrNull() ?: "(no host)"

    /** mpv's config dir, the sessions' files (`<data dir>/cache/player`) and mpv's log. */
    data class Dirs(
        val config: File,
        val sessions: File,
        val log: File,
    )

    fun dirs(): Dirs {
        val root = File(applicationDirs.dataRoot)
        val sessions = File(root, "cache/player").apply { mkdirs() }
        val logs = File(root, "logs").apply { mkdirs() }
        return Dirs(PlayerDirs.configDir(root), sessions, File(logs, "mpv.log"))
    }
}
