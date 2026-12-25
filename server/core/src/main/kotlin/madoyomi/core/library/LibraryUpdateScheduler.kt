package madoyomi.core.library

/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import io.github.oshai.kotlinlogging.KotlinLogging
import kotlinx.coroutines.runBlocking
import madoyomi.core.local.LocalVideoShelf
import madoyomi.exthost.ExtensionKind
import org.jetbrains.exposed.v1.jdbc.selectAll
import suwayomi.tachidesk.global.model.table.UserAccountTable
import suwayomi.tachidesk.server.database.dbTransaction
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import java.util.Date
import java.util.concurrent.Executors
import java.util.concurrent.ScheduledFuture
import java.util.concurrent.TimeUnit
import kotlin.math.abs

/**
 * The library update checks nobody pressed a button for, both kinds, every user's manga library. Both are off by
 * default (the user's decisions):
 *
 * - **The schedule** ([LibraryUpdateSettings.intervalHours]) runs at fixed clock times in the PC's time zone, as cron
 *   does: every 6 hours is 00:00, 06:00, 12:00 and 18:00. No other check moves it. A time that passed while the app was
 *   closed or the PC asleep is caught up once: [LibraryUpdateSettings.scheduleAnchorAt] says up to when the times are
 *   dealt with.
 * - **The check when the app opens** ([LibraryUpdateSettings.checkOnOpen]): once per app start, not when the shell
 *   restarts a crashed backend, and not within [RECENT_MS] of the last finished check.
 *
 * Neither runs sooner than [startupDelayMs] after the start (the extensions load first), so a time caught up then is
 * the check for that start too. A check that comes due while one runs is skipped.
 *
 * The clock is read at least every [TICK_MS] instead of sleeping until the next time: that follows daylight saving
 * time, a changed clock and a PC that slept, where a fixed delay would drift.
 *
 * `MADOYOMI_UPDATE_INTERVAL_SECONDS` (env) or `madoyomi.updateIntervalSeconds` (system property) replaces the clock
 * times with one every so many seconds while the schedule is on: for live checks with a short interval.
 */
object LibraryUpdateScheduler {
    private val logger = KotlinLogging.logger {}

    /** The longest time between two looks at the clock. */
    const val TICK_MS = 30_000L

    /** A look at the clock this far from when it was expected: the PC slept, or its clock was changed. */
    const val JUMP_MS = 60_000L

    /** Opening the app checks nothing when a check of any kind finished this recently (the user's decision). */
    const val RECENT_MS = 3_600_000L

    /** How long after the start (or after the PC wakes, for the network) a check waits. */
    @Volatile
    var startupDelayMs: Long = 60_000

    /** Tests: a time every so many milliseconds while the schedule is on, in place of the clock times. */
    @Volatile
    var intervalOverrideMs: Long? = null

    private val timer =
        Executors.newSingleThreadScheduledExecutor { r -> Thread(r, "madoyomi-library-update").apply { isDaemon = true } }
    private var tick: ScheduledFuture<*>? = null

    // the app was opened with the setting on, and its check hasn't been decided yet
    private var opening = false
    private var notBefore = 0L
    private var lookedAt = 0L

    /** Epoch milliseconds of the next scheduled check, or null while the schedule is off. */
    @Volatile
    var nextAt: Long? = null
        private set

    /**
     * Follows the settings from now on. [appOpened]: the user opened the app, rather than the shell restarting a
     * crashed backend. The setting is read here, so turning it on later counts from the next start.
     */
    fun start(appOpened: Boolean = false) {
        LibraryUpdateSettingsStore.onChange = { reschedule() }
        begin(appOpened)
        arm()
    }

    /** What [start] decides at [now], without the timer. */
    @Synchronized
    fun begin(
        appOpened: Boolean,
        now: Long = System.currentTimeMillis(),
    ) {
        val settings = LibraryUpdateSettingsStore.current()
        opening = appOpened && settings.checkOnOpen
        notBefore = now + startupDelayMs
        lookedAt = now
        // on without an anchor: nothing to catch up on yet
        if (times(settings) != null && settings.scheduleAnchorAt == 0L) LibraryUpdateSettingsStore.anchor(now)
        nextAt = next(now)
        logger.info { "library update: ${describe(settings)}, check when the app opens: $opening" }
    }

    /** Stops scheduling (tests). */
    @Synchronized
    fun stop() {
        tick?.cancel(false)
        tick = null
        opening = false
        notBefore = 0
        nextAt = null
        LibraryUpdateSettingsStore.onChange = null
    }

    /** After a new interval or a restored settings file: the times count from [now], earlier ones aren't caught up. */
    @Synchronized
    fun reschedule(now: Long = System.currentTimeMillis()) {
        if (times(LibraryUpdateSettingsStore.current()) != null) LibraryUpdateSettingsStore.anchor(now)
        lookedAt = now
        nextAt = next(now)
        logger.info { "library update: ${describe(LibraryUpdateSettingsStore.current())}" }
        arm()
    }

    /** Which check is due at [now], if any. Each is returned once. */
    @Synchronized
    fun due(now: Long): LibraryUpdater.Trigger? {
        if (abs(now - lookedAt) > TICK_MS + JUMP_MS) notBefore = now + startupDelayMs
        lookedAt = now
        var settings = LibraryUpdateSettingsStore.current()
        val times = times(settings)
        // the clock was set back: an anchor in the future would hold every time until then
        if (times != null && settings.scheduleAnchorAt > now) settings = LibraryUpdateSettingsStore.anchor(now)
        var trigger: LibraryUpdater.Trigger? = null
        if (now >= notBefore) {
            // turned off again meanwhile: no check
            val opened = opening && settings.checkOnOpen
            opening = false
            if (times != null && times.last(now) > settings.scheduleAnchorAt) {
                LibraryUpdateSettingsStore.anchor(now)
                trigger = LibraryUpdater.Trigger.SCHEDULED
            } else if (opened) {
                if (now - settings.lastCheckAt in 0 until RECENT_MS) {
                    logger.info { "no library update for opening the app: the last one finished at ${Date(settings.lastCheckAt)}" }
                } else {
                    trigger = LibraryUpdater.Trigger.APP_OPENED
                }
            }
        }
        nextAt = next(now)
        return trigger
    }

    // the next look at the clock: at the next time, or a tick from now; none with nothing to wait for
    @Synchronized
    private fun arm() {
        tick?.cancel(false)
        val now = System.currentTimeMillis()
        val until = listOfNotNull(nextAt, notBefore.takeIf { opening }).minOrNull()
        tick = until?.let { timer.schedule(::look, (it - now).coerceIn(1, TICK_MS), TimeUnit.MILLISECONDS) }
    }

    private fun look() {
        try {
            due(System.currentTimeMillis())?.let(::check)
        } catch (e: Exception) {
            logger.error(e) { "library update failed to start" }
        } finally {
            arm()
        }
    }

    private fun check(trigger: LibraryUpdater.Trigger) {
        if (LibraryUpdater.status.value.running) return logger.info { "library update ($trigger) skipped: a check is running" }
        val users = dbTransaction { UserAccountTable.selectAll().map { it[UserAccountTable.id].value } }
        val targets =
            listOf(LibraryUpdater.Target(ExtensionKind.ANIME)) + users.map { LibraryUpdater.Target(ExtensionKind.MANGA, userId = it) }
        // the titles the folders have now, before their episodes are checked
        runCatching { runBlocking { LocalVideoShelf.sync(newEpisodes = false) } }
            .onFailure { logger.warn(it) { "library update: the local videos couldn't be read" } }
        LibraryUpdater.start(targets, trigger)
    }

    // --- the schedule's times ---

    /** The times of a schedule, in epoch milliseconds. */
    interface Times {
        /** The last one at or before [now]. */
        fun last(now: Long): Long

        /** The first one after [now]. */
        fun next(now: Long): Long
    }

    /**
     * Every [hours] from midnight, on the clock of [zone]. Where daylight saving time skips a time, it is an hour
     * later that day; one that comes twice counts the first time.
     */
    class ClockTimes(
        private val hours: Int,
        private val zone: ZoneId,
    ) : Times {
        override fun last(now: Long): Long = day(now).let { on(it.minusDays(1)) + on(it) }.last { it <= now }

        override fun next(now: Long): Long = day(now).let { on(it) + on(it.plusDays(1)) }.first { it > now }

        private fun day(at: Long): LocalDate = Instant.ofEpochMilli(at).atZone(zone).toLocalDate()

        private fun on(day: LocalDate): List<Long> =
            (0 until 24 step hours).map {
                day
                    .atTime(it, 0)
                    .atZone(zone)
                    .toInstant()
                    .toEpochMilli()
            }
    }

    private class EveryMs(
        private val interval: Long,
    ) : Times {
        override fun last(now: Long): Long = now - now % interval

        override fun next(now: Long): Long = last(now) + interval
    }

    /** The times of [settings]' schedule, or null while it is off. */
    private fun times(settings: LibraryUpdateSettings): Times? {
        if (settings.intervalHours == 0) return null
        val ms =
            intervalOverrideMs
                ?: (System.getProperty("madoyomi.updateIntervalSeconds") ?: System.getenv("MADOYOMI_UPDATE_INTERVAL_SECONDS"))
                    ?.toLongOrNull()
                    ?.takeIf { it > 0 }
                    ?.times(1000)
        return ms?.let(::EveryMs) ?: ClockTimes(settings.intervalHours, ZoneId.systemDefault())
    }

    // when the next scheduled check runs: a missed time (or one too close to the start) as soon as a check may
    private fun next(now: Long): Long? {
        val settings = LibraryUpdateSettingsStore.current()
        val times = times(settings) ?: return null
        val missed = times.last(now) > settings.scheduleAnchorAt
        return if (missed) maxOf(now, notBefore) else maxOf(times.next(now), notBefore)
    }

    private fun describe(settings: LibraryUpdateSettings): String =
        nextAt?.let { "scheduled every ${settings.intervalHours} h, next at ${Date(it)}" } ?: "not scheduled"
}
