package madoyomi.api

/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import android.app.Application
import android.content.Context
import de.neonew.exposed.migrations.loadMigrationsFrom
import de.neonew.exposed.migrations.runMigrations
import eu.kanade.tachiyomi.animesource.model.AnimeUpdateStrategy
import eu.kanade.tachiyomi.animesource.model.FetchType
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.withTimeout
import kotlinx.serialization.ExperimentalSerializationApi
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.protobuf.ProtoBuf
import madoyomi.core.anime.AnimeCategories
import madoyomi.core.anime.AnimeGetSource
import madoyomi.core.anime.FakeAnimeSource
import madoyomi.core.anime.model.table.AnimeCategoryAnimeTable
import madoyomi.core.anime.model.table.AnimeCategoryTable
import madoyomi.core.anime.model.table.AnimeHistoryTable
import madoyomi.core.anime.model.table.AnimeTable
import madoyomi.core.anime.model.table.EpisodeTable
import madoyomi.core.backup.AniyomiAnime
import madoyomi.core.backup.AniyomiAnimeHistory
import madoyomi.core.backup.AniyomiAnimeSource
import madoyomi.core.backup.AniyomiCategory
import madoyomi.core.backup.AniyomiEpisode
import madoyomi.core.backup.BackupFiles
import madoyomi.core.backup.BackupScheduler
import madoyomi.core.backup.BackupSettingsStore
import madoyomi.core.backup.MadoyomiBackup
import madoyomi.core.backup.MadoyomiBackupExport
import madoyomi.core.backup.MadoyomiBackupRestore
import madoyomi.core.backup.RestoreState
import madoyomi.core.backup.TachibkRepo
import madoyomi.core.backup.TachibkRepoLists
import madoyomi.core.downloads.DownloadSettings
import madoyomi.core.downloads.DownloadSettingsStore
import madoyomi.core.extension.ExtensionFiles
import madoyomi.core.extension.ExtensionLoadGate
import madoyomi.core.extension.SignatureTrust
import madoyomi.core.extension.SignatureTrustOrigin
import madoyomi.core.extension.TestApks
import madoyomi.core.extension.TestRepo
import madoyomi.core.extension.TrustedSignatureTable
import madoyomi.core.library.LibraryUpdateSettings
import madoyomi.core.library.LibraryUpdateSettingsStore
import madoyomi.core.local.LocalVideoFolders
import madoyomi.core.player.PlayerSettings
import madoyomi.core.player.PlayerSettingsStore
import madoyomi.core.reader.ReaderSettings
import madoyomi.core.reader.ReaderSettingsStore
import madoyomi.core.repo.ListingSource
import madoyomi.exthost.ExtensionKind
import org.jetbrains.exposed.v1.core.DatabaseConfig
import org.jetbrains.exposed.v1.core.ExperimentalKeywordApi
import org.jetbrains.exposed.v1.core.and
import org.jetbrains.exposed.v1.core.eq
import org.jetbrains.exposed.v1.core.innerJoin
import org.jetbrains.exposed.v1.jdbc.Database
import org.jetbrains.exposed.v1.jdbc.insert
import org.jetbrains.exposed.v1.jdbc.insertAndGetId
import org.jetbrains.exposed.v1.jdbc.selectAll
import org.jetbrains.exposed.v1.jdbc.transactions.TransactionManager
import org.jetbrains.exposed.v1.jdbc.update
import org.jetbrains.exposed.v1.jdbc.upsert
import org.junit.jupiter.api.AfterEach
import org.junit.jupiter.api.BeforeEach
import suwayomi.tachidesk.manga.impl.backup.proto.ProtoBackupExport
import suwayomi.tachidesk.manga.impl.backup.proto.models.BackupManga
import suwayomi.tachidesk.manga.impl.backup.proto.models.BackupSource
import suwayomi.tachidesk.manga.impl.util.PackageTools
import suwayomi.tachidesk.manga.impl.util.source.GetSource
import suwayomi.tachidesk.manga.model.table.CategoryMangaTable
import suwayomi.tachidesk.manga.model.table.CategoryTable
import suwayomi.tachidesk.manga.model.table.ChapterTable
import suwayomi.tachidesk.manga.model.table.ChapterUserTable
import suwayomi.tachidesk.manga.model.table.ExtensionTable
import suwayomi.tachidesk.manga.model.table.MangaTable
import suwayomi.tachidesk.manga.model.table.MangaUserTable
import suwayomi.tachidesk.manga.model.table.SourceTable
import suwayomi.tachidesk.server.ServerConfig
import suwayomi.tachidesk.server.database.dbTransaction
import suwayomi.tachidesk.server.serverConfig
import uy.kohesive.injekt.Injekt
import uy.kohesive.injekt.api.get
import java.io.File
import java.util.UUID
import java.util.zip.GZIPOutputStream
import kotlin.io.path.ExperimentalPathApi
import kotlin.io.path.createTempDirectory
import kotlin.io.path.deleteRecursively
import kotlin.io.path.div
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNotNull
import kotlin.test.assertTrue
import kotlin.time.Duration.Companion.seconds

/**
 * `.madoyomi-backup` files (`madoyomi.core.backup`) through the GraphQL API: the round trip from a data
 * dir with both kinds into a fresh database, field by field, the extension reinstalled from its repo; merge against
 * replace; an extension no repo lists; a file that isn't a backup; the schedule's pruning; a `.tachibk`'s manga part, an
 * Aniyomi one's anime, and a `.tachibk`'s repos and the extensions found for its sources.
 */
class BackupRestoreApiTest : AnimeApiTest() {
    private lateinit var dir: File
    private val freshDatabases = mutableListOf<Database>()
    private val anime = FakeSourceIds.ANIME

    private object FakeSourceIds {
        const val ANIME = 7_700L
    }

    @BeforeEach
    fun setUpBackups() {
        dir = createTempDirectory("madoyomi-backups").toFile()
        BackupFiles.dirOverride = File(dir, "backups")
        useFreshSettingsFiles()
    }

    @AfterEach
    fun tearDownBackups() {
        BackupFiles.dirOverride = null
        listOf<() -> Unit>(
            { ReaderSettingsStore.fileOverride = null },
            { LibraryUpdateSettingsStore.fileOverride = null },
            { DownloadSettingsStore.fileOverride = null },
            { BackupSettingsStore.fileOverride = null },
            { LocalVideoFolders.fileOverride = null },
        ).forEach { it() }
        ReaderSettingsStore.reload()
        LibraryUpdateSettingsStore.reload()
        DownloadSettingsStore.reload()
        BackupSettingsStore.reload()
        LocalVideoFolders.reload()
        BackupScheduler.stop()
        sourcePrefs(MANGAPILL_SOURCE).edit().clear().apply()
        dir.deleteRecursively()
        freshDatabases.forEach { TransactionManager.closeAndUnregister(it) }
        freshDatabases.clear()
    }

    private fun useFreshSettingsFiles() {
        val settings = File(dir, "settings-${UUID.randomUUID()}").also { it.mkdirs() }
        ReaderSettingsStore.fileOverride = File(settings, ReaderSettingsStore.FILE_NAME)
        LibraryUpdateSettingsStore.fileOverride = File(settings, LibraryUpdateSettingsStore.FILE_NAME)
        DownloadSettingsStore.fileOverride = File(settings, DownloadSettingsStore.FILE_NAME)
        BackupSettingsStore.fileOverride = File(settings, BackupSettingsStore.FILE_NAME)
        LocalVideoFolders.fileOverride = File(settings, LocalVideoFolders.FILE_NAME)
        ReaderSettingsStore.reload()
        LibraryUpdateSettingsStore.reload()
        DownloadSettingsStore.reload()
        BackupSettingsStore.reload()
        LocalVideoFolders.reload()
    }

    /** A new empty database with every migration, nothing loaded, no extension files, default settings files. */
    @OptIn(ExperimentalKeywordApi::class, ExperimentalPathApi::class)
    private fun freshInstall() {
        val database =
            Database.connect(
                "jdbc:h2:mem:madoyomi-fresh-${UUID.randomUUID()};DB_CLOSE_DELAY=-1",
                "org.h2.Driver",
                databaseConfig =
                    DatabaseConfig {
                        useNestedTransactions = true
                        preserveKeywordCasing = false
                    },
            )
        runMigrations(loadMigrationsFrom("suwayomi.tachidesk.server.database.migration", ServerConfig::class.java), database)
        TransactionManager.defaultDatabase = database
        freshDatabases += database
        GetSource.unregisterAllSources()
        AnimeGetSource.unregisterAllSources()
        PackageTools.jarLoaderMap.values.forEach { it.close() }
        PackageTools.jarLoaderMap.clear()
        ExtensionLoadGate.clear()
        ExtensionKind.entries.forEach { (ExtensionFiles.extensionsRoot / it.dirName).deleteRecursively() }
        serverConfig.extensionStores.value = emptyList()
        useFreshSettingsFiles()
        sourcePrefs(MANGAPILL_SOURCE).edit().clear().apply()
    }

    private fun sourcePrefs(id: Long) = Injekt.get<Application>().getSharedPreferences("source_$id", Context.MODE_PRIVATE)

    // --- seeding ---

    private fun installMangaPill(): TestApks.Apk {
        val apk = TestApks.apk(TestApks.MANGAPILL)
        val repo = TestRepo(repoServer.routes, ExtensionKind.MANGA, "${repoServer.base}/manga-${UUID.randomUUID()}", apk.hash)
        repo.serve(TestRepo.Entry(apk))
        graphql(
            """
            mutation(${'$'}url: String!) {
                addExtensionStore(input: {indexUrl: ${'$'}url, type: MANGA, format: JSON}) { extensionStore { indexUrl } }
            }
            """.trimIndent(),
            mapOf("url" to repo.listUrl),
        ).assertNoErrors()
        graphql("""mutation { updateExtension(input: {id: "${apk.pkg}", patch: {install: true}}) { extension { isInstalled } } }""")
            .assertNoErrors()
        return apk
    }

    private fun mangaRow(
        title: String,
        source: Long = MANGAPILL_SOURCE,
    ): Int =
        dbTransaction {
            MangaTable
                .insertAndGetId {
                    it[url] = "/manga/$title"
                    it[this.title] = title
                    it[initialized] = true
                    it[sourceReference] = source
                    it[description] = "About $title"
                    it[memo] = JsonObject(emptyMap())
                }.value
        }

    private fun inMangaLibrary(
        manga: Int,
        at: Long,
    ) = dbTransaction {
        MangaUserTable.upsert(MangaUserTable.user, MangaUserTable.manga) {
            it[user] = USER
            it[this.manga] = manga
            it[inLibrary] = true
            it[inLibraryAt] = at
        }
    }

    private fun chapterRow(
        manga: Int,
        order: Int,
        read: Boolean = false,
        page: Int = 0,
        lastReadAt: Long = 0,
    ): Int =
        dbTransaction {
            val id =
                ChapterTable
                    .insertAndGetId {
                        it[url] = "/manga/$manga/ch/$order"
                        it[name] = "Chapter $order"
                        it[chapter_number] = order.toFloat()
                        it[sourceOrder] = order
                        it[pageCount] = 20
                        it[fetchedAt] = 1_700_000_000L + order
                        it[this.manga] = manga
                    }.value
            ChapterUserTable.insert {
                it[chapter] = id
                it[user] = USER
                it[isRead] = read
                it[lastPageRead] = page
                it[this.lastReadAt] = lastReadAt
            }
            id
        }

    private fun mangaCategory(
        name: String,
        order: Int,
        includeInUpdate: Int = -1,
    ): Int =
        dbTransaction {
            CategoryTable
                .insertAndGetId {
                    it[CategoryTable.name] = name
                    it[CategoryTable.order] = order
                    it[user] = USER
                    it[CategoryTable.includeInUpdate] = includeInUpdate
                }.value
        }

    private fun animeInLibrary(
        id: Int,
        at: Long,
    ) = dbTransaction {
        AnimeTable.update({ AnimeTable.id eq id }) {
            it[inLibrary] = true
            it[addedAt] = at
            it[initialized] = true
            it[description] = "About $id"
        }
    }

    private fun episode(
        id: Int,
        watched: Boolean = false,
        position: Long = 0,
        total: Long = 0,
        lastSeen: Long = 0,
    ) = dbTransaction {
        EpisodeTable.update({ EpisodeTable.id eq id }) {
            it[EpisodeTable.watched] = watched
            it[lastSecondSeen] = position
            it[totalSeconds] = total
            it[fetchedAt] = 1_700_000_000L + id
        }
        if (lastSeen > 0) {
            AnimeHistoryTable.upsert(AnimeHistoryTable.episode) {
                it[episode] = id
                it[AnimeHistoryTable.lastSeen] = lastSeen
            }
        }
    }

    private fun animeCategory(
        name: String,
        meta: Map<String, String> = emptyMap(),
    ): Int {
        val id = AnimeCategories.create(name)
        dbTransaction {
            AnimeCategoryTable.update({ AnimeCategoryTable.id eq id }) {
                it[AnimeCategoryTable.meta] = JsonObject(meta.mapValues { (_, v) -> JsonPrimitive(v) })
            }
        }
        return id
    }

    private fun assign(
        animeId: Int,
        categoryId: Int,
    ) = dbTransaction {
        AnimeCategoryAnimeTable.insert {
            it[category] = categoryId
            it[anime] = animeId
        }
    }

    /** Both kinds' library with every kind of mark; returns the anime ids (a library entry, its season, another). */
    private fun seedLibrary(): List<Int> {
        // anime: a Seasons entry with one season, and a plain entry
        val parent = animeRow(anime, "/a/parent", "Parent")
        val season = animeRow(anime, "/a/parent/s1", "Parent S1")
        dbTransaction {
            AnimeTable.update({ AnimeTable.id eq season }) {
                it[parentId] = parent
                it[seasonSourceOrder] = 1
                it[seasonNumber] = 1.0
            }
        }
        val other = animeRow(anime, "/a/other", "Other")
        animeInLibrary(parent, 1_700_000_100)
        animeInLibrary(other, 1_700_000_200)
        val s1 = episodeRow(season, "/a/parent/s1/e1", 1)
        val s2 = episodeRow(season, "/a/parent/s1/e2", 2)
        val o1 = episodeRow(other, "/a/other/e1", 1)
        val o2 = episodeRow(other, "/a/other/e2", 2)
        episode(s1, watched = true, position = 1400, total = 1420, lastSeen = 1_700_001_000)
        episode(s2, position = 300, total = 1420, lastSeen = 1_700_002_000)
        episode(o1)
        episode(o2, watched = true)
        dbTransaction { EpisodeTable.update({ EpisodeTable.id eq o1 }) { it[bookmark] = true } }
        val watching = animeCategory("Watching", mapOf("madoyomi.library.sort" to "title:desc"))
        val later = animeCategory("Later")
        dbTransaction { AnimeCategoryTable.update({ AnimeCategoryTable.id eq later }) { it[includeInUpdate] = 0 } }
        assign(parent, watching)
        assign(other, watching)
        assign(other, later)

        // manga: two library entries, one with a reader setting in its meta, two categories
        val kingdom = mangaRow("Kingdom")
        val osora = mangaRow("Osora")
        inMangaLibrary(kingdom, 1_700_000_300)
        inMangaLibrary(osora, 1_700_000_400)
        chapterRow(kingdom, 1, read = true, page = 19, lastReadAt = 1_700_003_000)
        chapterRow(kingdom, 2, page = 7, lastReadAt = 1_700_004_000)
        chapterRow(osora, 1)
        val reading = mangaCategory("Reading", 1)
        mangaCategory("Paused", 2, includeInUpdate = 0)
        dbTransaction {
            CategoryMangaTable.insert {
                it[category] = reading
                it[manga] = kingdom
                it[user] = USER
            }
            CategoryTable.update({ CategoryTable.id eq reading }) { it[isDefault] = true }
        }
        graphql(
            """mutation { setMangaMeta(input: {meta: {mangaId: $kingdom, key: "madoyomi.reader.mode", value: "webtoon"}}) { meta { key } } }""",
        ).assertNoErrors()
        graphql(
            """mutation { setCategoryMeta(input: {meta: {categoryId: $reading, key: "madoyomi.library.sort", value: "unread:desc"}}) { meta { key } } }""",
        ).assertNoErrors()
        return listOf(parent, season, other)
    }

    private fun seedSettings() {
        LibraryUpdateSettingsStore.update(LibraryUpdateSettings.Patch(skipUnseen = true, intervalHours = 12))
        ReaderSettingsStore.update(ReaderSettings.Patch(pageCacheLimitMb = 512))
        DownloadSettingsStore.update(DownloadSettings.Patch(maxParallel = 2))
        BackupSettingsStore.update(
            madoyomi.core.backup.BackupSettings
                .Patch(keep = 3),
        )
        BackupScheduler.stop()
        sourcePrefs(MANGAPILL_SOURCE)
            .edit()
            .putString("pref_quality", "high")
            .putString("__PRIVATE_token", "secret")
            .apply()
    }

    // --- the state compared ---

    private val json = Json

    private fun settingsSnapshot(): Map<String, Any?> =
        MadoyomiBackupExport.settingsFiles().mapValues { (_, file) ->
            if (!file.isFile) null else (json.parseToJsonElement(file.readText()) as JsonObject) - "scheduleAnchorAt"
        }

    private fun snapshot(): Map<String, Any?> =
        dbTransaction {
            val urlById = AnimeTable.selectAll().associate { it[AnimeTable.id].value to it[AnimeTable.url] }
            val history =
                AnimeHistoryTable.selectAll().associate { it[AnimeHistoryTable.episode].value to it[AnimeHistoryTable.lastSeen] }
            val animeCategoryNames =
                AnimeCategoryTable.selectAll().associate {
                    it[AnimeCategoryTable.id].value to
                        it[AnimeCategoryTable.name]
                }
            val animeMembership =
                AnimeCategoryAnimeTable.selectAll().groupBy(
                    { urlById[it[AnimeCategoryAnimeTable.anime].value] },
                    { animeCategoryNames[it[AnimeCategoryAnimeTable.category].value] },
                )
            val anime =
                AnimeTable.selectAll().sortedBy { it[AnimeTable.url] }.map { a ->
                    val episodes =
                        EpisodeTable
                            .selectAll()
                            .where { EpisodeTable.anime eq a[AnimeTable.id].value }
                            .sortedBy { it[EpisodeTable.url] }
                            .map { e ->
                                listOf(
                                    e[EpisodeTable.url],
                                    e[EpisodeTable.name],
                                    e[EpisodeTable.sourceOrder],
                                    e[EpisodeTable.watched],
                                    e[EpisodeTable.bookmark],
                                    e[EpisodeTable.lastSecondSeen],
                                    e[EpisodeTable.totalSeconds],
                                    e[EpisodeTable.fetchedAt],
                                    history[e[EpisodeTable.id].value],
                                )
                            }
                    listOf(
                        a[AnimeTable.sourceReference],
                        a[AnimeTable.url],
                        a[AnimeTable.title],
                        a[AnimeTable.inLibrary],
                        a[AnimeTable.addedAt],
                        a[AnimeTable.description],
                        a[AnimeTable.parentId]?.value?.let(urlById::get),
                        a[AnimeTable.seasonSourceOrder],
                        a[AnimeTable.seasonNumber],
                        animeMembership[a[AnimeTable.url]].orEmpty().sortedBy { it },
                        episodes,
                    )
                }
            val animeCategories =
                AnimeCategoryTable.selectAll().sortedBy { it[AnimeCategoryTable.order] }.map {
                    listOf(
                        it[AnimeCategoryTable.name],
                        it[AnimeCategoryTable.order],
                        it[AnimeCategoryTable.isDefault],
                        it[AnimeCategoryTable.isDefaultCategory],
                        it[AnimeCategoryTable.includeInUpdate],
                        it[AnimeCategoryTable.includeInDownload],
                        it[AnimeCategoryTable.meta],
                    )
                }
            val mangaCategoryNames = CategoryTable.selectAll().associate { it[CategoryTable.id].value to it[CategoryTable.name] }
            val mangaUrl = MangaTable.selectAll().associate { it[MangaTable.id].value to it[MangaTable.url] }
            val manga =
                (MangaTable innerJoinUser USER)
                    .map { m ->
                        val id = m[MangaTable.id].value
                        val chapters =
                            (ChapterTable innerJoinChapterUser USER)
                                .filter { it[ChapterTable.manga].value == id }
                                .sortedBy { it[ChapterTable.url] }
                                .map {
                                    listOf(
                                        it[ChapterTable.url],
                                        it[ChapterTable.name],
                                        it[ChapterUserTable.isRead],
                                        it[ChapterUserTable.isBookmarked],
                                        it[ChapterUserTable.lastPageRead],
                                        it[ChapterUserTable.lastReadAt],
                                    )
                                }
                        val categories =
                            CategoryMangaTable
                                .selectAll()
                                .where { CategoryMangaTable.manga eq id }
                                .map { mangaCategoryNames[it[CategoryMangaTable.category].value] }
                                .sortedBy { it }
                        val meta =
                            suwayomi.tachidesk.manga.model.table.MangaMetaTable
                                .selectAll()
                                .where { suwayomi.tachidesk.manga.model.table.MangaMetaTable.ref eq id }
                                .associate {
                                    it[suwayomi.tachidesk.manga.model.table.MangaMetaTable.key] to
                                        it[suwayomi.tachidesk.manga.model.table.MangaMetaTable.value]
                                }
                        listOf(
                            m[MangaTable.sourceReference],
                            mangaUrl[id],
                            m[MangaTable.title],
                            m[MangaUserTable.inLibrary],
                            m[MangaUserTable.inLibraryAt],
                            categories,
                            meta,
                            chapters,
                        )
                    }.sortedBy { it[1] as String }
            val mangaCategories =
                CategoryTable.selectAll().where { CategoryTable.user eq USER }.sortedBy { it[CategoryTable.order] }.map {
                    val meta =
                        suwayomi.tachidesk.manga.model.table.CategoryMetaTable
                            .selectAll()
                            .where { suwayomi.tachidesk.manga.model.table.CategoryMetaTable.ref eq it[CategoryTable.id].value }
                            .associate { m ->
                                m[suwayomi.tachidesk.manga.model.table.CategoryMetaTable.key] to
                                    m[suwayomi.tachidesk.manga.model.table.CategoryMetaTable.value]
                            }
                    listOf(
                        it[CategoryTable.name],
                        it[CategoryTable.order],
                        it[CategoryTable.isDefault],
                        it[CategoryTable.includeInUpdate],
                        it[CategoryTable.includeInDownload],
                        meta,
                    )
                }
            mapOf(
                "anime" to anime,
                "animeCategories" to animeCategories,
                "manga" to manga,
                "mangaCategories" to mangaCategories,
                "repos" to
                    suwayomi.tachidesk.manga.model.table.ExtensionStoreTable.selectAll().map {
                        listOf(
                            it[suwayomi.tachidesk.manga.model.table.ExtensionStoreTable.indexUrl],
                            it[suwayomi.tachidesk.manga.model.table.ExtensionStoreTable.type],
                            it[suwayomi.tachidesk.manga.model.table.ExtensionStoreTable.signingKeyTrusted],
                        )
                    },
                "certificates" to
                    TrustedSignatureTable
                        .selectAll()
                        .where { TrustedSignatureTable.origin eq SignatureTrustOrigin.USER }
                        .map { it[TrustedSignatureTable.id].value }
                        .sorted(),
                "extensions" to
                    ExtensionTable
                        .selectAll()
                        .where { ExtensionTable.isInstalled eq true }
                        .map { listOf(it[ExtensionTable.pkgName], it[ExtensionTable.type]) }
                        .sortedBy { it[0] as String },
                "mangaSources" to SourceTable.selectAll().map { it[SourceTable.id].value }.sorted(),
            )
        }

    private infix fun MangaTable.innerJoinUser(user: Int) =
        (this innerJoin MangaUserTable).selectAll().where { MangaUserTable.user eq user }.toList()

    private infix fun ChapterTable.innerJoinChapterUser(user: Int) =
        (this innerJoin ChapterUserTable).selectAll().where { ChapterUserTable.user eq user }.toList()

    // --- the API ---

    private fun create(): String =
        graphql("mutation { createMadoyomiBackup(input: {}) { backup { name size automatic format } } }")
            .assertNoErrors()
            .dataPath("createMadoyomiBackup", "backup", "name") as String

    private fun validate(name: String) =
        graphql(
            """query(${'$'}n: String!) { validateMadoyomiBackup(name: ${'$'}n) {
                format anime seasons episodes watchedEpisodes animeHistory animeCategories manga chapters readChapters mangaHistory
                mangaCategories settingsFiles sourcePreferences
                repos { indexUrl kind added } certificates { hash trusted }
                extensions { pkgName kind installed inRepo trustedAfterRestore }
                missingSources { id kind entries extension builtIn }
            } }""",
            mapOf("n" to name),
        )

    private fun restore(
        name: String,
        mode: String = "MERGE",
        repos: List<String> = emptyList(),
        certificates: List<String> = emptyList(),
        extensions: List<String> = emptyList(),
        matches: List<Map<String, String>> = emptyList(),
        pcSettings: Boolean = false,
    ): madoyomi.core.backup.RestoreStatus {
        graphql(
            """mutation(${'$'}n: String!, ${'$'}r: [String!], ${'$'}c: [String!], ${'$'}e: [String!], ${'$'}m: [MadoyomiBackupMatchInput!]) {
                restoreMadoyomiBackup(
                    input: {name: ${'$'}n, mode: $mode, pcSettings: $pcSettings, repos: ${'$'}r, certificates: ${'$'}c, extensions: ${'$'}e, matches: ${'$'}m}
                ) {
                    status { state }
                }
            }""",
            mapOf("n" to name, "r" to repos, "c" to certificates, "e" to extensions, "m" to matches),
        ).assertNoErrors()
        return runBlocking { withTimeout(60.seconds) { MadoyomiBackupRestore.awaitEnd() } }
    }

    // --- tests ---

    @Test
    fun `a backup restored into a fresh install gives back the library, categories, progress, history, repos, trust and settings`() {
        val apk = installMangaPill()
        register(FakeAnimeSource(anime))
        seedLibrary()
        seedSettings()
        val certificate = "ab".repeat(32)
        SignatureTrust.trust(certificate, 1_700_000_500)
        val before = snapshot()
        val settingsBefore = settingsSnapshot()

        val name = create()
        assertTrue(name.endsWith(".madoyomi-backup"))
        val file = File(BackupFiles.dir(), name)
        assertFalse(file.readBytes().decodeToString().contains("secret"), "a private preference stays out")

        freshInstall()
        val report = validate(name).assertNoErrors().dataPath("validateMadoyomiBackup") as Map<*, *>
        assertEquals("MADOYOMI", report["format"])
        assertEquals(2, report["anime"])
        assertEquals(1, report["seasons"])
        assertEquals(4, report["episodes"])
        assertEquals(2, report["watchedEpisodes"])
        assertEquals(2, report["animeHistory"])
        assertEquals(2, report["animeCategories"])
        assertEquals(2, report["manga"])
        assertEquals(3, report["chapters"])
        assertEquals(1, report["readChapters"])
        assertEquals(2, report["mangaCategories"])
        assertEquals(1, report["sourcePreferences"])
        assertEquals(false, report["repos"].path("0", "added"))
        assertEquals(listOf(mapOf("hash" to certificate, "trusted" to false)), report["certificates"])
        val ext = report["extensions"].asList.single { (it as Map<*, *>)["pkgName"] == apk.pkg } as Map<*, *>
        assertEquals(false, ext["installed"])
        assertEquals(true, ext["inRepo"])
        assertEquals(true, ext["trustedAfterRestore"])
        val missing = report["missingSources"].asList.map { (it as Map<*, *>)["kind"] to (it["extension"]) }.toSet()
        assertEquals(setOf("MANGA" to apk.pkg, "ANIME" to "test.animeextension.s$anime"), missing)

        register(FakeAnimeSource(anime))
        val status =
            restore(
                name,
                repos = (report["repos"].asList).map { (it as Map<*, *>)["indexUrl"] as String },
                certificates = listOf(certificate),
                extensions = listOf(apk.pkg),
            )
        assertEquals(RestoreState.SUCCESS, status.state, "problems: ${status.problems}")
        assertEquals(emptyList(), status.problems)

        val after = snapshot()
        before.keys.forEach { key -> assertEquals(before[key], after[key], "$key after the restore") }
        assertEquals(settingsBefore, settingsSnapshot())
        assertEquals("high", sourcePrefs(MANGAPILL_SOURCE).getString("pref_quality", null))
        assertEquals(null, sourcePrefs(MANGAPILL_SOURCE).getString("__PRIVATE_token", null))
        assertNotNull(runBlocking { GetSource.getSourceOrNull(MANGAPILL_SOURCE) }, "the reinstalled extension's source is live")
    }

    @Test
    fun `merge keeps what is here and adds the backup's, replace makes the library the backup's`() {
        register(FakeAnimeSource(anime))
        val (parent, season, other) = seedLibrary()
        val before = snapshot()
        val name = create()

        // changes after the backup: a new library entry, a new category, a mark undone, a later position
        val extra = animeRow(anime, "/a/extra", "Extra")
        animeInLibrary(extra, 1_700_009_000)
        animeCategory("Dropped")
        val (s1, s2) =
            dbTransaction {
                EpisodeTable
                    .selectAll()
                    .where { EpisodeTable.anime eq season }
                    .sortedBy { it[EpisodeTable.url] }
                    .map { it[EpisodeTable.id].value }
            }
        episode(s1, watched = false, position = 10, total = 1420, lastSeen = 1_700_000_900)
        episode(s2, position = 900, total = 1420, lastSeen = 1_700_009_999)
        val extraManga = mangaRow("Extra")
        inMangaLibrary(extraManga, 1_700_009_100)
        // opened, but never added to the library: a Replace stopped at it
        mangaRow("Opened")

        val merged = restore(name, mode = "MERGE")
        assertEquals(RestoreState.SUCCESS, merged.state, "problems: ${merged.problems}")
        dbTransaction {
            val inLibrary =
                AnimeTable
                    .selectAll()
                    .where { AnimeTable.inLibrary eq true }
                    .map { it[AnimeTable.url] }
                    .toSet()
            assertEquals(setOf("/a/parent", "/a/other", "/a/extra"), inLibrary, "merge keeps the extra entry")
            assertTrue(AnimeCategoryTable.selectAll().any { it[AnimeCategoryTable.name] == "Dropped" }, "merge keeps a category")
            val e1 = EpisodeTable.selectAll().where { EpisodeTable.id eq s1 }.single()
            assertTrue(e1[EpisodeTable.watched], "watched in the backup")
            assertEquals(1400, e1[EpisodeTable.lastSecondSeen], "the backup's position is newer")
            val e2 = EpisodeTable.selectAll().where { EpisodeTable.id eq s2 }.single()
            assertEquals(900, e2[EpisodeTable.lastSecondSeen], "this install's position is newer")
            assertEquals(
                1_700_009_999,
                AnimeHistoryTable.selectAll().where { AnimeHistoryTable.episode eq s2 }.single()[AnimeHistoryTable.lastSeen],
            )
            assertTrue(
                MangaUserTable
                    .selectAll()
                    .where {
                        (MangaUserTable.manga eq extraManga) and (MangaUserTable.user eq USER)
                    }.single()[MangaUserTable.inLibrary],
            )
        }

        val replaced = restore(name, mode = "REPLACE")
        assertEquals(RestoreState.SUCCESS, replaced.state, "problems: ${replaced.problems}")
        val after = snapshot()

        // the extra rows stay in the database, out of the library
        fun withoutExtra(s: Map<String, Any?>): Map<String, Any?> =
            s +
                mapOf(
                    "anime" to (s["anime"] as List<*>).filterNot { (it as List<*>)[1] == "/a/extra" },
                    "manga" to (s["manga"] as List<*>).filterNot { (it as List<*>)[1] == "/manga/Extra" },
                )
        listOf("anime", "animeCategories", "manga", "mangaCategories").forEach { key ->
            assertEquals(withoutExtra(before)[key], withoutExtra(after)[key], "$key after replace")
        }
        dbTransaction {
            assertFalse(AnimeTable.selectAll().where { AnimeTable.id eq extra }.single()[AnimeTable.inLibrary])
            assertFalse(
                MangaUserTable
                    .selectAll()
                    .where {
                        (MangaUserTable.manga eq extraManga) and (MangaUserTable.user eq USER)
                    }.single()[MangaUserTable.inLibrary],
            )
        }
        assertTrue(listOf(parent, other).isNotEmpty())
    }

    @Test
    fun `the programs and folders in a backup's settings aren't taken over, and the restore lists them`() {
        fun set(
            mpv: String,
            tools: String,
            videos: String,
            parallel: Int,
        ) {
            PlayerSettingsStore.update(PlayerSettings.Patch(mpvPath = mpv, volume = parallel * 10))
            DownloadSettingsStore.file().writeText(
                """{"maxParallel": $parallel, "ffmpegPath": "$tools", "ytDlpPath": "$tools", "folder": "$tools"}""",
            )
            DownloadSettingsStore.reload()
            LocalVideoFolders.file().writeText("""{"folders": [{"key": "Videos", "path": "$videos"}], "removed": ["Videos/$parallel"]}""")
            LocalVideoFolders.reload()
        }
        BackupSettingsStore.update(
            madoyomi.core.backup.BackupSettings
                .Patch(includeLocalVideos = true),
        )
        set("C:/theirs/mpv.exe", "C:/theirs", "C:/theirs/videos", 2)
        val name = create()

        // here, other ones
        set("C:/mine/mpv.exe", "C:/mine", "C:/mine/videos", 5)
        val status = restore(name)
        assertEquals(RestoreState.SUCCESS, status.state, "problems: ${status.problems}")
        assertEquals(PlayerSettings(mpvPath = "C:/mine/mpv.exe", volume = 20), PlayerSettingsStore.current())
        assertEquals(
            DownloadSettings(maxParallel = 2, ffmpegPath = "C:/mine", ytDlpPath = "C:/mine", folder = "C:/mine"),
            DownloadSettingsStore.current(),
        )
        assertEquals(listOf("C:/mine/videos"), LocalVideoFolders.list().map { it.path })
        assertEquals(listOf("Videos/2"), LocalVideoFolders.settings().removed, "the rest is the backup's")
        val listed = graphql("query { validateMadoyomiBackup(name: \"$name\") { pcSettings } }").assertNoErrors()
        assertEquals(5, listed.dataPath("validateMadoyomiBackup", "pcSettings").asList.size)
        assertEquals(5, status.problems.size, "${status.problems}")
        assertTrue(status.problems.all { "C:/theirs" in it }, "${status.problems}")

        // on a new PC: none, so Madoyomi finds its own
        useFreshSettingsFiles()
        PlayerSettingsStore.file().delete()
        PlayerSettingsStore.reload()
        assertEquals(5, restore(name).problems.size)
        assertEquals("", PlayerSettingsStore.current().mpvPath)
        assertEquals(DownloadSettings(maxParallel = 2), DownloadSettingsStore.current())
        assertEquals(emptyList(), LocalVideoFolders.list())

        // the same ones here as in the backup: nothing to list
        set("C:/theirs/mpv.exe", "C:/theirs", "C:/theirs/videos", 5)
        assertEquals(emptyList(), restore(name).problems)

        // asked for: the backup's are used
        set("C:/mine/mpv.exe", "C:/mine", "C:/mine/videos", 5)
        assertEquals(emptyList(), restore(name, pcSettings = true).problems)
        assertEquals("C:/theirs/mpv.exe", PlayerSettingsStore.current().mpvPath)
        assertEquals("C:/theirs", DownloadSettingsStore.current().folder)
        assertEquals(listOf("C:/theirs/videos"), LocalVideoFolders.list().map { it.path })
    }

    @Test
    fun `an extension no repo lists is reported, and the restore goes on without it`() {
        register(FakeAnimeSource(anime), pkg = "test.animeextension.gone")
        seedLibrary()
        val name = create()
        freshInstall()

        val report = validate(name).assertNoErrors().dataPath("validateMadoyomiBackup") as Map<*, *>
        val ext = report["extensions"].asList.single() as Map<*, *>
        assertEquals("test.animeextension.gone", ext["pkgName"])
        assertEquals(false, ext["installed"])
        assertEquals(false, ext["inRepo"])
        val missing = report["missingSources"].asList.single { (it as Map<*, *>)["kind"] == "ANIME" } as Map<*, *>
        assertEquals("$anime", missing["id"].toString())
        assertEquals(3, missing["entries"], "the two entries and the season")
        assertEquals("test.animeextension.gone", missing["extension"])

        val status = restore(name, extensions = listOf("test.animeextension.gone"))
        assertEquals(RestoreState.SUCCESS, status.state)
        assertEquals(1, status.problems.size, "${status.problems}")
        assertTrue(status.problems.single().contains("no added repo lists it"))
        dbTransaction {
            assertEquals(
                2,
                AnimeTable.selectAll().where { AnimeTable.inLibrary eq true }.count(),
                "the entries are back without their source",
            )
        }
    }

    @Test
    fun `a file that isn't a backup is BAD_REQUEST`() {
        val backups = BackupFiles.dir().also { it.mkdirs() }
        File(backups, "notes.madoyomi-backup").writeText("hello")
        File(backups, "zipped.madoyomi-backup").writeBytes(
            java.io
                .ByteArrayOutputStream()
                .also { out ->
                    java.util.zip
                        .GZIPOutputStream(out)
                        .use { it.write(ByteArray(64) { 7 }) }
                }.toByteArray(),
        )
        assertEquals("BAD_REQUEST", validate("notes.madoyomi-backup").errorCode)
        assertEquals("BAD_REQUEST", validate("zipped.madoyomi-backup").errorCode)
        assertEquals("NOT_FOUND", validate("missing.madoyomi-backup").errorCode)
        assertEquals("BAD_REQUEST", validate("../server.conf").errorCode)
        val restore =
            graphql("""mutation { restoreMadoyomiBackup(input: {name: "notes.madoyomi-backup"}) { status { state } } }""")
        assertEquals("BAD_REQUEST", restore.errorCode)
        val bad = runCatching { BackupFiles.import("upload.madoyomi-backup", "hello".byteInputStream()) }.exceptionOrNull()
        assertTrue(bad is madoyomi.core.error.MadoyomiException)
        assertFalse(File(backups, "upload.madoyomi-backup").exists())
    }

    @Test
    fun `the schedule keeps the newest scheduled backups and leaves manual ones`() {
        register(FakeAnimeSource(anime))
        seedLibrary()
        create()
        val settings =
            graphql(
                "mutation { setMadoyomiBackupSettings(input: {intervalHours: 24, keep: 2}) { settings { intervalHours keep nextScheduledAt } } }",
            ).assertNoErrors()
                .dataPath("setMadoyomiBackupSettings", "settings") as Map<*, *>
        assertEquals(24, settings["intervalHours"])
        assertEquals(2, settings["keep"])
        assertEquals(
            "BAD_REQUEST",
            graphql("mutation { setMadoyomiBackupSettings(input: {intervalHours: 5}) { settings { keep } } }").errorCode,
        )
        val start = 1_800_000_000_000L
        (0..3).forEach { BackupScheduler.runOnce(start + it * 1000) }
        val list =
            graphql(
                "{ madoyomiBackups { name automatic size } }",
            ).assertNoErrors().dataPath("madoyomiBackups").asList.map { it as Map<*, *> }
        assertEquals(1, list.count { it["automatic"] == false })
        val automatic = list.filter { it["automatic"] == true }.map { it["name"] as String }.sorted()
        assertEquals(2, automatic.size, "$list")
        assertTrue(automatic.all { it.startsWith("Madoyomi_auto_") })
        val stamps = (2..3).map { java.text.SimpleDateFormat("yyyy-MM-dd_HH-mm-ss").format(java.util.Date(start + it * 1000)) }
        assertEquals(stamps.map { "Madoyomi_auto_$it.madoyomi-backup" }, automatic)

        val deleted =
            graphql("""mutation { deleteMadoyomiBackup(input: {name: "${automatic.first()}"}) { backups { name } } }""")
                .assertNoErrors()
                .dataPath("deleteMadoyomiBackup", "backups")
                .asList
        assertEquals(2, deleted.size)
    }

    @Test
    fun `a Mihon or Suwayomi tachibk restores its manga part`() {
        seedLibrary()
        val before = snapshot()["manga"]
        val backups = BackupFiles.dir().also { it.mkdirs() }
        ProtoBackupExport.createBackup(USER, MadoyomiBackupExport.MANGA_FLAGS).use { input ->
            File(backups, "library.tachibk").outputStream().use { input.copyTo(it) }
        }
        freshInstall()
        val report = validate("library.tachibk").assertNoErrors().dataPath("validateMadoyomiBackup") as Map<*, *>
        assertEquals("TACHIYOMI", report["format"])
        assertEquals(2, report["manga"])
        assertEquals(0, report["anime"])
        val status = restore("library.tachibk")
        assertEquals(RestoreState.SUCCESS, status.state, "problems: ${status.problems}")
        assertEquals(before, snapshot()["manga"])
    }

    /** An Aniyomi `.tachibk`'s anime part: an entry with a season, in its current fields (501-503) or its older ones. */
    private fun aniyomiBackup(legacy: Boolean): MadoyomiBackup {
        val show =
            AniyomiAnime(
                source = anime,
                url = "/a/show",
                title = "Made-up Show",
                description = "About it",
                genre = listOf("Action", "Drama"),
                status = 1,
                dateAdded = 1_700_000_000_000,
                categories = listOf(5L),
                updateStrategy = 1,
                memo = """{"k":"v"}""".encodeToByteArray(),
                id = 10,
                fetchType = 0,
            )
        val season =
            AniyomiAnime(
                source = anime,
                url = "/a/show/s1",
                title = "Season 1",
                favorite = false,
                parentId = 10,
                id = 11,
                seasonNumber = 1.0,
                seasonSourceOrder = 1,
                episodes =
                    listOf(
                        AniyomiEpisode(
                            url = "/e/1",
                            name = "Episode 1",
                            seen = true,
                            lastSecondSeen = 600_000,
                            totalSeconds = 1_440_000,
                            dateFetch = 1_700_000_050_000,
                            dateUpload = 1_690_000_000_000,
                            episodeNumber = 1f,
                            sourceOrder = 1,
                        ),
                        AniyomiEpisode(
                            url = "/e/2",
                            name = "Episode 2",
                            bookmark = true,
                            episodeNumber = 2f,
                            sourceOrder = 2,
                            fillermark = true,
                            summary = "The second one",
                            previewUrl = "https://example.com/e2.jpg",
                        ),
                        AniyomiEpisode(url = "/e/3", name = "Episode 3", episodeNumber = 3f, sourceOrder = 3),
                    ),
                history = listOf(AniyomiAnimeHistory("/e/1", 1_700_000_100_000)),
            )
        val categories = listOf(AniyomiCategory("Watching", 5))
        val sources = listOf(AniyomiAnimeSource("Made-up Source", anime))
        return if (legacy) {
            MadoyomiBackup(
                aniyomiLegacyAnime = listOf(show, season),
                aniyomiLegacyAnimeCategories = categories,
                aniyomiLegacyAnimeSources = sources,
            )
        } else {
            MadoyomiBackup(aniyomiAnime = listOf(show, season), aniyomiAnimeCategories = categories, aniyomiAnimeSources = sources)
        }
    }

    @Test
    fun `an Aniyomi tachibk restores its anime too, in its current and older format`() {
        listOf(false, true).forEach { legacy ->
            freshInstall()
            val name = if (legacy) "aniyomi-old.tachibk" else "aniyomi.tachibk"
            File(BackupFiles.dir().also { it.mkdirs() }, name).writeBytes(BackupFiles.encode(aniyomiBackup(legacy)))
            val report = validate(name).assertNoErrors().dataPath("validateMadoyomiBackup") as Map<*, *>
            assertEquals("TACHIYOMI", report["format"], name)
            assertEquals(1, report["anime"], name)
            assertEquals(1, report["seasons"], name)
            assertEquals(3, report["episodes"], name)
            assertEquals(1, report["watchedEpisodes"], name)
            assertEquals(1, report["animeHistory"], name)
            assertEquals(1, report["animeCategories"], name)
            assertEquals(0, report["manga"], name)
            val status = restore(name)
            assertEquals(RestoreState.SUCCESS, status.state, "$name problems: ${status.problems}")
            dbTransaction {
                val show = AnimeTable.selectAll().where { AnimeTable.url eq "/a/show" }.single()
                assertTrue(show[AnimeTable.inLibrary], name)
                assertEquals(1_700_000_000L, show[AnimeTable.addedAt], name)
                assertEquals("Action, Drama", show[AnimeTable.genre], name)
                assertEquals(FetchType.Seasons, show[AnimeTable.fetchType], name)
                assertEquals(AnimeUpdateStrategy.ONLY_FETCH_ONCE, show[AnimeTable.updateStrategy], name)
                assertEquals(JsonObject(mapOf("k" to JsonPrimitive("v"))), show[AnimeTable.memo], name)
                val season = AnimeTable.selectAll().where { AnimeTable.url eq "/a/show/s1" }.single()
                assertFalse(season[AnimeTable.inLibrary], name)
                assertEquals(show[AnimeTable.id].value, season[AnimeTable.parentId]?.value, name)
                assertEquals(1.0, season[AnimeTable.seasonNumber], name)
                val episodes =
                    EpisodeTable
                        .selectAll()
                        .where { EpisodeTable.anime eq season[AnimeTable.id].value }
                        .associateBy { it[EpisodeTable.url] }
                assertEquals(3, episodes.size, name)
                val first = episodes.getValue("/e/1")
                assertTrue(first[EpisodeTable.watched], name)
                assertEquals(600_000L, first[EpisodeTable.lastSecondSeen], name)
                assertEquals(1_440_000L, first[EpisodeTable.totalSeconds], name)
                assertEquals(1_700_000_050L, first[EpisodeTable.fetchedAt], name)
                assertEquals(1_690_000_000_000L, first[EpisodeTable.dateUpload], name)
                val second = episodes.getValue("/e/2")
                assertTrue(second[EpisodeTable.bookmark], name)
                assertTrue(second[EpisodeTable.fillermark], name)
                assertEquals("The second one", second[EpisodeTable.summary], name)
                assertEquals("https://example.com/e2.jpg", second[EpisodeTable.previewUrl], name)
                val seen =
                    AnimeHistoryTable
                        .selectAll()
                        .where { AnimeHistoryTable.episode eq first[EpisodeTable.id].value }
                        .single()[AnimeHistoryTable.lastSeen]
                assertEquals(1_700_000_100L, seen, name)
                val watching = AnimeCategoryTable.selectAll().where { AnimeCategoryTable.name eq "Watching" }.single()
                val members =
                    AnimeCategoryAnimeTable
                        .selectAll()
                        .where { AnimeCategoryAnimeTable.category eq watching[AnimeCategoryTable.id].value }
                        .map { it[AnimeCategoryAnimeTable.anime].value }
                assertEquals(listOf(show[AnimeTable.id].value), members, name)
            }
        }
    }

    // --- a .tachibk's repos and extensions ---

    /** A `.tachibk` with one manga (or anime) entry per source ID, and [repos]. */
    @OptIn(ExperimentalSerializationApi::class)
    private fun tachibk(
        name: String,
        repos: TachibkRepoLists,
        manga: List<Long> = emptyList(),
        animeSources: List<Long> = emptyList(),
    ): String {
        val library =
            MadoyomiBackup(
                backupManga = manga.map { BackupManga(source = it, url = "/manga/$it", title = "Manga $it") },
                backupSources = manga.map { BackupSource("Source $it", it) },
                aniyomiAnime = animeSources.map { AniyomiAnime(source = it, url = "/a/$it", title = "Anime $it") },
                aniyomiAnimeSources = animeSources.map { AniyomiAnimeSource("Source $it", it) },
            )
        // two protobuf messages one after the other read as one
        val raw =
            ProtoBuf.encodeToByteArray(MadoyomiBackup.serializer(), library) +
                ProtoBuf.encodeToByteArray(TachibkRepoLists.serializer(), repos)
        val file = File(BackupFiles.dir().also { it.mkdirs() }, name)
        GZIPOutputStream(file.outputStream()).use { it.write(raw) }
        return name
    }

    private fun repoIn(
        url: String,
        key: String,
    ) = TachibkRepo(url, "Backup's repo".encodeToByteArray(), key)

    private data class Listed(
        val pkg: String,
        val code: Int,
        val sources: List<Long>,
    )

    /** A legacy repo that only lists; returns its folder's URL. */
    private fun serveListing(
        key: String,
        vararg extensions: Listed,
    ): String {
        val base = "${repoServer.base}/list-${UUID.randomUUID()}"
        repoServer.routes.routes["$base/index.min.json"] =
            extensions
                .joinToString(",", "[", "]") { e ->
                    val sources = e.sources.joinToString(",") { """{"name": "S$it", "lang": "en", "id": "$it", "baseUrl": ""}""" }
                    """{"name": "Tachiyomi: ${e.pkg.substringAfterLast('.')}", "pkg": "${e.pkg}", "apk": "x.apk", "lang": "en",
                        |"code": ${e.code}, "version": "1.4.${e.code}", "nsfw": 0, "sources": [$sources]}
                    """.trimMargin()
                }.toByteArray()
        repoServer.routes.routes["$base/repo.json"] =
            """{"meta": {"name": "Listing", "website": "https://example.org", "signingKeyFingerprint": "$key"}}""".toByteArray()
        return base
    }

    private fun addMangaRepo(base: String) {
        graphql(
            """mutation(${'$'}url: String!) { addExtensionStore(input: {indexUrl: ${'$'}url, type: MANGA}) { extensionStore { indexUrl } } }""",
            mapOf("url" to "$base/index.min.json"),
        ).assertNoErrors()
    }

    private fun find(
        name: String,
        repos: List<String> = emptyList(),
    ): Map<*, *> =
        graphql(
            """query(${'$'}n: String!, ${'$'}r: [String!]) { findMadoyomiBackupExtensions(name: ${'$'}n, repos: ${'$'}r) {
                repos { indexUrl kind signingKey added error extensionsWithoutSources }
                matches { pkgName kind versionName repoUrl repoAdded trusted sources { id entries } }
                unmatched { id kind reason extension }
            } }""",
            mapOf("n" to name, "r" to repos),
        ).assertNoErrors().dataPath("findMadoyomiBackupExtensions") as Map<*, *>

    private fun Map<*, *>.rows(key: String): List<Map<*, *>> = (this[key] as List<*>).map { it as Map<*, *> }

    private fun repoCount() =
        dbTransaction {
            suwayomi.tachidesk.manga.model.table.ExtensionStoreTable
                .selectAll()
                .count()
        }

    @Test
    fun `a tachibk's repo is contacted only once picked, and its extension installed only once picked`() {
        val apk = TestApks.apk(TestApks.MANGAPILL)
        val repo = TestRepo(repoServer.routes, ExtensionKind.MANGA, "${repoServer.base}/backup-${UUID.randomUUID()}", apk.hash)
        repo.serve(TestRepo.Entry(apk, sources = listOf(ListingSource(MANGAPILL_SOURCE, "MangaPill", "en", ""))))
        val name = tachibk("mihon.tachibk", TachibkRepoLists(manga = listOf(repoIn(repo.base, apk.hash))), manga = listOf(MANGAPILL_SOURCE))
        repoServer.requested.clear()

        val report = validate(name).assertNoErrors().dataPath("validateMadoyomiBackup") as Map<*, *>
        assertEquals(listOf(mapOf("indexUrl" to repo.listUrl, "kind" to "MANGA", "added" to false)), report["repos"])
        val unpicked = find(name)
        assertEquals(emptyList<Any>(), unpicked["repos"])
        assertEquals("NOT_LISTED", unpicked.rows("unmatched").single()["reason"])
        // a URL that isn't in the backup isn't contacted either
        find(name, listOf("${repoServer.base}/elsewhere/index.min.json"))
        assertEquals(emptyList(), repoServer.requested.toList(), "nothing was contacted")

        val found = find(name, listOf(repo.listUrl))
        val match = found.rows("matches").single()
        assertEquals(apk.pkg, match["pkgName"])
        assertEquals(repo.listUrl, match["repoUrl"])
        assertEquals(false, match["repoAdded"])
        assertEquals(true, match["trusted"])
        assertEquals(1, match["sources"].path("0", "entries"))
        assertEquals(0L, repoCount(), "looking adds nothing")
        assertEquals(emptySet(), SignatureTrust.trustedHashes(), "nor trusts anything")

        // the match alone: its repo isn't added, so it isn't installed
        val pick = mapOf("pkgName" to apk.pkg, "kind" to "MANGA", "repoUrl" to repo.listUrl)
        val without = restore(name, matches = listOf(pick))
        assertEquals(RestoreState.SUCCESS, without.state)
        assertTrue(without.problems.single().contains("isn't added"), "${without.problems}")
        assertEquals(0L, repoCount())

        val status = restore(name, repos = listOf(repo.listUrl), matches = listOf(pick))
        assertEquals(RestoreState.SUCCESS, status.state)
        assertEquals(emptyList(), status.problems)
        assertEquals(setOf(apk.hash), SignatureTrust.trustedHashes())
        assertNotNull(runBlocking { GetSource.getSourceOrNull(MANGAPILL_SOURCE) }, "the source is live")
        val after = validate(name).assertNoErrors().dataPath("validateMadoyomiBackup") as Map<*, *>
        assertEquals(emptyList<Any>(), after["missingSources"])
        assertEquals(true, after["repos"].path("0", "added"), "stored as repo.json, recognised all the same")
    }

    @Test
    fun `a repo that names another key than the backup gives no matches and isn't added`() {
        val base = serveListing("cd".repeat(32), Listed("test.extension.en.one", 1, listOf(101)))
        val name = tachibk("key.tachibk", TachibkRepoLists(manga = listOf(repoIn(base, "ab".repeat(32)))), manga = listOf(101))
        val url = "$base/index.min.json"

        val found = find(name, listOf(url))
        assertTrue((found.rows("repos").single()["error"] as String).contains("signing key"))
        assertEquals(emptyList<Any>(), found["matches"])

        val status = restore(name, repos = listOf(url))
        assertEquals(RestoreState.SUCCESS, status.state)
        assertTrue(status.problems.single().contains("signing key"), "${status.problems}")
        assertEquals(0L, repoCount())
        assertEquals(emptySet(), SignatureTrust.trustedHashes())
    }

    @Test
    fun `an added repo wins, then the newest version, and what can't match says why`() {
        val key = "ab".repeat(32)
        val both = "test.extension.en.both"
        val added = serveListing(key, Listed(both, 1, listOf(101)), Listed("test.extension.en.bare", 1, emptyList()))
        val older = serveListing(key, Listed(both, 9, listOf(101)), Listed("test.extension.en.two", 2, listOf(102)))
        val newer = serveListing(key, Listed("test.extension.en.two", 3, listOf(102)), Listed("test.extension.en.here", 5, listOf(103)))
        addMangaRepo(added)
        dbTransaction {
            ExtensionTable.insert {
                it[name] = "Here"
                it[pkgName] = "test.extension.en.here"
                it[versionName] = "1.4.1"
                it[versionCode] = 1
                it[extensionLib] = "1.4"
                it[lang] = "en"
                it[contentWarning] = 0
                it[isInstalled] = true
                it[type] = ExtensionKind.MANGA
            }
        }
        val name =
            tachibk(
                "many.tachibk",
                TachibkRepoLists(manga = listOf(repoIn(older, key), repoIn(newer, key))),
                // 0: the local source, 6969: Komikku's merged entries
                manga = listOf(0, 101, 102, 103, 104, 6969),
            )
        val report = validate(name).assertNoErrors().dataPath("validateMadoyomiBackup") as Map<*, *>
        assertEquals(setOf(101, 102, 103, 104, 6969), report.rows("missingSources").map { it["id"].toString().toInt() }.toSet())

        val found = find(name, listOf("$older/index.min.json", "$newer/index.min.json"))
        val matches = found.rows("matches").associateBy { it["pkgName"] }
        assertEquals(setOf<Any?>(both, "test.extension.en.two"), matches.keys)
        assertEquals("$added/repo.json" to "1.4.1", matches.getValue(both).let { it["repoUrl"] to it["versionName"] })
        assertEquals(true, matches.getValue(both)["repoAdded"])
        assertEquals("$newer/index.min.json", matches.getValue("test.extension.en.two")["repoUrl"])
        assertEquals(
            mapOf("103" to ("NOT_IN_INSTALLED" to "Here"), "104" to ("NOT_LISTED" to null)),
            found.rows("unmatched").associate { it["id"].toString() to (it["reason"] to it["extension"]) },
        )
        assertEquals(listOf(1, 0, 0), found.rows("repos").map { it["extensionsWithoutSources"] })
    }

    @Test
    fun `an Aniyomi backup's repos are found as their kind, and its local anime are built in`() {
        val key = "ab".repeat(32)
        val name =
            tachibk(
                "aniyomi-repos.tachibk",
                TachibkRepoLists(manga = listOf(repoIn("https://m.example", key)), anime = listOf(repoIn("https://a.example", key))),
                animeSources = listOf(0, 201),
            )
        val report = validate(name).assertNoErrors().dataPath("validateMadoyomiBackup") as Map<*, *>
        assertEquals(listOf<Any?>("MANGA", "ANIME"), report.rows("repos").map { it["kind"] })
        assertEquals(
            mapOf("0" to true, "201" to false),
            report.rows("missingSources").associate { it["id"].toString() to it["builtIn"] },
        )
        assertEquals("201", find(name).rows("unmatched").single()["id"].toString())
    }

    companion object {
        const val USER = 1
        const val MANGAPILL_SOURCE = ExtensionApiIntegrationTest.MANGAPILL_SOURCE
    }
}
