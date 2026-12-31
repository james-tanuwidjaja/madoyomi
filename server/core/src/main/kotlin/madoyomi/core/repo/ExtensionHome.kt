package madoyomi.core.repo

/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import com.expediagroup.graphql.generator.annotations.GraphQLDescription
import org.jetbrains.exposed.v1.core.ResultRow
import org.jetbrains.exposed.v1.jdbc.selectAll
import org.jetbrains.exposed.v1.jdbc.transactions.transaction
import suwayomi.tachidesk.manga.model.dataclass.ExtensionInfo
import suwayomi.tachidesk.manga.model.table.ExtensionStoreTable
import suwayomi.tachidesk.manga.model.table.ExtensionTable
import java.util.concurrent.ConcurrentHashMap

/** A newer version of an installed extension that another repo than its own lists. */
@GraphQLDescription("A newer version of an installed extension that another repo than its own lists")
data class ExtensionOffer(
    val indexUrl: String,
    val repoName: String,
    @GraphQLDescription("The repo's signing key: lowercase hex SHA-256 of its certificate")
    val signatureHash: String,
    val versionName: String,
    val versionCode: Long,
)

/**
 * Which repo an installed extension belongs to. It stays with the repo it was installed from and the certificate it is
 * signed with: only that repo's listing updates it. A newer version in another repo is an [ExtensionOffer], which the
 * app shows as an update and asks about, because the update would come from someone else.
 *
 * The offers are kept in memory: every refresh finds them again.
 */
object ExtensionHome {
    /** [home]: the extension's own repo's listing, if there is one. [offer]: a newer one from another repo. */
    class Choice(
        val home: ExtensionInfo?,
        val offer: ExtensionInfo?,
    )

    private val offers = ConcurrentHashMap<String, ExtensionOffer>()

    /** Picks among [listings] (one package's) for the installed [row]; [keys] are the added repos' signing keys by URL. */
    fun choose(
        row: ResultRow,
        listings: List<ExtensionInfo>,
        keys: Map<String, String?>,
    ): Choice {
        val recorded = row[ExtensionTable.storeIndexUrl]
        val hash = row[ExtensionTable.signatureHash]
        val fromRecorded = listings.filter { it.storeIndexUrl == recorded }.maxByOrNull { it.versionCode }
        val sameKey = listings.filter { hash != null && keys[it.storeIndexUrl] == hash }.maxByOrNull { it.versionCode }
        val home =
            when {
                // the repo it came from, still added and signing with the same key (or a row from before signatures)
                recorded in keys && (hash == null || keys[recorded] == hash) -> fromRecorded

                // sideloaded, or its repo was removed, or an older version recorded another repo: the one with its key
                else -> sameKey ?: fromRecorded
            }
        val installed = row[ExtensionTable.versionCode]
        val offer =
            listings
                .filter { it.storeIndexUrl != home?.storeIndexUrl && it.versionCode > installed && !keys[it.storeIndexUrl].isNullOrEmpty() }
                .maxByOrNull { it.versionCode }
                ?.takeIf { home == null || home.versionCode <= installed }
        return Choice(home, offer)
    }

    /** Records the [offer] for [pkg], or forgets it when null. */
    fun setOffer(
        pkg: String,
        offer: ExtensionInfo?,
        stores: List<ResultRow>,
    ) {
        val store = offer?.let { o -> stores.firstOrNull { it[ExtensionStoreTable.indexUrl] == o.storeIndexUrl } }
        val key = store?.let { normalizeSigningKey(it[ExtensionStoreTable.signingKey]) }
        if (offer == null || store == null || key == null) {
            offers.remove(pkg)
        } else {
            offers[pkg] =
                ExtensionOffer(
                    indexUrl = offer.storeIndexUrl,
                    repoName = store[ExtensionStoreTable.name].ifBlank { offer.storeIndexUrl },
                    signatureHash = key,
                    versionName = offer.versionName,
                    versionCode = offer.versionCode,
                )
        }
    }

    /** The offer for an extension as it is now: only while it is installed, older and without an update of its own. */
    fun offerFor(
        pkg: String,
        isInstalled: Boolean,
        hasUpdate: Boolean,
        versionCode: Long,
    ): ExtensionOffer? = offers[pkg]?.takeIf { isInstalled && !hasUpdate && it.versionCode > versionCode }

    /** Forgets the offers of a removed repo. */
    fun repoRemoved(indexUrl: String) {
        offers.values.removeIf { it.indexUrl == indexUrl }
    }

    /** Tests: a fresh start. */
    fun clear() = offers.clear()

    /** The added repos (in a transaction of its own, or the running one). */
    fun stores(): List<ResultRow> = transaction { ExtensionStoreTable.selectAll().toList() }

    fun keysOf(stores: List<ResultRow>): Map<String, String?> =
        stores.associate { it[ExtensionStoreTable.indexUrl] to normalizeSigningKey(it[ExtensionStoreTable.signingKey]) }
}
