package madoyomi.core.backup

/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import kotlinx.serialization.ExperimentalSerializationApi
import kotlinx.serialization.Serializable
import kotlinx.serialization.protobuf.ProtoBuf
import kotlinx.serialization.protobuf.ProtoNumber
import madoyomi.core.repo.RepoIndexFormat
import madoyomi.core.repo.normalizeSigningKey
import madoyomi.exthost.ExtensionKind
import java.net.URI

/*
 * The extension repos in a `.tachibk`, with the writing apps' field numbers. Mihon, Komikku and Aniyomi for manga use
 * 106, Aniyomi for anime 505; Aniyomi's older format has them in 108 and 107, and its extensions (package and APK
 * bytes) in 106. They are read apart from the library ([BackupFiles.decode]), so a file whose fields mean something
 * else still restores its library.
 */

@OptIn(ExperimentalSerializationApi::class)
@Serializable
class TachibkRepoLists(
    @ProtoNumber(106) val manga: List<TachibkRepo> = emptyList(),
    @ProtoNumber(107) val olderAnime: List<TachibkRepo> = emptyList(),
    @ProtoNumber(108) val olderManga: List<TachibkRepo> = emptyList(),
    @ProtoNumber(505) val anime: List<TachibkRepo> = emptyList(),
)

/**
 * One repo, in either shape: the current one's index URL, or the older one's base URL (the folder of the index), both
 * in field 1. The website, labels and list URL aren't read: the repo's own index has them.
 */
@OptIn(ExperimentalSerializationApi::class)
@Serializable
class TachibkRepo(
    @ProtoNumber(1) val url: String = "",
    /** UTF-8 text; bytes, because an extension in an older Aniyomi backup has its APK here. */
    @ProtoNumber(2) val name: ByteArray = ByteArray(0),
    @ProtoNumber(5) val signingKey: String = "",
    /** Only the current shape has it: false for a v2 index. */
    @ProtoNumber(7) val isLegacy: Boolean? = null,
)

object TachibkRepos {
    private val HASH = Regex("[0-9a-f]{64}")
    private val INDEX_FILES = listOf(".json", ".pb", ".gz")
    private const val MAX_NAME_LENGTH = 256
    private const val MAX_URL_LENGTH = 2048

    /** The repos in the unzipped backup [raw]; none when the fields can't be read. Nothing is fetched. */
    @OptIn(ExperimentalSerializationApi::class)
    fun read(raw: ByteArray): List<RepoBackup> {
        val lists =
            try {
                ProtoBuf.decodeFromByteArray(TachibkRepoLists.serializer(), raw)
            } catch (_: RuntimeException) {
                return emptyList()
            }
        return (
            (lists.manga + lists.olderManga).mapNotNull { toBackup(it, ExtensionKind.MANGA) } +
                (lists.anime + lists.olderAnime).mapNotNull { toBackup(it, ExtensionKind.ANIME) }
        ).distinctBy { it.kind to it.indexUrl }
    }

    private fun toBackup(
        repo: TachibkRepo,
        kind: ExtensionKind,
    ): RepoBackup? {
        val url = indexUrl(repo) ?: return null
        return RepoBackup(
            indexUrl = url,
            kind = kind.name,
            format = RepoIndexFormat.AUTO.name,
            name =
                repo.name
                    .decodeToString()
                    .trim()
                    .take(MAX_NAME_LENGTH),
            // Mihon writes a placeholder for a repo whose key it never learned
            signingKey = normalizeSigningKey(repo.signingKey)?.takeIf(HASH::matches).orEmpty(),
            signingKeyTrusted = true,
        )
    }

    /** The URL of [repo]'s index, or null when it isn't an http(s) URL (an extension's package name, say). */
    private fun indexUrl(repo: TachibkRepo): String? {
        val url = repo.url.trim()
        if (url.length > MAX_URL_LENGTH) return null
        val uri = runCatching { URI(url) }.getOrNull() ?: return null
        if (uri.scheme?.lowercase() !in setOf("http", "https") || uri.host.isNullOrBlank() || uri.userInfo != null) return null
        val isIndex = repo.isLegacy == false || INDEX_FILES.any { uri.path.orEmpty().endsWith(it, ignoreCase = true) }
        return if (isIndex) url else url.trimEnd('/') + "/index.min.json"
    }
}
