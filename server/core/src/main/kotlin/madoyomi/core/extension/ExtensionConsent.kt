package madoyomi.core.extension

/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import com.expediagroup.graphql.generator.annotations.GraphQLDescription

/**
 * What the user agreed to for one install or update, after the app showed what it is about. Each answer names exactly
 * what was shown, so it doesn't cover anything else that turns up on the second try.
 */
data class ExtensionConsent(
    /** The SHA-256 of the APK whose scan findings the user accepted (`RISKY_EXTENSION`'s `fileHash`). */
    val riskyFile: String? = null,
    /** The repo and certificate the user agreed to move the extension to. */
    val moveTo: ExtensionMove? = null,
)

@GraphQLDescription("The repo an installed extension may be updated from, and the certificate its APK must be signed with")
data class ExtensionMove(
    val indexUrl: String,
    @GraphQLDescription("Lowercase hex SHA-256 of the signing certificate")
    val signatureHash: String,
)
