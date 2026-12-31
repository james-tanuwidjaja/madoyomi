package madoyomi.api.graphql

/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import com.expediagroup.graphql.generator.annotations.GraphQLDescription
import madoyomi.core.extension.ExtensionSafetySettings
import madoyomi.core.extension.ExtensionSafetyStore
import madoyomi.core.repo.RepoService
import suwayomi.tachidesk.graphql.directives.RequireAuth
import suwayomi.tachidesk.graphql.directives.RequirePermissions
import suwayomi.tachidesk.graphql.types.ExtensionStoreType
import suwayomi.tachidesk.server.JavalinSetup.future
import suwayomi.tachidesk.server.user.UserPermission
import java.util.concurrent.CompletableFuture

/** Settings, Sources: what happens with an extension whose code does unusual things (`RISKY_EXTENSION`). */
@GraphQLDescription("What happens with an extension whose code does things a normal one doesn't need")
data class ExtensionSafetyType(
    @GraphQLDescription("Refused without asking; false: the user is asked each time")
    val refuseRisky: Boolean,
) {
    constructor(settings: ExtensionSafetySettings) : this(settings.refuseRisky)
}

class ExtensionSafetyQuery {
    @RequireAuth
    fun extensionSafety(): ExtensionSafetyType = ExtensionSafetyType(ExtensionSafetyStore.current())
}

class ExtensionSafetyMutation {
    data class SetExtensionSafetyInput(
        val clientMutationId: String? = null,
        val refuseRisky: Boolean,
    )

    data class SetExtensionSafetyPayload(
        val clientMutationId: String?,
        val settings: ExtensionSafetyType,
    )

    @RequireAuth
    @RequirePermissions(UserPermission.INSTALL_EXTENSIONS)
    fun setExtensionSafety(input: SetExtensionSafetyInput): SetExtensionSafetyPayload =
        SetExtensionSafetyPayload(
            input.clientMutationId,
            ExtensionSafetyType(ExtensionSafetyStore.set(ExtensionSafetySettings(refuseRisky = input.refuseRisky))),
        )

    data class MoveExtensionStoreToHttpsInput(
        val clientMutationId: String? = null,
        val indexUrl: String,
    )

    data class MoveExtensionStoreToHttpsPayload(
        val clientMutationId: String?,
        val extensionStore: ExtensionStoreType,
    )

    @RequireAuth
    @RequirePermissions(UserPermission.MANAGE_EXTENSION_STORES)
    @GraphQLDescription(
        "Moves an added repo from its http address to the same one over https, when that answers with the same signing " +
            "key; otherwise the repo stays as it is and the error says why",
    )
    fun moveExtensionStoreToHttps(input: MoveExtensionStoreToHttpsInput): CompletableFuture<MoveExtensionStoreToHttpsPayload?> =
        future {
            val row = RepoService.default.moveToHttps(input.indexUrl)
            MoveExtensionStoreToHttpsPayload(input.clientMutationId, ExtensionStoreType(row))
        }
}
