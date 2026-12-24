package madoyomi.core.backup

/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import kotlinx.serialization.ExperimentalSerializationApi
import kotlinx.serialization.Serializable
import kotlinx.serialization.protobuf.ProtoBuf
import kotlinx.serialization.protobuf.ProtoNumber
import suwayomi.tachidesk.manga.impl.backup.proto.models.BackupCategory
import java.io.ByteArrayOutputStream
import java.util.zip.GZIPOutputStream
import kotlin.test.Test
import kotlin.test.assertEquals

/** The repos read from a `.tachibk`, in each app's fields and shapes, and what isn't taken for one. */
@OptIn(ExperimentalSerializationApi::class)
class TachibkReposTest {
    private val key = "ab".repeat(32)

    private fun repo(
        url: String,
        name: String = "Repo",
        signingKey: String = key,
        isLegacy: Boolean? = null,
    ) = TachibkRepo(url, name.encodeToByteArray(), signingKey, isLegacy)

    private fun read(lists: TachibkRepoLists) = TachibkRepos.read(ProtoBuf.encodeToByteArray(TachibkRepoLists.serializer(), lists))

    private fun List<RepoBackup>.urls() = map { it.kind to it.indexUrl }

    @Test
    fun `Mihon and Komikku's stores keep their index URL, name and key`() {
        val repos =
            read(
                TachibkRepoLists(
                    manga =
                        listOf(
                            repo("https://repo.example/index.pb", "One", "AB:".repeat(31) + "AB", isLegacy = false),
                            repo("https://repo.example/old/repo.json", "Two", isLegacy = true),
                            repo("https://repo.example/v2", "Three", isLegacy = false),
                        ),
                ),
            )
        assertEquals(
            listOf("https://repo.example/index.pb", "https://repo.example/old/repo.json", "https://repo.example/v2"),
            repos.map { it.indexUrl },
        )
        assertEquals(listOf("One", "Two", "Three"), repos.map { it.name })
        assertEquals(setOf(key), repos.map { it.signingKey }.toSet(), "normalized")
        assertEquals(setOf("MANGA"), repos.map { it.kind }.toSet())
    }

    @Test
    fun `the older shape's base URL gets the index's file name`() {
        val repos = read(TachibkRepoLists(manga = listOf(repo("https://repo.example/a"), repo("https://repo.example/b/", isLegacy = true))))
        assertEquals(
            listOf("https://repo.example/a/index.min.json", "https://repo.example/b/index.min.json"),
            repos.map { it.indexUrl },
        )
    }

    @Test
    fun `Aniyomi's repos come in as their kind, in its current and its older format`() {
        assertEquals(
            listOf("MANGA" to "https://m.example/index.min.json", "ANIME" to "https://a.example/index.pb"),
            read(
                TachibkRepoLists(
                    manga = listOf(repo("https://m.example")),
                    anime = listOf(repo("https://a.example/index.pb", isLegacy = false)),
                ),
            ).urls(),
        )
        // the older format: 106 holds the extensions, each with its APK
        val extension = TachibkRepo("eu.kanade.tachiyomi.animeextension.en.sample", byteArrayOf(0x50, 0x4b, 3, 4, -1, -2, -3))
        assertEquals(
            listOf("MANGA" to "https://m.example/index.min.json", "ANIME" to "https://a.example/index.min.json"),
            read(
                TachibkRepoLists(
                    manga = listOf(extension),
                    olderManga = listOf(repo("https://m.example")),
                    olderAnime = listOf(repo("https://a.example")),
                ),
            ).urls(),
        )
    }

    @Test
    fun `only http and https URLs are repos, each once, and a key that isn't a hash is left out`() {
        val bad =
            listOf(
                "",
                "repo.example/x",
                "file:///c:/x/index.pb",
                "ftp://repo.example/index.pb",
                "https://",
                "https://u:p@repo.example/i.json",
            )
        assertEquals(emptyList(), read(TachibkRepoLists(manga = bad.map { repo(it) })))
        val twice = listOf(repo("https://repo.example/index.pb", signingKey = "NOFINGERPRINT-1"), repo("https://repo.example/index.pb"))
        assertEquals("", read(TachibkRepoLists(manga = twice)).single().signingKey)
    }

    @Serializable
    private class OtherApp(
        @ProtoNumber(2) val categories: List<BackupCategory>,
        @ProtoNumber(107) val number: Int,
    )

    @Test
    fun `a file whose fields hold something else has no repos and still decodes`() {
        val raw = ProtoBuf.encodeToByteArray(OtherApp.serializer(), OtherApp(listOf(BackupCategory("Reading", 1)), 7))
        assertEquals(emptyList(), TachibkRepos.read(raw))
        val zipped = ByteArrayOutputStream().also { out -> GZIPOutputStream(out).use { it.write(raw) } }.toByteArray()
        val (backup, format) = BackupFiles.decode(zipped)
        assertEquals(BackupFormat.TACHIYOMI, format)
        assertEquals(listOf("Reading"), backup.backupCategories.map { it.name })
        assertEquals(emptyList(), backup.repos)
    }
}
