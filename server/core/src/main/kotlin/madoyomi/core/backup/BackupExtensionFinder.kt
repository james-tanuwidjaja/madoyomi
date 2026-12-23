package madoyomi.core.backup

/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import io.github.oshai.kotlinlogging.KotlinLogging
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.coroutineScope
import madoyomi.core.extension.SignatureTrust
import madoyomi.core.repo.ExtensionListing
import madoyomi.core.repo.RepoIndexFormat
import madoyomi.core.repo.RepoService
import madoyomi.core.repo.normalizeSigningKey
import madoyomi.exthost.ExtensionKind
import org.jetbrains.exposed.v1.core.ResultRow
import org.jetbrains.exposed.v1.core.eq
import org.jetbrains.exposed.v1.jdbc.selectAll
import suwayomi.tachidesk.manga.model.table.ExtensionStoreTable
import suwayomi.tachidesk.manga.model.table.ExtensionTable
import suwayomi.tachidesk.server.database.dbTransaction
import kotlin.coroutines.cancellation.CancellationException

/** What [BackupExtensionFinder.find] found for the sources a backup needs. */
data class BackupExtensionSearch(
    val repos: List<SearchedRepo>,
    val matches: List<ExtensionMatch>,
    val unmatched: List<UnmatchedSource>,
)

/** A repo the search read: one added here, or one of the backup's the user picked. */
data class SearchedRepo(
    /** As added here, or as the backup has it. */
    val indexUrl: String,
    val kind: ExtensionKind,
    val name: String,
    /** The key the repo names now; null when it names none or couldn't be read. */
    val signingKey: String?,
    /** Added here already (also a backup's repo that turned out to be one of those). */
    val added: Boolean,
    /** Why it couldn't be used: it didn't answer, or it names another signing key than the backup. */
    val error: String?,
    /** Extensions it lists without saying which sources they have: those can't be matched. */
    val extensionsWithoutSources: Int,
)

/** An extension that isn't installed here and has [sources] the backup's entries need. */
data class ExtensionMatch(
    val pkgName: String,
    val kind: ExtensionKind,
    val name: String,
    val versionName: String,
    /** The [SearchedRepo.indexUrl] it comes from: installing it needs that repo added. */
    val repoUrl: String,
    val repoName: String,
    val repoAdded: Boolean,
    /** Its repo's signing key is trusted here, or will be once the repo is added. */
    val trusted: Boolean,
    val sources: List<SourceReport>,
)

enum class UnmatchedReason {
    /** No repo that was read lists an extension with it. */
    NOT_LISTED,

    /** The extension that has it is installed here, in a version without it. */
    NOT_IN_INSTALLED,
}

data class UnmatchedSource(
    val id: Long,
    val kind: ExtensionKind,
    val reason: UnmatchedReason,
    /** The installed extension, for [UnmatchedReason.NOT_IN_INSTALLED]. */
    val extension: String?,
)

/**
 * Finds the extensions for the sources a backup's entries need, by source ID (a `.tachibk` doesn't name its
 * extensions). It reads the indexes of the repos added here and of the backup's repos the user picked, and of no
 * other; it adds, trusts and installs nothing: that is the restore's ([MadoyomiBackupRestore]), for what the user picks
 * from the matches.
 */
object BackupExtensionFinder {
    private val logger = KotlinLogging.logger {}

    /** Source ID 0 is a built-in local source, and the placeholder of a listing without sources: never matched. */
    private const val NO_SOURCE_ID = 0L

    private class Read(
        val repo: SearchedRepo,
        val trusted: Boolean,
        val extensions: List<ExtensionListing>,
        /** Where the index really is, to recognise a repo that is already added. */
        val resolvedUrl: String? = null,
    )

    private class Candidate(
        val read: Read,
        val listing: ExtensionListing,
    )

    /** [repoUrls]: the backup's repos (`RepoReport.indexUrl`) that may be contacted. */
    suspend fun find(
        name: String,
        repoUrls: Collection<String>,
        service: RepoService = MadoyomiBackupRestore.repoService(),
    ): BackupExtensionSearch {
        val (backup, format) = BackupFiles.decode(BackupFiles.read(name))
        val report = MadoyomiBackupReport.of(name, backup, format)
        val missing = report.missingSources.filter { it.extension == null && !it.builtIn && it.id != NO_SOURCE_ID }
        val kinds = missing.map { it.kind }.toSet()
        val stores = dbTransaction { ExtensionStoreTable.selectAll().orderBy(ExtensionStoreTable.id).toList() }
        val picked = report.repos.filter { !it.added && it.indexUrl in repoUrls }

        val (added, fromBackup) =
            coroutineScope {
                val added = stores.filter { it[ExtensionStoreTable.type] in kinds }.map { async { readAdded(service, it) } }
                val fromBackup = picked.map { async { readPicked(service, it) } }
                added.awaitAll() to fromBackup.awaitAll()
            }
        val storeUrls = stores.map { it[ExtensionStoreTable.type] to it[ExtensionStoreTable.indexUrl] }.toSet()
        // a backup's repo that turned out to be one added here: that one's listings stand for it
        val others =
            fromBackup.map { read ->
                if ((read.repo.kind to read.resolvedUrl) in storeUrls) {
                    Read(read.repo.copy(added = true), read.trusted, emptyList(), read.resolvedUrl)
                } else {
                    read
                }
            }
        val reads = added + others
        val (matches, unmatched) = match(missing, reads)
        logger.info {
            "extensions for $name: ${missing.size} sources missing, ${reads.size} repos read " +
                "(${reads.count { it.repo.error != null }} failed), ${matches.size} extensions found"
        }
        return BackupExtensionSearch(reads.map { it.repo }, matches, unmatched)
    }

    private suspend fun readAdded(
        service: RepoService,
        store: ResultRow,
    ): Read =
        read(
            service,
            SearchedRepo(
                indexUrl = store[ExtensionStoreTable.indexUrl],
                kind = store[ExtensionStoreTable.type],
                name = store[ExtensionStoreTable.name],
                signingKey = null,
                added = true,
                error = null,
                extensionsWithoutSources = 0,
            ),
            store[ExtensionStoreTable.format],
            store[ExtensionStoreTable.signingKey],
        )

    private suspend fun readPicked(
        service: RepoService,
        repo: RepoReport,
    ): Read =
        read(
            service,
            SearchedRepo(repo.indexUrl, repo.kind, repo.name, null, added = false, error = null, extensionsWithoutSources = 0),
            RepoIndexFormat.AUTO,
            repo.signingKey,
        )

    private suspend fun read(
        service: RepoService,
        repo: SearchedRepo,
        format: RepoIndexFormat,
        expectedKey: String,
    ): Read =
        try {
            val fetched = service.preview(repo.indexUrl, repo.kind, format, expectedKey)
            val key = normalizeSigningKey(fetched.meta.signingKey)
            Read(
                repo.copy(
                    name = repo.name.ifBlank { fetched.meta.name },
                    signingKey = key,
                    extensionsWithoutSources = fetched.extensions.count { e -> e.sources.none { it.id != NO_SOURCE_ID } },
                ),
                trusted = if (repo.added) SignatureTrust.isTrusted(key) else key != null,
                extensions = fetched.extensions,
                resolvedUrl = fetched.indexUrl,
            )
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            logger.warn { "Couldn't read repo ${repo.indexUrl} to find a backup's extensions: ${e.message}" }
            Read(repo.copy(error = e.message ?: e.javaClass.simpleName), trusted = false, extensions = emptyList())
        }

    private fun match(
        missing: List<SourceReport>,
        reads: List<Read>,
    ): Pair<List<ExtensionMatch>, List<UnmatchedSource>> {
        val wanted = missing.map { it.kind to it.id }.toSet()
        val candidates =
            reads.flatMap { read ->
                read.extensions
                    .filter { e -> e.apkUrl.isNotBlank() && e.sources.any { (read.repo.kind to it.id) in wanted } }
                    .map { Candidate(read, it) }
            }
        val installed =
            dbTransaction {
                ExtensionTable
                    .selectAll()
                    .where { ExtensionTable.isInstalled eq true }
                    .associate { (it[ExtensionTable.type] to it[ExtensionTable.pkgName]) to it[ExtensionTable.name] }
            }

        // a repo added here first, then the newest version, then the order the repos were read in
        val best = compareBy<Candidate>({ it.read.repo.added }, { it.listing.versionCode })
        // one repo per package: an extension can only be installed from one of them
        val perPackage =
            candidates
                .groupBy { it.read.repo.kind to it.listing.pkg }
                .filterKeys { it !in installed }
                .values
                .map { it.maxWith(best) }

        val found = linkedMapOf<Candidate, MutableList<SourceReport>>()
        val unmatched = mutableListOf<UnmatchedSource>()
        missing.forEach { source ->
            val provides = { c: Candidate -> c.read.repo.kind == source.kind && c.listing.sources.any { it.id == source.id } }
            val candidate = perPackage.filter(provides).maxWithOrNull(best)
            if (candidate != null) {
                found.getOrPut(candidate) { mutableListOf() } += source
            } else {
                val here = candidates.firstOrNull(provides)?.let { installed[it.read.repo.kind to it.listing.pkg] }
                val reason = if (here != null) UnmatchedReason.NOT_IN_INSTALLED else UnmatchedReason.NOT_LISTED
                unmatched += UnmatchedSource(source.id, source.kind, reason, here)
            }
        }
        val matches =
            found.map { (candidate, sources) ->
                val repo = candidate.read.repo
                ExtensionMatch(
                    pkgName = candidate.listing.pkg,
                    kind = repo.kind,
                    name = candidate.listing.name,
                    versionName = candidate.listing.versionName,
                    repoUrl = repo.indexUrl,
                    repoName = repo.name,
                    repoAdded = repo.added,
                    trusted = candidate.read.trusted,
                    sources = sources,
                )
            }
        return matches.sortedWith(compareBy({ it.kind }, { it.name.lowercase() })) to unmatched
    }
}
