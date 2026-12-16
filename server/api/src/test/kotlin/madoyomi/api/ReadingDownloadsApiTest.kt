package madoyomi.api

/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.JsonObject
import madoyomi.core.anime.FakeAnimeSource
import madoyomi.core.anime.model.table.AnimeTable
import madoyomi.core.anime.model.table.EpisodeTable
import madoyomi.core.downloads.AnimeDownloads
import madoyomi.core.downloads.DownloadQueue
import madoyomi.core.downloads.DownloadSettings
import madoyomi.core.downloads.DownloadSettingsStore
import madoyomi.core.downloads.EpisodeDownloadMethod
import madoyomi.core.downloads.EpisodeDownloadTable
import madoyomi.core.downloads.ReadingDownloads
import madoyomi.core.player.PlaybackSessions
import madoyomi.exthost.ExtensionKind
import org.jetbrains.exposed.v1.core.eq
import org.jetbrains.exposed.v1.jdbc.insert
import org.jetbrains.exposed.v1.jdbc.insertAndGetId
import org.jetbrains.exposed.v1.jdbc.update
import org.junit.jupiter.api.AfterEach
import org.junit.jupiter.api.BeforeEach
import suwayomi.tachidesk.manga.model.table.ChapterTable
import suwayomi.tachidesk.manga.model.table.ChapterUserTable
import suwayomi.tachidesk.manga.model.table.MangaTable
import suwayomi.tachidesk.manga.model.table.MangaUserTable
import suwayomi.tachidesk.server.database.dbTransaction
import java.io.File
import java.nio.file.Files
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertTrue

/**
 * Download ahead and delete after reading or watching ([ReadingDownloads], since 0.4.0): the settings through GraphQL;
 * an episode's playback STARTED queues the next unwatched ones of a library title and its CLOSED deletes a watched,
 * unbookmarked download; the reader's `readerOpenedChapter` and `readerLeftChapter`. The queue isn't started, so what
 * is queued stays queued.
 */
class ReadingDownloadsApiTest : AnimeApiTest() {
    private lateinit var root: File
    private val source = FakeAnimeSource(7_801L)

    @BeforeEach
    fun fresh() {
        runBlocking { DownloadQueue.stop() }
        root = Files.createTempDirectory("madoyomi-downloads").toFile()
        AnimeDownloads.downloadsRootOverride = root
        DownloadSettingsStore.fileOverride = Files.createTempFile("downloads", ".json").toFile().also { it.delete() }
        DownloadSettingsStore.reload()
        register(source)
    }

    @AfterEach
    fun drop() {
        root.deleteRecursively()
        AnimeDownloads.downloadsRootOverride = null
        DownloadSettingsStore.fileOverride?.delete()
        DownloadSettingsStore.fileOverride = null
        DownloadSettingsStore.reload()
    }

    private fun settings(input: String) =
        graphql("mutation { setDownloadSettings(input: {$input}) { settings { downloadAhead deleteAfterReading deleteAfterWatching } } }")

    private fun queued(kind: ExtensionKind) = DownloadQueue.items(kind).map { it.itemId }

    /** A library anime with [count] episodes; returns its id and the episodes' ids in order. */
    private fun anime(
        count: Int,
        inLibrary: Boolean = true,
    ): Pair<Int, List<Int>> {
        val animeId = animeRow(source.id, "/show-$count-$inLibrary", initialized = true)
        dbTransaction { AnimeTable.update({ AnimeTable.id eq animeId }) { it[AnimeTable.inLibrary] = inLibrary } }
        return animeId to (1..count).map { episodeRow(animeId, "/show-$count-$inLibrary/$it", it) }
    }

    private fun downloaded(
        animeId: Int,
        episodeId: Int,
    ): File {
        val file = File(root, "anime/show/$episodeId.mp4").also { it.parentFile.mkdirs() }
        file.writeBytes(ByteArray(16))
        dbTransaction {
            EpisodeDownloadTable.insert {
                it[episode] = episodeId
                it[anime] = animeId
                it[path] = "anime/show/$episodeId.mp4"
                it[method] = EpisodeDownloadMethod.DIRECT
            }
        }
        return file
    }

    private fun event(
        type: PlaybackSessions.EventType,
        episodeId: Int,
        animeId: Int,
        reason: String? = null,
    ) = PlaybackSessions.Event(
        type,
        PlaybackSessions.Session(
            id = "s-$episodeId",
            episodeId = episodeId,
            animeId = animeId,
            title = "Show",
            videoTitle = "Main",
            pipeName = "pipe",
            pid = 1,
            startedAt = 0,
            state = PlaybackSessions.State.EXITED,
            exitCode = 0,
            endedAt = 1,
        ),
        reason = reason,
    )

    @Test
    fun `the settings are off by default and download ahead takes only its choices`() {
        val defaults =
            graphql(
                "{ downloadSettings { downloadAhead deleteAfterReading deleteAfterWatching } }",
            ).assertNoErrors().dataPath("downloadSettings")
        assertEquals(mapOf("downloadAhead" to 0, "deleteAfterReading" to false, "deleteAfterWatching" to false), defaults)
        settings("downloadAhead: 3, deleteAfterReading: true, deleteAfterWatching: true").assertNoErrors()
        assertEquals(
            DownloadSettings(downloadAhead = 3, deleteAfterReading = true, deleteAfterWatching = true),
            DownloadSettingsStore.current(),
        )
        assertEquals("BAD_REQUEST", settings("downloadAhead: 4").errorCode)
        assertEquals(3, DownloadSettingsStore.current().downloadAhead)
    }

    @Test
    fun `playing an episode queues the next unwatched ones of a library title, skipping downloaded and queued ones`() {
        val (animeId, episodes) = anime(8)
        runBlocking { ReadingDownloads.onPlayback(event(PlaybackSessions.EventType.STARTED, episodes[0], animeId)) }
        assertEquals(emptyList(), queued(ExtensionKind.ANIME), "off by default")

        DownloadSettingsStore.update(DownloadSettings.Patch(downloadAhead = 3))
        dbTransaction { EpisodeTable.update({ EpisodeTable.id eq episodes[1] }) { it[watched] = true } }
        downloaded(animeId, episodes[2])
        runBlocking { ReadingDownloads.onPlayback(event(PlaybackSessions.EventType.STARTED, episodes[0], animeId)) }
        // the next three unwatched are 3, 4 and 5 (2 is watched); 3 is downloaded
        assertEquals(listOf(episodes[3], episodes[4]), queued(ExtensionKind.ANIME))

        runBlocking { ReadingDownloads.onPlayback(event(PlaybackSessions.EventType.STARTED, episodes[3], animeId)) }
        assertEquals(listOf(episodes[3], episodes[4], episodes[5], episodes[6]), queued(ExtensionKind.ANIME))

        val (other, notSaved) = anime(3, inLibrary = false)
        assertEquals(0, ReadingDownloads.ahead(ExtensionKind.ANIME, 1, notSaved[0]), "not in the library: $other")
    }

    @Test
    fun `a watched episode's download is deleted when its playback closes, unless bookmarked, moved on or still playing`() {
        val (animeId, episodes) = anime(3)
        val files = episodes.associateWith { downloaded(animeId, it) }
        dbTransaction { EpisodeTable.update({ EpisodeTable.id eq episodes[0] }) { it[watched] = true } }
        runBlocking { ReadingDownloads.onPlayback(event(PlaybackSessions.EventType.CLOSED, episodes[0], animeId)) }
        assertTrue(files.getValue(episodes[0]).isFile, "off by default")

        DownloadSettingsStore.update(DownloadSettings.Patch(deleteAfterWatching = true))
        runBlocking { ReadingDownloads.onPlayback(event(PlaybackSessions.EventType.CLOSED, episodes[0], animeId, PlaybackSessions.MOVED)) }
        assertTrue(files.getValue(episodes[0]).isFile, "it plays on in the other window")
        runBlocking { ReadingDownloads.onPlayback(event(PlaybackSessions.EventType.CLOSED, episodes[0], animeId)) }
        assertFalse(files.getValue(episodes[0]).exists())
        assertEquals(setOf(episodes[1], episodes[2]), AnimeDownloads.downloadedIds(episodes))

        // not watched; watched but bookmarked
        dbTransaction {
            EpisodeTable.update({ EpisodeTable.id eq episodes[2] }) {
                it[watched] = true
                it[bookmark] = true
            }
        }
        runBlocking { ReadingDownloads.onPlayback(event(PlaybackSessions.EventType.CLOSED, episodes[1], animeId)) }
        runBlocking { ReadingDownloads.onPlayback(event(PlaybackSessions.EventType.CLOSED, episodes[2], animeId)) }
        assertEquals(setOf(episodes[1], episodes[2]), AnimeDownloads.downloadedIds(episodes))
    }

    @Test
    fun `the reader queues the chapters ahead of a library manga, and leaves an unread one's download`() {
        val (mangaId, chapters) =
            dbTransaction {
                val mangaId =
                    MangaTable
                        .insertAndGetId {
                            it[url] = "/manga"
                            it[title] = "A Manga"
                            it[initialized] = true
                            it[sourceReference] = 7_802L
                            it[memo] = JsonObject(emptyMap())
                        }.value
                mangaId to
                    (1..5).map { order ->
                        ChapterTable
                            .insertAndGetId {
                                it[url] = "/manga/$order"
                                it[name] = "Chapter $order"
                                it[chapter_number] = order.toFloat()
                                it[sourceOrder] = order
                                it[manga] = mangaId
                                it[memo] = JsonObject(emptyMap())
                            }.value
                    }
            }

        fun opened(id: Int) =
            graphql(
                "mutation { readerOpenedChapter(input: {chapterId: $id}) { queued } }",
            ).assertNoErrors().dataPath("readerOpenedChapter", "queued")
        DownloadSettingsStore.update(DownloadSettings.Patch(downloadAhead = 2, deleteAfterReading = true))
        assertEquals(0, opened(chapters[0]), "not in the library")

        dbTransaction {
            MangaUserTable.insert {
                it[manga] = mangaId
                it[user] = 1
                it[inLibrary] = true
            }
            ChapterUserTable.insert {
                it[chapter] = chapters[1]
                it[user] = 1
                it[isRead] = true
            }
        }
        assertEquals(2, opened(chapters[0]))
        assertEquals(listOf(chapters[2], chapters[3]), queued(ExtensionKind.MANGA))

        dbTransaction { ChapterTable.update({ ChapterTable.id eq chapters[0] }) { it[isDownloaded] = true } }
        val left = graphql("mutation { readerLeftChapter(input: {chapterId: ${chapters[0]}}) { deleted } }").assertNoErrors()
        assertEquals(false, left.dataPath("readerLeftChapter", "deleted"), "not read")
    }
}
