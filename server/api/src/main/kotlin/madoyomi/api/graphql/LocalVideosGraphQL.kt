package madoyomi.api.graphql

/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import com.expediagroup.graphql.generator.annotations.GraphQLDescription
import madoyomi.core.local.LocalVideoFolders
import suwayomi.tachidesk.graphql.directives.RequireAuth
import suwayomi.tachidesk.server.JavalinSetup.future
import java.util.concurrent.CompletableFuture

/*
 * The folders of the user's own videos (Settings, Local videos). What is in them is browsed and played like any anime
 * source, "Local videos" (madoyomi.core.local.LocalVideoSource). Every answer looks at the disk, on a worker thread: a
 * network drive that is gone takes its time to say so.
 */

@GraphQLDescription("A chosen folder of the user's own videos")
data class LocalVideoFolderType(
    @GraphQLDescription("What its titles are stored under; it stays when the folder is changed")
    val key: String,
    @GraphQLDescription("Absolute")
    val path: String,
    @GraphQLDescription("Whether the folder is there (one on an unplugged drive isn't)")
    val reachable: Boolean,
) {
    constructor(s: LocalVideoFolders.Status) : this(s.key, s.path, s.reachable)

    companion object {
        fun all(): List<LocalVideoFolderType> = LocalVideoFolders.status().map(::LocalVideoFolderType)
    }
}

class LocalVideosQuery {
    @RequireAuth
    @GraphQLDescription("The chosen folders of the user's own videos")
    fun localVideoFolders(): CompletableFuture<List<LocalVideoFolderType>> = future { LocalVideoFolderType.all() }
}

class LocalVideosMutation {
    data class LocalVideoFoldersPayload(
        val clientMutationId: String?,
        val localVideoFolders: List<LocalVideoFolderType>,
    )

    data class AddLocalVideoFolderInput(
        val clientMutationId: String? = null,
        @GraphQLDescription("Absolute")
        val path: String,
    )

    @RequireAuth
    @GraphQLDescription(
        "Adds a folder to the local videos. BAD_REQUEST names what is wrong with it (not there, inside another chosen " +
            "folder). Nothing in the folder is ever changed",
    )
    fun addLocalVideoFolder(input: AddLocalVideoFolderInput): CompletableFuture<LocalVideoFoldersPayload> =
        future {
            LocalVideoFolders.add(input.path)
            LocalVideoFoldersPayload(input.clientMutationId, LocalVideoFolderType.all())
        }

    data class ChangeLocalVideoFolderInput(
        val clientMutationId: String? = null,
        val key: String,
        @GraphQLDescription("Where the folder is now, absolute")
        val path: String,
    )

    @RequireAuth
    @GraphQLDescription("Says where a chosen folder is now (it moved, or its drive has another letter): its titles stay the same ones")
    fun changeLocalVideoFolder(input: ChangeLocalVideoFolderInput): CompletableFuture<LocalVideoFoldersPayload> =
        future {
            LocalVideoFolders.change(input.key, input.path)
            LocalVideoFoldersPayload(input.clientMutationId, LocalVideoFolderType.all())
        }

    data class RemoveLocalVideoFolderInput(
        val clientMutationId: String? = null,
        val key: String,
    )

    @RequireAuth
    @GraphQLDescription("Takes a folder off the local videos. Its files stay, and so do its titles in the library")
    fun removeLocalVideoFolder(input: RemoveLocalVideoFolderInput): CompletableFuture<LocalVideoFoldersPayload> =
        future {
            LocalVideoFolders.remove(input.key)
            LocalVideoFoldersPayload(input.clientMutationId, LocalVideoFolderType.all())
        }
}
