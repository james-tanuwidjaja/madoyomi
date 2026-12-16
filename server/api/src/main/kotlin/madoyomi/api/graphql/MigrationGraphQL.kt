package madoyomi.api.graphql

/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import com.expediagroup.graphql.generator.annotations.GraphQLDescription
import graphql.schema.DataFetchingEnvironment
import madoyomi.core.library.EntryMigration
import org.jetbrains.exposed.v1.core.inList
import org.jetbrains.exposed.v1.jdbc.selectAll
import suwayomi.tachidesk.graphql.directives.RequireAuth
import suwayomi.tachidesk.graphql.server.getAttribute
import suwayomi.tachidesk.graphql.types.MangaType
import suwayomi.tachidesk.manga.model.table.MangaTable
import suwayomi.tachidesk.manga.model.table.getWithUserData
import suwayomi.tachidesk.server.JavalinSetup
import suwayomi.tachidesk.server.JavalinSetup.future
import suwayomi.tachidesk.server.database.dbTransaction
import suwayomi.tachidesk.server.user.requireUser
import java.util.concurrent.CompletableFuture

/*
 * Migrating a library entry to another source (madoyomi.core.library.EntryMigration): the target is refreshed from its
 * source, then gets the old entry's progress, categories and history as picked; Migrate takes the old entry out of the
 * library, Copy (keepOld) keeps it.
 */

private fun migrationUser(env: DataFetchingEnvironment): Int =
    env.graphQlContext.getAttribute(JavalinSetup.Attribute.TachideskUser).requireUser()

data class MigrateEntryOptionsInput(
    @GraphQLDescription("Default true. Read or watched marks, bookmarks and positions, matched by chapter or episode number")
    val progress: Boolean? = null,
    @GraphQLDescription("Default true. The old entry's categories, added to the target's")
    val categories: Boolean? = null,
    @GraphQLDescription("Default true. When the matched chapters were last read or the episodes last played; Migrate moves it")
    val history: Boolean? = null,
    @GraphQLDescription("Default false. Deletes the old entry's downloads afterwards")
    val deleteDownloads: Boolean? = null,
    @GraphQLDescription("Default false. Copy: the old entry stays in the library (Migrate takes it out)")
    val keepOld: Boolean? = null,
) {
    fun toOptions() =
        EntryMigration.Options(
            progress = progress ?: true,
            categories = categories ?: true,
            history = history ?: true,
            deleteDownloads = deleteDownloads ?: false,
            keepOld = keepOld ?: false,
        )
}

class MigrationMutation {
    data class MigrateAnimeInput(
        val clientMutationId: String? = null,
        val fromId: Int,
        val toId: Int,
        @GraphQLDescription("Null: progress, categories and history carried over, downloads kept, the old entry taken out")
        val options: MigrateEntryOptionsInput? = null,
    )

    data class MigrateAnimePayload(
        val clientMutationId: String?,
        @GraphQLDescription("The target, in the library")
        val anime: AnimeType,
        @GraphQLDescription("The old entry, after the migration")
        val previous: AnimeType,
        @GraphQLDescription("Episodes of the target with the same number as one of the old entry's")
        val matched: Int,
        @GraphQLDescription("Episodes of the target newly marked watched")
        val markedDone: Int,
        val downloadsDeleted: Int,
    )

    data class MigrateMangaInput(
        val clientMutationId: String? = null,
        val fromId: Int,
        val toId: Int,
        @GraphQLDescription("Null: progress, categories and history carried over, downloads kept, the old entry taken out")
        val options: MigrateEntryOptionsInput? = null,
    )

    data class MigrateMangaPayload(
        val clientMutationId: String?,
        @GraphQLDescription("The target, in the library")
        val manga: MangaType,
        @GraphQLDescription("The old entry, after the migration")
        val previous: MangaType,
        @GraphQLDescription("Chapters of the target with the same number as one of the old entry's")
        val matched: Int,
        @GraphQLDescription("Chapters of the target newly marked read")
        val markedDone: Int,
        val downloadsDeleted: Int,
    )

    @RequireAuth
    @GraphQLDescription(
        "Migrates a library anime to another entry (usually of another source): refreshes the target, then carries " +
            "over what the options pick. A source failure stops it before anything changes",
    )
    fun migrateAnime(input: MigrateAnimeInput): CompletableFuture<MigrateAnimePayload?> =
        future {
            val options = (input.options ?: MigrateEntryOptionsInput()).toOptions()
            val result = EntryMigration.migrateAnime(input.fromId, input.toId, options)
            val byId = AnimeType.byIds(listOf(input.toId, input.fromId)).associateBy { it.id }
            MigrateAnimePayload(
                input.clientMutationId,
                byId.getValue(input.toId),
                byId.getValue(input.fromId),
                result.matched,
                result.markedDone,
                result.downloadsDeleted,
            )
        }

    @RequireAuth
    @GraphQLDescription(
        "Migrates a library manga to another entry (usually of another source): refreshes the target, then carries " +
            "over what the options pick. A source failure stops it before anything changes",
    )
    fun migrateManga(
        dataFetchingEnvironment: DataFetchingEnvironment,
        input: MigrateMangaInput,
    ): CompletableFuture<MigrateMangaPayload?> {
        val userId = migrationUser(dataFetchingEnvironment)
        return future {
            val options = (input.options ?: MigrateEntryOptionsInput()).toOptions()
            val result = EntryMigration.migrateManga(userId, input.fromId, input.toId, options)
            val byId =
                dbTransaction {
                    MangaTable
                        .getWithUserData(userId)
                        .selectAll()
                        .where { MangaTable.id inList listOf(input.toId, input.fromId) }
                        .associate { it[MangaTable.id].value to MangaType(it) }
                }
            MigrateMangaPayload(
                input.clientMutationId,
                byId.getValue(input.toId),
                byId.getValue(input.fromId),
                result.matched,
                result.markedDone,
                result.downloadsDeleted,
            )
        }
    }
}
